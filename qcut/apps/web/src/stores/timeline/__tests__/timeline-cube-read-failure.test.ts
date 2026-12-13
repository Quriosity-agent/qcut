import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The timeline's storage as IndexedDB keeps it, in memory: one map per
 * database, records filed under their `id` field as `IndexedDBAdapter.set`
 * writes them. A test can make the reads of some keys fail.
 */
const disk = vi.hoisted(() => {
	const databases = new Map<string, Map<string, Record<string, unknown>>>();
	const state = {
		databases,
		/** Keys whose read rejects, as a broken record's would. */
		unreadable: (_key: string): boolean => false,
		writes: [] as string[],
	};
	class FakeIndexedDBAdapter {
		private readonly records: Map<string, Record<string, unknown>>;
		constructor(dbName: string, storeName: string) {
			const name = `${dbName}/${storeName}`;
			let records = databases.get(name);
			if (!records) {
				records = new Map();
				databases.set(name, records);
			}
			this.records = records;
		}
		async get(key: string) {
			if (state.unreadable(key)) throw new Error(`cannot read ${key}`);
			return this.records.get(key) ?? null;
		}
		async set(key: string, value: Record<string, unknown>) {
			const record = { id: key, ...structuredClone(value) };
			this.records.set(String(record.id), record);
			state.writes.push(String(record.id));
		}
		async remove(key: string) {
			this.records.delete(key);
		}
		async list() {
			return [...this.records.keys()];
		}
		async clear() {
			this.records.clear();
		}
	}
	return { ...state, state, FakeIndexedDBAdapter };
});

vi.mock("@/lib/storage/indexeddb-adapter", () => ({
	IndexedDBAdapter: disk.FakeIndexedDBAdapter,
}));

import {
	getSharedCube,
	resetSharedCubeStore,
	shareCubes,
} from "@/lib/color/shared-cube-store";
import { resetSharedCubeStorage } from "@/lib/storage/shared-cube-storage";
import { storageService } from "@/lib/storage/storage-service";
import { useProjectStore } from "@/stores/project-store";
import type { TProject } from "@/types/project";
import type {
	ColorCubeLut,
	MediaElement,
	TimelineTrack,
} from "@/types/timeline";
import { sharedCubeId } from "../../../../../../electron/types/shared-cube-luts";
import { resetTimelineLoadGuard } from "../timeline-load-guard";
import { clearAutoSaveTimer } from "../timeline-store-autosave";
import { useTimelineStore } from "../timeline-store";

/**
 * 2026-12-13, the first known issue of the shared-cube change: a project
 * whose filter's 3D LUT record could not be read opened with an empty
 * timeline, and the next save wrote that empty timeline over the stored
 * one. Here the whole path runs on the real storage service and store,
 * with only IndexedDB replaced.
 */

const PROJECT = "project-1";
const SCENE = "scene-1";

