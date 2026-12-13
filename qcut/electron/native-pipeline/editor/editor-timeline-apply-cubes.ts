/**
 * The 3D LUT cubes of filter effects in `editor timeline apply`.
 *
 * A manifest names such a cube in place, or as `{ sharedCubeId }` with the
 * cube in its `sharedCubes` table (the shape `timeline export` writes).
 * Inside the apply every cube is a reference and is held once: the
 * read-back then compares the same small values the editor answers with,
 * and a request sends a cube only the first time one of its elements uses
 * it (the editor keeps it from then on).
 *
 * @module electron/native-pipeline/editor/editor-timeline-apply-cubes
 */
import {
	type SharedCubeTable,
	internIntoTable,
	isSharedCubeRef,
	mapSharedCubeSlots,
	referToSharedCubes,
	takeRequestItems,
} from "../../types/shared-cube-luts.js";
import { isRecord, type TimelineManifest } from "./editor-timeline-manifest.js";

/**
 * What one request's cubes may take. A batch's elements come on top; the
 * two stay inside the batch route's 64 MB body limit.
 */
const REQUEST_CUBE_BYTES = 40 * 1024 * 1024;

/** The cubes of one apply: each by its id, and which the editor has by now. */
export interface ManifestCubes {
	table: SharedCubeTable;
	sent: Set<string>;
}

/**
 * The manifest with every filter cube turned into a reference by content
 * id, and the cubes themselves. A reference the manifest's own table does
 * not hold is left as it is: the project may hold that cube already, and
 * the editor says so when it does not.
 */
export function shareManifestCubes({
	manifest,
}: {
	manifest: TimelineManifest;
}): { manifest: TimelineManifest; cubes: ManifestCubes } {
	const given = isRecord(manifest.sharedCubes) ? manifest.sharedCubes : {};
	// The manifest's names for its cubes need not be content ids, so each
	// reference is first replaced by the cube it names.
	const written = mapSharedCubeSlots({
		holder: manifest,
		map: (slot) =>
			isSharedCubeRef(slot) && given[slot.sharedCubeId] !== undefined
				? given[slot.sharedCubeId]
				: slot,
	});
	const table: SharedCubeTable = {};
	const named = new WeakMap<object, string | undefined>();
	const shared = referToSharedCubes({
		holder: written,
		intern: (cube) => {
			if (!named.has(cube)) named.set(cube, internIntoTable({ table, cube }));
			return named.get(cube);
		},
	});
	return {
		// The table goes with the manifest, so its size still counts the cubes.
		manifest:
			Object.keys(table).length > 0
				? { ...shared, sharedCubes: table }
				: shared,
		cubes: { table, sent: new Set() },
	};
}

/**
 * The start of `items` (a batch's elements or updates) that one request
 * carries, with the cubes the editor does not have yet written in place.
 */
export function takeBatchWithCubes<T>({
	items,
	cubes,
	maxItems,
}: {
	items: readonly T[];
	cubes: ManifestCubes;
	maxItems: number;
}): { count: number; body: T[] } {
	return takeRequestItems({
		items,
		table: cubes.table,
		sent: cubes.sent,
		maxItems,
		maxCubeBytes: REQUEST_CUBE_BYTES,
	});
}
