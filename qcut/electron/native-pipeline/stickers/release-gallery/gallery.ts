import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { checkCachePath, sourceFile } from "../../../model-manager/cache.js";
import {
	authorizedAssetId,
	downloadAsset,
	type ReleaseAsset,
} from "../../../model-manager/release.js";
import type {
	StickerLabReleaseCategory,
	StickerLabReleaseFile,
	StickerLabReleaseGallery,
	StickerLabReleaseItem,
	StickerLabReleaseSelection,
} from "../../../preload-types/api-types/sticker-lab-api.js";
import { mapWithConcurrency } from "../local-reference-catalog/batch-reconciler.js";
import {
	readStableFile,
	resolveRegularDirectory,
} from "../local-reference-catalog/filesystem.js";
import { ReleaseGalleryError, withErrorCode } from "./errors.js";
import { createFileCache, type FileCache } from "./file-cache.js";
import {
	openReleaseStream,
	readPackFiles,
	type DownloadAsset,
} from "./pack-reader.js";
import { isIndexPinned, RELEASE_LIMITS, stickerReleaseIndex } from "./pin.js";
import {
	itemFiles,
	parseReleaseIndex,
	type ReleaseFile,
	type ReleaseIndex,
	type ReleaseItem,
} from "./release-index.js";

const FILE_CONCURRENCY = 8;

/** Receives a whole number from 0 to 100. A fallback can start it again. */
type ReportPercent = (percent: number) => void;

export interface ReleaseGallery {
	isConfigured(): boolean;
	/** Confirms access every time. The gallery is locked until that succeeds. */
	open(options: {
		onProgress: ReportPercent;
	}): Promise<StickerLabReleaseGallery>;
	listItems(options: { categoryId: string }): Promise<StickerLabReleaseItem[]>;
	/** Returns verified files. Only the ones not stored yet use the network. */
	download(options: {
		itemId: string;
		onProgress: ReportPercent;
	}): Promise<StickerLabReleaseSelection>;
}

interface LoadedGallery {
	cache: FileCache;
	index: ReleaseIndex;
	running: Map<string, Promise<StickerLabReleaseSelection>>;
}

/** Returns the canonical cache folder, and refuses links below it. */
async function prepareRoot({
	cacheRoot,
	pin,
}: {
	cacheRoot: string;
	pin: ReleaseAsset;
}): Promise<string> {
	return withErrorCode({
		fallback: "storage",
		run: async () => {
			await mkdir(cacheRoot, { recursive: true, mode: 0o700 });
			const root = await resolveRegularDirectory({
				directoryPath: cacheRoot,
				label: "Sticker cache",
			});
			// The same folders `sourceFile` uses for the index.
			await checkCachePath({
				cache: root,
				root: join(root, "downloads", pin.sha256),
			});
			return root;
		},
	});
}

async function loadIndex({
	download,
	onProgress,
	pin,
	root,
}: {
	download: DownloadAsset;
	onProgress: ReportPercent;
	pin: ReleaseAsset;
	root: string;
}): Promise<ReleaseIndex> {
	const path = await withErrorCode({
		fallback: "integrity",
		run: () =>
			sourceFile({
				asset: pin,
				source: {
					cache: root,
					offline: false,
					fetchAsset: async ({ asset }) =>
						Readable.from(
							await openReleaseStream({
								asset,
								download,
								onFraction: (fraction) =>
									onProgress(Math.floor(fraction * 100)),
							}),
							{ objectMode: false }
						),
				},
			}),
	});
	const bytes = await withErrorCode({
		fallback: "storage",
		run: () =>
			readStableFile({
				canonicalRoot: root,
				filePath: path,
				label: "Sticker index",
				maxBytes: RELEASE_LIMITS.indexBytes,
			}),
	});
	return parseReleaseIndex({ bytes, pin });
}

