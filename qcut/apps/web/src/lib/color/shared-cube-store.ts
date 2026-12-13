/**
 * The editor's shared 3D LUT cubes: every cube a filter effect refers to,
 * held once and found by its content id.
 *
 * A filter effect on a clip holds `{ sharedCubeId }` instead of the cube
 * (see electron/types/shared-cube-luts.ts for why), so the timeline, its
 * undo steps, its saves and its events stay small however many clips share
 * a filter. Renderers get the cube back through `resolveFilterEffectColor`,
 * always as the same object, which is what the GPU texture cache keys on.
 *
 * The store only grows during a session: ids are content ids, so an entry
 * never changes meaning, and an undo step may still refer to a cube the
 * current timeline no longer uses.
 */

import type {
	ColorCubeLut,
	MediaColorSettings,
	MediaFilterEffect,
	MediaFilterStack,
	TimelineTrack,
} from "@/types/timeline";
import { reportColorDegradation } from "./color-degradation";
import {
	type SharedCubeTable,
	isSharedCubeRef,
	mapSharedCubeSlots,
	readShareableCube,
	referToSharedCubes,
	sameCubeLut,
	sharedCubeId,
	sharedCubeIdsOf,
} from "../../../../../electron/types/shared-cube-luts";

/** One effect's payload with real cubes, as the renderers take it. */
export type ResolvedFilterEffectColor = Partial<
	Pick<MediaColorSettings, "lut" | "multiPass">
>;

const cubes = new Map<string, ColorCubeLut>();
/** The id of a cube object already in the store, so it is hashed once. */
let idsByCube = new WeakMap<object, string>();
let resolvedColors = new WeakMap<object, ResolvedFilterEffectColor>();
const reportedMissing = new Set<string>();
/** The color degradation a filter with a missing cube is reported as. */
export const FILTER_CUBE_MISSING = "filter-cube-missing";

/**
 * Keeps `cube` and answers its id. A cube the store already holds is not
 * kept twice. Undefined when a different cube already has the id, which
 * leaves that cube written in place.
 */
export function internSharedCube({
	cube,
}: {
	cube: ColorCubeLut;
}): string | undefined {
	const known = idsByCube.get(cube);
	if (known) return known;
	const id = sharedCubeId({ cube });
	const held = cubes.get(id);
	if (held && !sameCubeLut(held, cube)) return;
	if (!held) cubes.set(id, cube);
	idsByCube.set(cube, id);
	return id;
}

export function getSharedCube({
	id,
}: {
	id: string;
}): ColorCubeLut | undefined {
	return cubes.get(id);
}

/**
 * Takes cubes in under the ids they were stored with (project storage).
 * An entry that is not a usable cube is skipped.
 */
export function registerSharedCubes({
	table,
}: {
	table: Record<string, unknown>;
}): void {
	for (const [id, value] of Object.entries(table)) {
		if (cubes.has(id)) continue;
		const cube = readShareableCube(value);
		if (!cube) continue;
		cubes.set(id, cube);
		idsByCube.set(cube, id);
	}
}

/**
 * `holder` (a clip, an update, a filter stack's owner, or a list of them)
 * with every cube written in place moved to the store and referred to.
 */
export function shareCubes<T>({ holder }: { holder: T }): T {
	return referToSharedCubes({
		holder,
		intern: (cube) => internSharedCube({ cube }),
	});
}

/** The ids `holder` refers to that the store does not hold. */
export function missingSharedCubeIds({
	holder,
}: {
	holder: unknown;
}): string[] {
	return [...sharedCubeIdsOf({ holder })].filter((id) => !cubes.has(id));
}

/**
 * A filter stack from the editor API as the timeline keeps it: its cubes in
 * the store and referred to. A reference to a cube the store does not hold
 * is refused, since the clip would draw nothing.
 */
export function takeInFilterStack({
	filterStack,
}: {
	filterStack: MediaFilterStack;
}): MediaFilterStack {
	const taken = shareCubes({ holder: { filterStack } });
	const missing = missingSharedCubeIds({ holder: taken });
	if (missing.length > 0) {
		throw new Error(
			`filterStack refers to 3D LUT ${missing.join(", ")}, which this project does not hold. Write the cube itself ({ size, values }) where a request first uses it.`
		);
	}
	return taken.filterStack;
}

/** The cubes the timeline refers to, for a save or a timeline export. */
export function collectSharedCubes({
	tracks,
}: {
	tracks: readonly TimelineTrack[];
}): SharedCubeTable {
	const table: SharedCubeTable = {};
	for (const id of sharedCubeIdsOf({ holder: tracks })) {
		const cube = cubes.get(id);
		if (cube) table[id] = cube;
	}
	return table;
}

/**
 * An effect's payload with its cubes filled in from the store, or null when
 * a cube it refers to is not there (the effect then draws nothing, and the
 * missing id is reported). The answer is remembered per payload object, so
 * a clip's layers keep their identity from frame to frame.
 */
export function resolveFilterEffectColor({
	color,
}: {
	color: MediaFilterEffect["color"];
}): ResolvedFilterEffectColor | null {
	const remembered = resolvedColors.get(color);
	if (remembered) return remembered;
	let missing: string | undefined;
	const resolved = mapSharedCubeSlots({
		holder: { filterStack: { effects: [{ color }] } },
		map: (slot) => {
			if (!isSharedCubeRef(slot)) return slot;
			const cube = cubes.get(slot.sharedCubeId);
			if (!cube) missing = slot.sharedCubeId;
			return cube ?? slot;
		},
	}).filterStack.effects[0].color as ResolvedFilterEffectColor;
	if (missing !== undefined) {
		const detail = `A filter refers to 3D LUT ${missing}, which this project does not hold; the filter is not drawn.`;
		if (!reportedMissing.has(missing)) {
			reportedMissing.add(missing);
			// Said once per cube, in every build.
			console.error(`[SharedCubes] ${detail}`);
		}
		// Offered each time, to whoever listens for a picture that is not
		// what the timeline asks for: a report nobody hears yet is not used
		// up, and once heard the reporter keeps it to one per session.
		reportColorDegradation({ reason: FILTER_CUBE_MISSING, detail });
		// Not remembered: the cube may still arrive (a project that is loading).
		return null;
	}
	resolvedColors.set(color, resolved);
	return resolved;
}

/** Test seam: an empty store. */
export function resetSharedCubeStore(): void {
	cubes.clear();
	reportedMissing.clear();
	idsByCube = new WeakMap();
	resolvedColors = new WeakMap();
}
