import { join } from "node:path";
import { type AssetPreference, groupAssets } from "./asset-groups.js";
import {
	type AssetRow,
	readAssetManifest,
	StudioFilesError,
} from "./asset-manifest.js";
import {
	createItemFinder,
	createMediaResolver,
	isUnchanged,
	type LocalMedia,
} from "./asset-media.js";
import { readPreferences, writePreference } from "./asset-preferences.js";
import type { StudioAssetList, StudioAssetsRequest } from "./contract.js";

type Binding = (input: { projectId: string }) => string | undefined;

const SYNC_HINT = 'Run "qcut studio sync now" and try again.';
const UNREADABLE = `Cannot read the local Studio files. ${SYNC_HINT}`;
// Below the 115 seconds that the HTTP bridge waits: a choice that its caller
// already saw fail must not be saved afterwards.
const SELECT_LIMIT_MS = 110_000;

/** Captures the bound canvas and returns a check that it is still the same one. */
function captureBinding({
	binding,
	request: { projectId, cloudProjectId: requested },
}: {
	binding: Binding;
	request: StudioAssetsRequest;
}) {
	const cloudProjectId = binding({ projectId });
	if (!cloudProjectId) throw new Error("Bind a cloud canvas first");
	if (requested && requested !== cloudProjectId)
		throw new Error(
			"Canvas mismatch. This project is bound to another canvas."
		);

	function assertCurrent() {
		let current: string | undefined;
		try {
			current = binding({ projectId });
		} catch {
			// The project was closed or switched: same outcome as a rebind.
		}
		if (current !== cloudProjectId)
			throw new Error(
				"The open project or its canvas changed during the request. Nothing was saved. Try again."
			);
	}

	return { cloudProjectId, assertCurrent };
}

// File system and JSON errors can quote absolute paths or manifest content.
function withoutDetails<T>({
	work,
	message,
}: {
	work: () => T;
	message: string;
}): T {
	try {
		return work();
	} catch {
		throw new Error(message);
	}
}

function resolvePreference({
	rows,
	media,
	nodeId,
	assetId,
}: {
	rows: AssetRow[];
	media: Map<string, LocalMedia>;
	nodeId: string;
	assetId: string;
}): AssetPreference {
	const nodeRows = rows.filter((row) => row.nodeId === nodeId);
	if (!nodeRows.length)
		throw new Error(
			"Unknown node. No synced result of this canvas has that --node ID."
		);
	const versions = nodeRows.filter(
		({ assetId: id, type }) =>
			id === assetId && type !== "subtitle" && type !== "document"
	);
	const [version] = versions;
	if (!version)
		throw new Error(
			"Unknown version. That --asset-id is not a media result of this node."
		);
	const { sha256 } = version;
	if (versions.some((row) => row.sha256 !== sha256))
		throw new Error(
			`Ambiguous version. The local manifest lists different files for that --asset-id. ${SYNC_HINT}`
		);
	if (!media.has(sha256))
		throw new Error(
			'This version is not in the media library. If it was removed, use "Sync project folder" in the Media panel. Otherwise run "qcut studio sync now". Then try again.'
		);
	return { assetId, sha256 };
}

export function createStudioAssets({
	root,
	settings,
	binding,
	library,
}: {
	root: () => string;
	settings: string;
	binding: Binding;
	/** Asks the editor for the StudioLibraryItem list of the open project. */
	library: (input: { projectId: string }) => Promise<unknown>;
}): (request: StudioAssetsRequest) => Promise<StudioAssetList> {
	const resolveMedia = createMediaResolver();
	const savedOrder = new Map<string, number>();
	let requests = 0;

	return async (request) => {
		const { projectId, nodeId } = request;
		const order = ++requests;
		const started = performance.now();
		const { cloudProjectId, assertCurrent } = captureBinding({
			binding,
			request,
		});

		async function read<T>(work: () => Promise<T>): Promise<T> {
			try {
				return await work();
			} catch (error) {
				assertCurrent();
				if (error instanceof StudioFilesError) throw error;
				throw new Error(UNREADABLE);
			}
		}

		async function readLibrary() {
			try {
				return createItemFinder({ items: await library({ projectId }) });
			} catch {
				assertCurrent();
				throw new Error(
					"Cannot check the media library. Keep the project open in the editor and try again."
				);
			}
		}

		const manifest = await read(() =>
			readAssetManifest({ root: root(), projectId, cloudProjectId })
		);
		assertCurrent();
		if (!manifest) {
			if (request.action === "select")
				throw new Error(`This canvas is not synced yet. ${SYNC_HINT}`);
			return {
				projectId,
				cloudProjectId,
				synced: false,
				nodes: [],
				ungrouped: [],
				unmatchedSubtitles: [],
				skipped: 0,
				truncated: false,
			};
		}

		const { rows, blockedRuns, title, revision, skipped } = manifest;
		const wanted =
			nodeId === undefined
				? undefined
				: new Set(
						rows
							.filter((row) => row.nodeId === nodeId)
							.map(({ sha256 }) => sha256)
					);
		const before = await readLibrary();
		assertCurrent();
		const media = await read(() =>
			resolveMedia({ media: manifest.media, rows, wanted, findItem: before })
		);
		assertCurrent();
		// Hashing can take minutes, and an item can be removed meanwhile.
		const after = await readLibrary();
		for (const [sha256, { mediaId, name }] of media) {
			if (after({ media: manifest.media, name }) !== mediaId)
				media.delete(sha256);
		}
		// No await below: nothing can change between these checks and the write.
		assertCurrent();
		const scope = { settings, projectId, cloudProjectId };
		if (request.action === "select") {
			const target = JSON.stringify([
				projectId,
				cloudProjectId,
				request.nodeId,
			]);
			if ((savedOrder.get(target) ?? 0) > order)
				throw new Error(
					"A newer choice for this node was saved meanwhile. It was kept."
				);
			if (performance.now() - started > SELECT_LIMIT_MS)
				throw new Error(
					"Checking the media took too long. Nothing was saved. Try again."
				);
			const preference = resolvePreference({
				rows,
				media,
				nodeId: request.nodeId,
				assetId: request.assetId,
			});
			const chosen = media.get(preference.sha256);
			if (
				!chosen ||
				!isUnchanged({
					path: join(manifest.media, chosen.name),
					stamp: chosen.stamp,
				})
			)
				throw new Error(
					"The media file changed during the request. Nothing was saved. Try again."
				);
			withoutDetails({
				work: () =>
					writePreference({ ...scope, nodeId: request.nodeId, preference }),
				message: "Cannot save the version choice on this computer.",
			});
			savedOrder.set(target, order);
		}
		const preferences = withoutDetails({
			work: () => readPreferences(scope),
			message: "Cannot read the saved version choices on this computer.",
		});
		return {
			projectId,
			cloudProjectId,
			synced: true,
			title,
			revision,
			skipped,
			...groupAssets({ rows, blockedRuns, media, preferences, nodeId }),
		};
	};
}
