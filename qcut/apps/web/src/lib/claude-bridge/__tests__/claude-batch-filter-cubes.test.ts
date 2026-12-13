import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 2026-12-13: `editor element filter --track-id <main>` put a catalogue
 * filter on 47 clips. Each clip kept its own copy of the filter's 64³ LUT
 * (about 15 MB as JSON), every request copied the whole timeline for undo,
 * and the editor's renderer ran out of memory around the 20th clip. A
 * filter's cube is now kept once and the clips refer to it.
 */

vi.mock("@/stores/media/media-store", () => ({
	useMediaStore: { getState: () => ({ mediaItems: [] }) },
	getMediaAspectRatio: vi.fn(() => 16 / 9),
}));
vi.mock("@/lib/storage/storage-service", () => ({
	storageService: {
		saveTimeline: vi.fn(() => Promise.resolve()),
		saveProjectTimeline: vi.fn(() => Promise.resolve()),
		loadTimeline: vi.fn(() => Promise.resolve(null)),
	},
}));
vi.mock("@/stores/project-store", () => ({
	useProjectStore: {
		getState: vi.fn(() => ({
			activeProject: { id: "p1", name: "Film", fps: 24 },
			loadedProjectId: "p1",
		})),
	},
}));
vi.mock("@/lib/project/project-folder-sync", () => ({
	syncProjectFolder: vi.fn(async () => undefined),
}));
vi.mock("@/stores/editor/editor-store", () => ({
	useEditorStore: {
		getState: vi.fn(() => ({ currentTime: 0, setCurrentTime: vi.fn() })),
	},
}));
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

import { mediaFilterStackLayers } from "@/lib/color/color-filter-stack";
import {
	getSharedCube,
	resetSharedCubeStore,
} from "@/lib/color/shared-cube-store";
import { useTimelineStore } from "@/stores/timeline/timeline-store";
import type {
	ColorCubeLut,
	MediaElement,
	TimelineTrack,
} from "@/types/timeline";
import type {
	ClaudeBatchUpdateResponse,
	ClaudeTimeline,
} from "../../../../../../electron/types/claude-api";
import {
	isSharedCubeRef,
	sharedCubeId,
} from "../../../../../../electron/types/shared-cube-luts";
import { setupBatchHandlers } from "../claude-timeline-bridge-batch";
import { setupRequestHandlers } from "../claude-timeline-bridge-request";

const CLIPS = 47;

