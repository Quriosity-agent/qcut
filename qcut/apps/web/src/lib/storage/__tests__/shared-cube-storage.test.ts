import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	getSharedCube,
	resetSharedCubeStore,
	shareCubes,
} from "@/lib/color/shared-cube-store";
import type {
	ColorCubeLut,
	MediaElement,
	TimelineTrack,
} from "@/types/timeline";
import { sharedCubeId } from "../../../../../../electron/types/shared-cube-luts";
import {
	type SharedCubeRecords,
	loadSharedCubes,
	removeSharedCubes,
	resetSharedCubeStorage,
	saveSharedCubes,
} from "../shared-cube-storage";

function cube({ seed = 0 }: { seed?: number } = {}): ColorCubeLut {
	const values: number[] = [];
	for (let index = 0; index < 2 ** 3 * 3; index += 1) {
		values.push(((index + seed) % 5) / 4);
	}
	return { size: 2, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

function clip({ id, lut }: { id: string; lut?: ColorCubeLut }): MediaElement {
	return {
		id,
		type: "media",
		name: id,
		mediaId: "m",
		startTime: 0,
		duration: 1,
		trimStart: 0,
		trimEnd: 0,
		...(lut
			? {
					filterStack: {
						enabled: true,
						effects: [
							{
								id: "a",
								enabled: true,
								resourceId: "111",
								version: "cafe0123",
								intensity: 70,
								implementation: "single-lut",
								fidelity: "lut",
								color: {
									lut: {
										enabled: true,
										presetId: "p",
										name: "n",
										intensity: 70,
										skinProtection: 0,
										cube: lut,
									},
								},
							},
						],
					},
				}
			: {}),
	};
}

function timeline(elements: MediaElement[]): TimelineTrack[] {
	return shareCubes({
		holder: [{ id: "main", name: "Main", type: "media", elements }],
	});
}

/** Records as the timeline's IndexedDB store keeps them: the key rides along. */
function fakeRecords() {
	const stored = new Map<string, ColorCubeLut & { id: string }>();
	const records: SharedCubeRecords = {
		get: vi.fn(async (key) => stored.get(key) ?? null),
		set: vi.fn(async (key, value) => {
			stored.set(key, { id: key, ...structuredClone(value) });
		}),
		remove: vi.fn(async (key) => {
			stored.delete(key);
		}),
		list: vi.fn(async () => ["timeline", ...stored.keys()]),
	};
	return { stored, records };
}

describe("a project's shared cubes in storage", () => {
	beforeEach(() => {
		resetSharedCubeStore();
		resetSharedCubeStorage();
	});

	it("touches nothing for a timeline without shared cubes", async () => {
		const { records } = fakeRecords();
		await saveSharedCubes({
			scope: "timeline-p1",
			records,
			tracks: timeline([clip({ id: "a" })]),
		});
		expect(records.list).not.toHaveBeenCalled();
		expect(records.set).not.toHaveBeenCalled();
	});

	it("writes a cube once, however many clips and saves refer to it", async () => {
		const { stored, records } = fakeRecords();
		const lut = cube();
		const tracks = timeline([
			clip({ id: "a", lut }),
			clip({ id: "b", lut: cube() }),
			clip({ id: "c" }),
		]);
		await saveSharedCubes({ scope: "timeline-p1", records, tracks });
		await saveSharedCubes({ scope: "timeline-p1", records, tracks });
		const key = `shared-cube:${sharedCubeId({ cube: lut })}`;
		expect([...stored.keys()]).toEqual([key]);
		expect(records.set).toHaveBeenCalledTimes(1);
		expect(records.list).toHaveBeenCalledTimes(1);

		// A second cube is added; the first is not written again.
		await saveSharedCubes({
			scope: "timeline-p1",
			records,
			tracks: timeline([
				clip({ id: "a", lut }),
				clip({ id: "d", lut: cube({ seed: 1 }) }),
			]),
		});
		expect(records.set).toHaveBeenCalledTimes(2);
		expect(stored.size).toBe(2);
	});

	it("writes a cube another scene already holds to this scene too", async () => {
		const first = fakeRecords();
		const second = fakeRecords();
		const tracks = timeline([clip({ id: "a", lut: cube() })]);
		await saveSharedCubes({ scope: "timeline-p1-s1", ...first, tracks });
		await saveSharedCubes({ scope: "timeline-p1-s2", ...second, tracks });
		expect(first.stored.size).toBe(1);
		expect(second.stored.size).toBe(1);
	});

	it("reads the cubes a timeline refers to back into the editor's store", async () => {
		const { records } = fakeRecords();
		const lut = cube({ seed: 2 });
		const id = sharedCubeId({ cube: lut });
		const tracks = timeline([clip({ id: "a", lut })]);
		await saveSharedCubes({ scope: "timeline-p1", records, tracks });

		// A new session: the editor's store is empty until the project loads.
		resetSharedCubeStore();
		resetSharedCubeStorage();
		expect(getSharedCube({ id })).toBeUndefined();
		await loadSharedCubes({ scope: "timeline-p1", records, tracks });
		expect(getSharedCube({ id })).toEqual(lut);
		// Only the cube: the record's storage key is not part of it.
		expect(Object.keys(getSharedCube({ id }) ?? {}).sort()).toEqual([
			"domainMax",
			"domainMin",
			"size",
			"values",
		]);
		// A cube the store holds is not read again.
		await loadSharedCubes({ scope: "timeline-p1", records, tracks });
		expect(records.get).toHaveBeenCalledTimes(1);
	});

	it("leaves a stored record alone when the cube is not in this session's store", async () => {
		const { stored, records } = fakeRecords();
		const tracks = timeline([clip({ id: "a", lut: cube() })]);
		await saveSharedCubes({ scope: "timeline-p1", records, tracks });
		// The timeline is read and saved back without the project being open.
		resetSharedCubeStore();
		resetSharedCubeStorage();
		await saveSharedCubes({ scope: "timeline-p1", records, tracks });
		expect(stored.size).toBe(1);
		expect(records.set).toHaveBeenCalledTimes(1);
	});

	it("removes a deleted timeline's cube records and nothing else", async () => {
		const { stored, records } = fakeRecords();
		await saveSharedCubes({
			scope: "timeline-p1",
			records,
			tracks: timeline([clip({ id: "a", lut: cube() })]),
		});
		await removeSharedCubes({ scope: "timeline-p1", records });
		expect(stored.size).toBe(0);
		expect(records.remove).toHaveBeenCalledTimes(1);
		expect(records.remove).not.toHaveBeenCalledWith("timeline");
	});
});