function cube(): ColorCubeLut {
	const values: number[] = [];
	for (let index = 0; index < 2 ** 3 * 3; index += 1) {
		values.push((index % 5) / 4);
	}
	return { size: 2, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

function filteredClip({ lut }: { lut: ColorCubeLut }): MediaElement {
	return {
		id: "clip-1",
		type: "media",
		name: "clip-1",
		mediaId: "media-1",
		startTime: 0,
		duration: 4,
		trimStart: 0,
		trimEnd: 0,
		filterStack: {
			enabled: true,
			effects: [
				{
					id: "filter-1",
					enabled: true,
					resourceId: "111",
					version: "cafe0123",
					intensity: 70,
					implementation: "single-lut",
					fidelity: "lut",
					color: {
						lut: {
							enabled: true,
							presetId: "filter-lab:111:cafe0123",
							name: "Filter 111",
							intensity: 70,
							skinProtection: 0,
							cube: lut,
						},
					},
				},
			],
		},
	};
}

/** The cube slot of the clip's filter, in the editor or in a stored timeline. */
function cubeSlotOf(tracks: readonly TimelineTrack[]): unknown {
	const clip = tracks
		.flatMap((track) => track.elements)
		.find((element) => element.id === "clip-1") as MediaElement | undefined;
	return clip?.filterStack?.effects[0].color.lut?.cube;
}

/** A session that starts with nothing in memory, as after a restart. */
function newSession(): void {
	resetSharedCubeStore();
	resetSharedCubeStorage();
	resetTimelineLoadGuard();
}

async function editAndLetAutosaveRun(): Promise<void> {
	vi.useFakeTimers();
	useTimelineStore.getState().addTrack("text");
	await vi.dynamicImportSettled();
	await vi.advanceTimersByTimeAsync(500);
	vi.useRealTimers();
}

describe("a project whose filter's 3D LUT record cannot be read", () => {
	const lut = cube();
	const id = sharedCubeId({ cube: lut });
	const cubeKey = `shared-cube:${id}`;

	beforeEach(async () => {
		disk.databases.clear();
		disk.state.writes.length = 0;
		disk.state.unreadable = () => false;
		newSession();
		useProjectStore.setState({
			activeProject: { id: PROJECT, currentSceneId: SCENE } as TProject,
			loadedProjectId: PROJECT,
			isLoading: false,
		});
		vi.spyOn(storageService, "loadProject").mockResolvedValue(null);
		vi.spyOn(console, "error").mockImplementation(() => {});
		// The project as an earlier session saved it: one clip with the filter.
		const tracks: TimelineTrack[] = shareCubes({
			holder: [
				{
					id: "track-1",
					name: "Main Track",
					type: "media",
					isMain: true,
					elements: [filteredClip({ lut })],
				},
			],
		});
		await storageService.saveProjectTimeline({
			projectId: PROJECT,
			sceneId: SCENE,
			tracks,
		});
		expect(disk.state.writes).toEqual([cubeKey, "timeline"]);
		disk.state.writes.length = 0;
		newSession();
	});

	afterEach(() => {
		clearAutoSaveTimer();
		vi.useRealTimers();
		vi.restoreAllMocks();
		useProjectStore.setState({ activeProject: null, loadedProjectId: null });
	});

	it("opens with its timeline, and an edit saves that timeline with the reference", async () => {
		disk.state.unreadable = (key) => key === cubeKey;

		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		// The clip is there and still names its cube; only the cube is not.
		expect(cubeSlotOf(useTimelineStore.getState().tracks)).toEqual({
			sharedCubeId: id,
		});
		expect(getSharedCube({ id })).toBeUndefined();

		await editAndLetAutosaveRun();

		// What was saved is the project's timeline, not an empty one, and the
		// cube's record was neither rewritten nor lost.
		expect(disk.state.writes).toEqual(["timeline"]);
		const stored = await storageService.loadTimeline({
			projectId: PROJECT,
			sceneId: SCENE,
		});
		expect(cubeSlotOf(stored ?? [])).toEqual({ sharedCubeId: id });
		expect(stored?.some((track) => track.type === "text")).toBe(true);

		// Once the record can be read again, the filter is back.
		disk.state.unreadable = () => false;
		newSession();
		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(getSharedCube({ id })).toEqual(lut);
		expect(cubeSlotOf(useTimelineStore.getState().tracks)).toEqual({
			sharedCubeId: id,
		});
	});

	it("keeps its stored timeline when the timeline record itself cannot be read", async () => {
		disk.state.unreadable = (key) => key === "timeline";

		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(cubeSlotOf(useTimelineStore.getState().tracks)).toBeUndefined();

		await editAndLetAutosaveRun();
		await useTimelineStore.getState().saveImmediate();
		expect(disk.state.writes).toEqual([]);

		disk.state.unreadable = () => false;
		const stored = await storageService.loadTimeline({
			projectId: PROJECT,
			sceneId: SCENE,
		});
		expect(cubeSlotOf(stored ?? [])).toEqual({ sharedCubeId: id });
	});
});