/** A catalogue filter's cube: 64³ RGB triplets of float32 values. */
function catalogueCube(): ColorCubeLut {
	const size = 64;
	const values: number[] = [];
	for (let index = 0; index < size ** 3 * 3; index += 1) {
		values.push(Math.fround(((index * 31) % 255) / 255));
	}
	return { size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

/** The effect `editor element filter` resolves for 电影柔光. */
function softGlowStack({ cube }: { cube: unknown }) {
	return {
		enabled: true,
		effects: [
			{
				id: "filter-1",
				enabled: true,
				resourceId: "7447126702137904420",
				version: "9673f80b8e2f5a07f02f9ce1130b784a",
				intensity: 55,
				implementation: "shader",
				fidelity: "structural",
				color: {
					multiPass: {
						enabled: true,
						presetId: "jianying:7447126702137904420",
						name: "电影柔光",
						intensity: 55,
						fidelity: "structural",
						passes: [
							{ kind: "bloom", threshold: 0.86, radius: 13, amount: 70 },
							{ kind: "lut", cube, intensity: 80 },
						],
					},
				},
			},
		],
	};
}

function setTimeline() {
	const elements: MediaElement[] = Array.from(
		{ length: CLIPS },
		(_, index) => ({
			id: `clip-${index + 1}`,
			type: "media",
			name: `clip ${index + 1}`,
			mediaId: "grey",
			startTime: index,
			duration: 60,
			trimStart: index,
			trimEnd: 60 - index - 1,
		})
	);
	const tracks: TimelineTrack[] = [
		{ id: "main", name: "主轨道", type: "media", isMain: true, elements },
	];
	useTimelineStore.setState({
		_tracks: tracks,
		tracks,
		history: [],
		redoStack: [],
	});
}

function batchUpdate() {
	let onUpdate: ((data: unknown) => Promise<void>) | undefined;
	const sendBatchUpdateElementsResponse = vi.fn();
	setupBatchHandlers({
		claudeAPI: {
			onBatchUpdateElements: (callback: typeof onUpdate) => {
				onUpdate = callback;
			},
			sendBatchUpdateElementsResponse,
		} as never,
		sharedUtils: {} as never,
	});
	if (!onUpdate) throw new Error("batch update handler not registered");
	const update = onUpdate;
	return async (
		updates: Array<{ elementId: string; changes: unknown }>
	): Promise<ClaudeBatchUpdateResponse> => {
		await update({ requestId: "filter", updates });
		return sendBatchUpdateElementsResponse.mock.lastCall?.[1];
	};
}

async function exportTimeline(): Promise<ClaudeTimeline> {
	let onRequest: ((request: unknown) => Promise<void>) | undefined;
	const sendResponse = vi.fn();
	setupRequestHandlers({
		claudeAPI: {
			onRequest: (callback: typeof onRequest) => {
				onRequest = callback;
			},
			sendResponse,
			onApply: vi.fn(),
		} as never,
	});
	if (!onRequest) throw new Error("timeline request handler not registered");
	await onRequest({ requestId: "export" });
	return sendResponse.mock.lastCall?.[0];
}

function clips(): MediaElement[] {
	return useTimelineStore.getState().tracks[0].elements as MediaElement[];
}

function passCube(element: MediaElement): unknown {
	const pass = element.filterStack?.effects[0].color.multiPass?.passes[1];
	return pass?.kind === "lut" ? pass.cube : undefined;
}

describe("a catalogue filter on every clip of a track", () => {
	beforeEach(() => {
		resetSharedCubeStore();
		setTimeline();
	});

	it("keeps the cube once: the clips, the undo step and the export stay small", async () => {
		const cube = catalogueCube();
		const id = sharedCubeId({ cube });
		const oneClipBytes = JSON.stringify(softGlowStack({ cube })).length;
		expect(oneClipBytes).toBeGreaterThan(10 * 1024 * 1024);

		// The request as the CLI sends it: the cube in the first update, a
		// reference in the others.
		const ids = clips().map((element) => element.id);
		const answer = await batchUpdate()(
			ids.map((elementId, index) => ({
				elementId,
				changes: {
					filterStack: softGlowStack({
						cube: index === 0 ? cube : { sharedCubeId: id },
					}),
				},
			}))
		);
		expect(answer).toMatchObject({ updatedCount: CLIPS, failedCount: 0 });

		for (const element of clips()) {
			expect(passCube(element)).toEqual({ sharedCubeId: id });
			expect(JSON.stringify(element.filterStack).length).toBeLessThan(1024);
		}
		const state = useTimelineStore.getState();
		// 47 copies would be about 690 MB here, past what one string can hold.
		expect(JSON.stringify(state.tracks).length).toBeLessThan(256 * 1024);
		expect(state.history).toHaveLength(1);
		expect(JSON.stringify(state.history).length).toBeLessThan(256 * 1024);

		// Every clip draws with the one cube the store holds.
		const drawn = clips().map(
			(element) =>
				mediaFilterStackLayers({ filterStack: element.filterStack })[0].settings
					.multiPass?.passes[1]
		);
		for (const pass of drawn) {
			expect(pass?.kind === "lut" && pass.cube).toBe(getSharedCube({ id }));
		}
		expect(getSharedCube({ id })?.values).toHaveLength(64 ** 3 * 3);

		const exported = await exportTimeline();
		expect(Object.keys(exported.sharedCubes ?? {})).toEqual([id]);
		expect(exported.sharedCubes?.[id].values).toHaveLength(64 ** 3 * 3);
		const exportedBytes = JSON.stringify(exported).length;
		// One cube and the clips: about one clip's old size, not 47 of them.
		expect(exportedBytes).toBeLessThan(oneClipBytes + 512 * 1024);
		expect(
			JSON.stringify({ ...exported, sharedCubes: undefined }).length
		).toBeLessThan(512 * 1024);
	}, 60_000);

	it("shares the cube of a client that still sends it with every clip", async () => {
		const id = sharedCubeId({ cube: catalogueCube() });
		const update = batchUpdate();
		// One request per clip, each with its own copy, as releases up to
		// v2026.12.13.1 sent them.
		for (const elementId of ["clip-1", "clip-2", "clip-3"]) {
			const answer = await update([
				{
					elementId,
					changes: { filterStack: softGlowStack({ cube: catalogueCube() }) },
				},
			]);
			expect(answer).toMatchObject({ updatedCount: 1, failedCount: 0 });
		}
		const [first, second, third] = clips();
		expect(passCube(first)).toEqual({ sharedCubeId: id });
		expect(passCube(second)).toEqual({ sharedCubeId: id });
		expect(passCube(third)).toEqual({ sharedCubeId: id });
		expect(
			JSON.stringify(useTimelineStore.getState().history).length
		).toBeLessThan(256 * 1024);
	}, 60_000);

	it("takes a reference written before the update that carries the cube", async () => {
		const cube = catalogueCube();
		const id = sharedCubeId({ cube });
		const answer = await batchUpdate()([
			{
				elementId: "clip-1",
				changes: { filterStack: softGlowStack({ cube: { sharedCubeId: id } }) },
			},
			{
				elementId: "clip-2",
				changes: { filterStack: softGlowStack({ cube }) },
			},
		]);
		expect(answer).toMatchObject({ updatedCount: 2, failedCount: 0 });
		expect(isSharedCubeRef(passCube(clips()[0]))).toBe(true);
	});

	it("names a cube the timeline refers to but the project does not hold", async () => {
		// A cube record that could not be read back, or was never stored: the
		// clip keeps its reference and the export cannot carry the cube.
		const lost = "cube64-0000000000000000";
		const [first, ...rest] = clips();
		const tracks: TimelineTrack[] = [
			{
				...useTimelineStore.getState().tracks[0],
				elements: [
					{
						...first,
						filterStack: softGlowStack({ cube: { sharedCubeId: lost } }),
					} as MediaElement,
					...rest,
				],
			},
		];
		useTimelineStore.setState({ _tracks: tracks, tracks });

		const exported = await exportTimeline();
		// Still an answer, so the clip can be found and its filter redone.
		expect(exported.tracks[0].elements).toHaveLength(CLIPS);
		expect(exported.missingSharedCubes).toEqual([lost]);
		expect(exported.sharedCubes).toBeUndefined();
	});

	it("says nothing about missing cubes when every cube is there", async () => {
		expect((await exportTimeline()).missingSharedCubes).toBeUndefined();
	});

	it("refuses a reference to a cube the project does not hold, naming it", async () => {
		const answer = await batchUpdate()([
			{
				elementId: "clip-1",
				changes: {
					filterStack: softGlowStack({
						cube: { sharedCubeId: "cube64-0000000000000000" },
					}),
				},
			},
		]);
		expect(answer).toMatchObject({ updatedCount: 0, failedCount: 1 });
		expect(answer.results[0].error).toContain("cube64-0000000000000000");
		expect(answer.results[0].error).toContain("does not hold");
		expect(clips()[0].filterStack).toBeUndefined();
	});
});
