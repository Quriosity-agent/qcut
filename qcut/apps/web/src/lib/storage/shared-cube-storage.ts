/**
 * Where a project keeps the 3D LUT cubes its filter effects refer to: beside
 * its timeline, one record per cube.
 *
 * The timeline record holds references only, so saving it stays cheap
 * however heavy the cubes are; a cube is written the first time a save
 * needs it and read back when the project is opened.
 */

import type { ColorCubeLut, TimelineTrack } from "@/types/timeline";
import {
	getSharedCube,
	registerSharedCubes,
} from "@/lib/color/shared-cube-store";
import { sharedCubeIdsOf } from "../../../../../electron/types/shared-cube-luts";

const KEY_PREFIX = "shared-cube:";

/** The part of a storage adapter the cube records need. */
export interface SharedCubeRecords {
	get: (key: string) => Promise<ColorCubeLut | null>;
	set: (key: string, value: ColorCubeLut) => Promise<void>;
	remove: (key: string) => Promise<void>;
	list: () => Promise<string[]>;
}

export interface SharedCubeLocation {
	/** Names the timeline's storage, e.g. its database name. */
	scope: string;
	records: SharedCubeRecords;
}

/** The cube ids each location is known to hold, listed once per session. */
const storedIds = new Map<string, Promise<Set<string>>>();

function storedIdsOf({
	scope,
	records,
}: SharedCubeLocation): Promise<Set<string>> {
	let known = storedIds.get(scope);
	if (!known) {
		known = records
			.list()
			.then(
				(keys) =>
					new Set(
						keys
							.filter((key) => key.startsWith(KEY_PREFIX))
							.map((key) => key.slice(KEY_PREFIX.length))
					)
			);
		// A failed listing is asked again by the next save.
		known.catch(() => storedIds.delete(scope));
		storedIds.set(scope, known);
	}
	return known;
}

function referredIds({
	tracks,
}: {
	tracks: readonly TimelineTrack[];
}): string[] {
	return [...sharedCubeIdsOf({ holder: tracks })];
}

/**
 * Writes the cubes `tracks` refer to that the location does not hold yet.
 * Runs before the timeline itself is written, so a stored timeline never
 * refers to a cube that is not there. A timeline without shared cubes
 * touches nothing.
 */
export async function saveSharedCubes({
	scope,
	records,
	tracks,
}: SharedCubeLocation & { tracks: readonly TimelineTrack[] }): Promise<void> {
	const ids = referredIds({ tracks });
	if (ids.length === 0) return;
	const stored = await storedIdsOf({ scope, records });
	for (const id of ids) {
		if (stored.has(id)) continue;
		// Not in this session's store: the timeline was read from this
		// location and not opened, so the record is already there or was
		// never written; either way there is nothing to add.
		const cube = getSharedCube({ id });
		if (!cube) continue;
		await records.set(`${KEY_PREFIX}${id}`, cube);
		stored.add(id);
	}
}

/**
 * Reads the cubes `tracks` refer to into the editor's cube store. Cubes the
 * store already holds are not read again.
 */
export async function loadSharedCubes({
	records,
	tracks,
}: SharedCubeLocation & { tracks: readonly TimelineTrack[] }): Promise<void> {
	const table: Record<string, ColorCubeLut> = {};
	for (const id of referredIds({ tracks })) {
		if (getSharedCube({ id })) continue;
		const record = await records.get(`${KEY_PREFIX}${id}`);
		if (!record) continue;
		// The record's own key stays behind: only the cube goes on.
		table[id] = {
			size: record.size,
			domainMin: record.domainMin,
			domainMax: record.domainMax,
			values: record.values,
		};
	}
	registerSharedCubes({ table });
}

/** Removes every cube record of a timeline that is being deleted. */
export async function removeSharedCubes({
	scope,
	records,
}: SharedCubeLocation): Promise<void> {
	storedIds.delete(scope);
	for (const key of await records.list()) {
		if (key.startsWith(KEY_PREFIX)) await records.remove(key);
	}
}

/** Test seam: forget what each location is known to hold. */
export function resetSharedCubeStorage(): void {
	storedIds.clear();
}