function summarize({
	index,
}: {
	index: ReleaseIndex;
}): StickerLabReleaseGallery {
	const categories = new Map<string, StickerLabReleaseCategory>();
	for (const { categoryId, categoryLabel, origin } of index.items) {
		const known = categories.get(categoryId);
		categories.set(categoryId, {
			id: categoryId,
			label: categoryLabel,
			itemCount: (known?.itemCount ?? 0) + 1,
			restricted: known?.restricted || origin === "reference",
		});
	}
	return {
		// The public library already offers the originals, so references lead.
		categories: [...categories.values()].sort(
			(left, right) => Number(right.restricted) - Number(left.restricted)
		),
		itemCount: index.items.length,
	};
}

async function describeItem({
	cache,
	item,
}: {
	cache: FileCache;
	item: ReleaseItem;
}): Promise<StickerLabReleaseItem> {
	const { displayName, id, origin, playback, thumbnail } = item;
	const files = itemFiles({ item });
	const stored = await Promise.all(files.map((file) => cache.has({ file })));
	return {
		id,
		displayName,
		origin,
		playback,
		thumbnail,
		byteSize: files.reduce((total, { asset }) => total + asset.bytes, 0),
		cached: stored.every(Boolean),
	};
}

/** Downloads the given files, one request per pack, and stores each of them. */
async function fetchFiles({
	cache,
	download,
	files,
	index,
	onProgress,
	tag,
}: {
	cache: FileCache;
	download: DownloadAsset;
	files: ReleaseFile[];
	index: ReleaseIndex;
	onProgress: ReportPercent;
	tag: string;
}): Promise<Map<ReleaseFile, Uint8Array>> {
	const packs = [...new Set(files.map(({ asset }) => asset.pack))];
	const contents = await mapWithConcurrency({
		concurrency: 1,
		inputs: [...packs.entries()],
		worker: async ({ input: [finished, pack] }) => {
			const wanted = files.filter(({ asset }) => asset.pack === pack);
			const received = await readPackFiles({
				download,
				onFraction: (fraction) =>
					onProgress(Math.floor(((finished + fraction) / packs.length) * 100)),
				pack: { ...index.packs[pack], tag },
				slices: wanted.map(({ asset }) => asset),
			});
			return mapWithConcurrency({
				concurrency: FILE_CONCURRENCY,
				inputs: [...wanted.entries()],
				worker: async ({ input: [position, file] }) => {
					const bytes = received[position];
					await cache.store({ bytes, file });
					return [file, bytes] as const;
				},
			});
		},
	});
	return new Map(contents.flat());
}

function toSelection({
	contents,
	item,
}: {
	contents: Map<ReleaseFile, Uint8Array>;
	item: ReleaseItem;
}): StickerLabReleaseSelection {
	const toFile = ({ file }: { file: ReleaseFile }): StickerLabReleaseFile => {
		const bytes = contents.get(file);
		if (!bytes) throw new ReleaseGalleryError({ code: "integrity" });
		const { asset, fileName, mimeType } = file;
		return { bytes, checksumSha256: asset.sha256, fileName, mimeType };
	};
	const { batchId, id, origin, runtimePackage } = item;
	return {
		id,
		origin,
		...(batchId === undefined ? {} : { batchId }),
		primary: toFile({ file: item }),
		...(runtimePackage && {
			runtimePackage: {
				descriptor: runtimePackage.descriptor,
				resources: runtimePackage.resources.map((resource) => ({
					...toFile({ file: resource }),
					resourceName: resource.resourceName,
				})),
			},
		}),
	};
}

