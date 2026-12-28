import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { createMediaId } from "../claude/handlers/claude-media-names.js";
import type { AssetRow } from "./asset-manifest.js";
import type { StudioLibraryItem } from "./contract.js";
import { indexMedia, libraryType, mediaSuffix } from "./sync-library.js";

export interface LocalMedia {
	mediaId: string;
	name: string;
}

interface CachedDigest {
	stamp: string;
	digest: Promise<string | undefined>;
}

// Matches the manifest row limit, so one library never evicts its own entries.
const MAX_CACHED_DIGESTS = 20_000;
const READ_CHUNK_BYTES = 1024 * 1024;

async function fileState({ path }: { path: string }) {
	try {
		const stat = await lstat(path);
		if (!stat.isFile()) return;
		const { size, mtimeMs, ctimeMs } = stat;
		return { size, stamp: `${size}:${mtimeMs}:${ctimeMs}` };
	} catch {
		return;
	}
}

/** The file's sha256, or undefined if it is unreadable or changed meanwhile. */
async function digestFile({ path, stamp }: { path: string; stamp: string }) {
	try {
		const hash = createHash("sha256");
		const stream = createReadStream(path, { highWaterMark: READ_CHUNK_BYTES });
		for await (const chunk of stream) hash.update(chunk);
		const after = await fileState({ path });
		return after?.stamp === stamp ? hash.digest("hex") : undefined;
	} catch {
		return;
	}
}

/** The library item ID of a file in the media folder, if it still has one. */
export type FindItem = (input: {
	media: string;
	name: string;
}) => string | undefined;

/**
 * Removing an item in the editor keeps its file on disk, so only the editor
 * knows what is in the library. An item that was registered under another ID
 * is still found by its path.
 */
export function createItemFinder({ items }: { items: unknown }): FindItem {
	if (!Array.isArray(items)) throw new Error("Invalid media library");
	const ids = new Set<string>();
	const byPath = new Map<string, string>();
	for (const item of items as unknown[]) {
		const { id, path } = (item ?? {}) as Partial<StudioLibraryItem>;
		if (typeof id !== "string") throw new Error("Invalid media library");
		ids.add(id);
		if (typeof path === "string") byPath.set(path, id);
	}
	return ({ media, name }) => {
		const id = createMediaId({ fileName: name });
		return ids.has(id) ? id : byPath.get(join(media, name));
	};
}

async function mediaIndex({
	media,
	findItem,
}: {
	media: string;
	findItem: FindItem;
}) {
	try {
		if (!(await lstat(media)).isDirectory()) return new Map<string, string>();
		return await indexMedia({
			media,
			accepts: (name) => findItem({ media, name }) !== undefined,
		});
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		return new Map<string, string>();
	}
}

/**
 * Sync registers each checksum once, from the first row whose mirror file is
 * usable. Rows without a usable file come last: they can only point at an item
 * that an earlier sync registered.
 */
function rowsByChecksum({ rows }: { rows: AssetRow[] }) {
	const groups = new Map<string, AssetRow[]>();
	for (const available of [true, false]) {
		for (const row of rows) {
			if (row.available !== available || !libraryType(row)) continue;
			const group = groups.get(row.sha256);
			if (group) group.push(row);
			else groups.set(row.sha256, [row]);
		}
	}
	return groups;
}

/**
 * Finds the library items that Studio sync registered for manifest rows, keyed
 * by sha256. Read only. Files are hashed one at a time per call, and
 * overlapping calls share the work for the same file.
 */
export function createMediaResolver() {
	const cache = new Map<string, CachedDigest>();

	function cachedDigest({ path, stamp }: { path: string; stamp: string }) {
		const cached = cache.get(path);
		const entry =
			cached?.stamp === stamp
				? cached
				: { stamp, digest: digestFile({ path, stamp }) };
		// Reinserting keeps the map in least recently used order.
		cache.delete(path);
		cache.set(path, entry);
		if (cache.size > MAX_CACHED_DIGESTS) {
			const [oldest] = cache.keys();
			cache.delete(oldest);
		}
		return entry;
	}

	async function matches({ path, row }: { path: string; row: AssetRow }) {
		const state = await fileState({ path });
		if (!state || state.size !== row.bytes) return false;
		const entry = cachedDigest({ path, stamp: state.stamp });
		const digest = await entry.digest;
		// A failed or interrupted read must be retried by the next call.
		if (digest === undefined && cache.get(path) === entry) cache.delete(path);
		return digest === row.sha256;
	}

	return async ({
		media,
		rows,
		wanted,
		findItem,
	}: {
		media: string;
		/** Files without a library item are ignored and not read. */
		findItem: FindItem;
		/** Every row, so shared bytes resolve to the item that sync chose. */
		rows: AssetRow[];
		/** Only read files for these checksums. */
		wanted?: Set<string>;
	}): Promise<Map<string, LocalMedia>> => {
		const resolved = new Map<string, LocalMedia>();
		const known = await mediaIndex({ media, findItem });
		for (const [sha256, group] of rowsByChecksum({ rows })) {
			if (wanted && !wanted.has(sha256)) continue;
			for (const row of group) {
				const name = known.get(mediaSuffix(row));
				const mediaId = name && findItem({ media, name });
				if (!mediaId || !(await matches({ path: join(media, name), row })))
					continue;
				resolved.set(sha256, { mediaId, name });
				break;
			}
		}
		return resolved;
	};
}