export function createReleaseGallery({
	authorize = authorizedAssetId,
	cacheRoot,
	download = downloadAsset,
	pin = stickerReleaseIndex,
}: {
	authorize?: typeof authorizedAssetId;
	cacheRoot: string;
	download?: DownloadAsset;
	pin?: ReleaseAsset;
}): ReleaseGallery {
	let loaded: LoadedGallery | undefined;
	let isLocked = true;
	let opening: Promise<StickerLabReleaseGallery> | undefined;
	let accessGeneration = 0;

	function revokeAccess(): void {
		accessGeneration += 1;
		isLocked = true;
		loaded = undefined;
	}

	function requireOpen(): LoadedGallery {
		if (loaded && !isLocked) return loaded;
		throw new ReleaseGalleryError({ code: "locked" });
	}

	/** A failure from before the latest opening says nothing about it. */
	function lockIfAccessIsLost({
		error,
		source,
	}: {
		error: unknown;
		source: LoadedGallery;
	}): void {
		if (!(error instanceof ReleaseGalleryError) || loaded !== source) return;
		if (error.code !== "signed-out" && error.code !== "denied") return;
		revokeAccess();
	}

	async function confirmAndLoad({
		onProgress,
	}: {
		onProgress: ReportPercent;
	}): Promise<StickerLabReleaseGallery> {
		isLocked = true;
		try {
			await withErrorCode({
				fallback: "release-mismatch",
				run: () => authorize({ asset: pin, source: "stickers" }),
			});
			const root = await prepareRoot({ cacheRoot, pin });
			const index =
				loaded?.index ?? (await loadIndex({ download, onProgress, pin, root }));
			loaded = { cache: createFileCache({ root }), index, running: new Map() };
			isLocked = false;
			return summarize({ index });
		} catch (error) {
			revokeAccess();
			throw error;
		}
	}

	async function readItem({
		item,
		onProgress,
		source: { cache, index },
	}: {
		item: ReleaseItem;
		onProgress: ReportPercent;
		source: LoadedGallery;
	}): Promise<StickerLabReleaseSelection> {
		// A successful reopen preserves access. A lock invalidates pending reads permanently.
		const generation = accessGeneration;
		const files = itemFiles({ item });
		const contents = new Map<ReleaseFile, Uint8Array>();
		await mapWithConcurrency({
			concurrency: FILE_CONCURRENCY,
			inputs: files,
			worker: async ({ input: file }) => {
				const bytes = await cache.read({ file });
				if (bytes) contents.set(file, bytes);
			},
		});
		const fetched = await fetchFiles({
			cache,
			download,
			files: files.filter((file) => !contents.has(file)),
			index,
			onProgress: (percent) => {
				if (generation === accessGeneration) onProgress(percent);
			},
			tag: pin.tag,
		});
		if (opening) await opening;
		if (generation !== accessGeneration || isLocked)
			throw new ReleaseGalleryError({ code: "locked" });
		return toSelection({ contents: new Map([...contents, ...fetched]), item });
	}

	return {
		isConfigured: () => isIndexPinned({ index: pin }),
		open: ({ onProgress }) => {
			// Calls that arrive while a check is running share its answer.
			opening ??= confirmAndLoad({ onProgress }).finally(() => {
				opening = undefined;
			});
			return opening;
		},
		listItems: async ({ categoryId }) => {
			const { cache, index } = requireOpen();
			const items = index.items.filter(
				(item) => item.categoryId === categoryId
			);
			if (items.length === 0)
				throw new ReleaseGalleryError({ code: "not-found" });
			return Promise.all(items.map((item) => describeItem({ cache, item })));
		},
		download: async ({ itemId, onProgress }) => {
			const source = requireOpen();
			const active = source.running.get(itemId);
			if (active) return active;
			const item = source.index.items.find(({ id }) => id === itemId);
			if (!item) throw new ReleaseGalleryError({ code: "not-found" });
			const job = withErrorCode({
				fallback: "storage",
				run: () => readItem({ item, onProgress, source }),
			})
				.catch((error: unknown) => {
					lockIfAccessIsLost({ error, source });
					throw error;
				})
				.finally(() => source.running.delete(itemId));
			source.running.set(itemId, job);
			return job;
		},
	};
}
