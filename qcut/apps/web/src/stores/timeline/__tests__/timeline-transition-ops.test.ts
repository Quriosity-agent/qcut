import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	resolveClipTransition,
	type MediaElement,
	type TimelineTrack,
} from "@/types/timeline";
import { INDEPENDENT_TRANSITIONS } from "../../../../../../electron/native-pipeline/transitions/independent-presets";
import { storageService } from "@/lib/storage/storage-service";
import { useProjectStore } from "@/stores/project-store";
import { clearAutoSaveTimer } from "../timeline-store-autosave";
import { useTimelineStore } from "../timeline-store";

const VIDEO_MEDIA_IDS = new Set(["a-media", "b-media", "c-media"]);

function mediaElement({
	id,
	startTime,
	duration,
}: {
	id: string;
	startTime: number;
	duration: number;
}): MediaElement {
	return {
		id,
		name: id,
		type: "media",
		mediaId: `${id}-media`,
		startTime,
		duration,
		trimStart: 0,
		trimEnd: 0,
	};
}

function track(): TimelineTrack {
	return {
		id: "track-1",
		name: "Main Track",
		type: "media",
		isMain: true,
		elements: [
			mediaElement({ id: "a", startTime: 0, duration: 2 }),
			mediaElement({ id: "b", startTime: 2, duration: 2 }),
		],
	};
}

describe("timeline transition operations", () => {
	beforeEach(() => {
		const initialTrack = track();
		useTimelineStore.setState({
			_tracks: [initialTrack],
			tracks: [initialTrack],
			history: [],
			redoStack: [],
			selectedElements: [],
			selectedTransition: null,
		});
	});

	afterEach(() => {
		clearAutoSaveTimer();
		vi.restoreAllMocks();
		useProjectStore.setState({ loadedProjectId: null });
	});

	function recordedCut() {
		const preset = INDEPENDENT_TRANSITIONS.find(
			({ id }) => id === "camera-screen-spin"
		);
		if (!preset) throw new Error("Missing scatter preset");
		return {
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			engine: "jianying-local" as const,
			presetId: preset.nativeId,
			packageHash: preset.packageHash,
			type: "glass-refraction" as const,
			duration: 1,
			cameraLayout: {
				layoutDraws: Array.from({ length: 96 }, () => 0.25),
				tweenClock: "2:4",
			},
		};
	}

	it("explains incompatible camera layouts before writing history", () => {
		const spec = { ...recordedCut(), engine: "qcut" as const };
		expect(() => useTimelineStore.getState().addTransition(spec)).toThrow(
			/camera layout.*jianying-local/i
		);
		expect(useTimelineStore.getState().history).toHaveLength(0);
	});

	it("validates flash draws at project FPS before saving a cut or trim", () => {
		const preset = INDEPENDENT_TRANSITIONS.find(
			({ id }) => id === "camera-flash-fall"
		);
		if (!preset) throw new Error("Missing flash preset");
		const spec = {
			...recordedCut(),
			presetId: preset.nativeId,
			packageHash: preset.packageHash,
			cameraLayout: {
				tweenClock: "2:2,3:350",
				layoutDraws: Array.from({ length: 46 }, () => 0.25),
			},
		};
		expect(() => useTimelineStore.getState().addTransition(spec)).toThrow(
			/expected 47/
		);
		expect(useTimelineStore.getState().history).toHaveLength(0);
		spec.cameraLayout.layoutDraws.push(0.25);
		const transitionId = useTimelineStore.getState().addTransition(spec);
		if (!transitionId) throw new Error("Cut not created");
		const before = useTimelineStore.getState();
		before.updateTransition({
			trackId: spec.trackId,
			transitionId,
			videoMediaIds: VIDEO_MEDIA_IDS,
			updates: { duration: 0.5 },
		});
		expect(useTimelineStore.getState().tracks).toBe(before.tracks);
		expect(useTimelineStore.getState().history).toBe(before.history);
	});

	it("detaches scatter draws, preserves them on trims and forgets them on replacement", () => {
		const spec = recordedCut();
		const transitionId = useTimelineStore.getState().addTransition(spec);
		if (!transitionId) throw new Error("Cut not created");
		const cut = () => useTimelineStore.getState().tracks[0].transitions?.[0];
		spec.cameraLayout.layoutDraws[0] = 0.75;
		expect(cut()?.cameraLayout?.layoutDraws?.[0]).toBe(0.25);
		const key = {
			trackId: spec.trackId,
			transitionId,
			videoMediaIds: VIDEO_MEDIA_IDS,
		};
		useTimelineStore
			.getState()
			.updateTransition({ ...key, updates: { duration: 0.6 } });
		expect(cut()?.duration).toBe(0.6);
		expect(cut()?.cameraLayout?.tweenClock).toBe("2:4");
		useTimelineStore.getState().updateTransition({
			...key,
			updates: { presetId: "dissolve", engine: "qcut", type: "dissolve" },
		});
		expect(cut()?.presetId).toBe("dissolve");
		expect(cut()?.cameraLayout).toBeUndefined();
		useTimelineStore.getState().undo();
		expect(cut()?.cameraLayout?.layoutDraws?.[0]).toBe(0.25);
	});

	it("rejects partial camera draws before saving history", () => {
		const spec = recordedCut();
		spec.cameraLayout.layoutDraws.pop();
		expect(() => useTimelineStore.getState().addTransition(spec)).toThrow(
			/number of camera layout draws/
		);
		expect(useTimelineStore.getState().history).toHaveLength(0);
		expect(useTimelineStore.getState().tracks[0].transitions).toBeUndefined();
	});

	it("adds and selects a transition at a valid seam", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});

		expect(transitionId).toBeTruthy();
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({
				id: transitionId,
				fromElementId: "a",
				toElementId: "b",
				duration: 0.5,
			}),
		]);
		expect(useTimelineStore.getState().selectedTransition).toEqual({
			trackId: "track-1",
			transitionId,
		});
	});

	it("keeps a GL shader transition in the track and returns its id", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "gl-overexposure",
			type: "shader",
			easing: "linear",
			duration: 0.8,
		});

		expect(transitionId).toBeTruthy();
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({ id: transitionId, type: "shader" }),
		]);
		expect(useTimelineStore.getState().selectedTransition).toEqual({
			trackId: "track-1",
			transitionId,
		});
	});

	it("refuses a type reconcile would drop, without touching history", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "future",
			type: "not-a-transition" as never,
			duration: 0.5,
		});

		expect(transitionId).toBeNull();
		expect(useTimelineStore.getState().tracks[0].transitions ?? []).toEqual([]);
		expect(useTimelineStore.getState().history).toEqual([]);
		expect(useTimelineStore.getState().selectedTransition).toBeNull();
	});

	it("moves the transition out of a split clip onto the piece that still meets the next clip", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});
		const rightId = useTimelineStore
			.getState()
			.splitElement("track-1", "a", 1, false);
		expect(rightId).toBeTruthy();
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({
				id: transitionId,
				fromElementId: rightId,
				toElementId: "b",
			}),
		]);
	});

	it("persists the local engine and public package identity", () => {
		const packageHash = "a".repeat(32);
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "jianying-local-3d-space",
			engine: "jianying-local",
			packageHash,
			type: "glass-refraction",
			duration: 1.5,
		});

		expect(transitionId).toBeTruthy();
		expect(
			useTimelineStore.getState().tracks[0].transitions?.[0]
		).toMatchObject({
			engine: "jianying-local",
			packageHash,
			presetId: "jianying-local-3d-space",
		});
	});

	it("rejects local transitions without a package identity", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "jianying-local-3d-space",
			engine: "jianying-local",
			type: "glass-refraction",
			duration: 1.5,
		});

		expect(transitionId).toBeNull();
		expect(useTimelineStore.getState().tracks[0].transitions).toBeUndefined();
	});

	it("replaces the preset without duplicating the seam", () => {
		const store = useTimelineStore.getState();
		const firstId = store.addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});
		const secondId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "wipe-left",
			type: "wipe",
			direction: "left",
			duration: 0.8,
		});

		expect(secondId).toBe(firstId);
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({
				id: firstId,
				presetId: "wipe-left",
				type: "wipe",
				direction: "left",
			}),
		]);
	});

	it("updates second-release direction and easing without replacing the seam", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "whip-pan-left",
			type: "whip-pan",
			direction: "left",
			easing: "easeInOut",
			duration: 0.4,
		});

		useTimelineStore.getState().updateTransition({
			trackId: "track-1",
			transitionId: transitionId!,
			videoMediaIds: VIDEO_MEDIA_IDS,
			updates: { direction: "right", easing: "linear", duration: 0.7 },
		});

		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({
				id: transitionId,
				presetId: "whip-pan-left",
				type: "whip-pan",
				direction: "right",
				easing: "linear",
				duration: 0.7,
			}),
		]);
	});

	it("removes a transition when a clip no longer touches the cut", () => {
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});

		useTimelineStore.getState().updateElementStartTime("track-1", "b", 2.5);

		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([]);
		expect(useTimelineStore.getState().selectedTransition).toBeNull();
	});

	it("clamps duration to the available clips", () => {
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 20,
		});

		expect(
			useTimelineStore.getState().tracks[0].transitions?.[0].duration
		).toBe(4);
	});

	it("clamps duration to the global five second maximum", () => {
		const longTrack: TimelineTrack = {
			...track(),
			elements: [
				mediaElement({ id: "a", startTime: 0, duration: 10 }),
				mediaElement({ id: "b", startTime: 10, duration: 10 }),
			],
		};
		useTimelineStore.setState({ _tracks: [longTrack], tracks: [longTrack] });

		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 20,
		});

		expect(
			useTimelineStore.getState().tracks[0].transitions?.[0].duration
		).toBe(5);
	});

	it("clamps duration to the 0.1 second minimum", () => {
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.01,
		});

		expect(
			useTimelineStore.getState().tracks[0].transitions?.[0].duration
		).toBe(0.1);
	});

	it("rejects transitions when either source asset is not a video", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: new Set(["a-media"]),
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});

		expect(transitionId).toBeNull();
		expect(useTimelineStore.getState().tracks[0].transitions ?? []).toEqual([]);
	});

	it("prevents neighboring transition windows from overlapping a short clip", () => {
		const shortTrack: TimelineTrack = {
			...track(),
			elements: [
				mediaElement({ id: "a", startTime: 0, duration: 3 }),
				mediaElement({ id: "b", startTime: 3, duration: 1 }),
				mediaElement({ id: "c", startTime: 4, duration: 3 }),
			],
		};
		useTimelineStore.setState({
			_tracks: [shortTrack],
			tracks: [shortTrack],
			history: [],
			redoStack: [],
		});
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 1.5,
		});
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "b",
			toElementId: "c",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "wipe-left",
			type: "wipe",
			direction: "left",
			duration: 1.5,
		});

		const updatedTrack = useTimelineStore.getState().tracks[0];
		const transitions = updatedTrack.transitions ?? [];
		expect(transitions.map((item) => item.duration)).toEqual([1.5, 0.5]);
		const left = resolveClipTransition({
			track: updatedTrack,
			transition: transitions[0],
		});
		const right = resolveClipTransition({
			track: updatedTrack,
			transition: transitions[1],
		});
		expect(left?.windowEnd).toBe(right?.windowStart);
	});

	it("restores transition edits through undo and redo", () => {
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});
		expect(useTimelineStore.getState().tracks[0].transitions).toHaveLength(1);

		useTimelineStore.getState().undo();
		expect(useTimelineStore.getState().tracks[0].transitions ?? []).toEqual([]);

		useTimelineStore.getState().redo();
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual([
			expect.objectContaining({
				fromElementId: "a",
				toElementId: "b",
				duration: 0.5,
			}),
		]);
	});

	it.each([
		{
			name: "delete",
			edit: () =>
				useTimelineStore.getState().removeElementFromTrack("track-1", "b"),
		},
		{
			name: "move to another track",
			edit: () =>
				useTimelineStore
					.getState()
					.moveElementToTrack("track-1", "track-2", "b"),
		},
	])("removes a stale transition after $name", ({ edit }) => {
		const secondTrack: TimelineTrack = {
			id: "track-2",
			name: "Second Track",
			type: "media",
			elements: [],
		};
		useTimelineStore.setState((state) => ({
			_tracks: [...state._tracks, secondTrack],
			tracks: [...state.tracks, secondTrack],
		}));
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});

		edit();

		expect(
			useTimelineStore
				.getState()
				.tracks.flatMap((candidate) => candidate.transitions ?? [])
		).toEqual([]);
		expect(useTimelineStore.getState().selectedTransition).toBeNull();
	});

	it("preserves transitions through explicit save and reload", async () => {
		useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "slide-left",
			type: "slide",
			direction: "left",
			duration: 0.75,
		});
		const persistedTracks = structuredClone(useTimelineStore.getState().tracks);
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		// The project is open: only then is its timeline saved.
		useProjectStore.setState({ loadedProjectId: "project-1" });
		await useTimelineStore
			.getState()
			.saveProjectTimeline({ projectId: "project-1" });
		expect(save).toHaveBeenCalledWith(
			expect.objectContaining({
				projectId: "project-1",
				tracks: expect.arrayContaining([
					expect.objectContaining({
						transitions: [
							expect.objectContaining({
								presetId: "slide-left",
								direction: "left",
							}),
						],
					}),
				]),
			})
		);

		vi.spyOn(storageService, "loadProjectTimeline").mockResolvedValue(
			persistedTracks
		);
		vi.spyOn(storageService, "loadProject").mockResolvedValue(null);
		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: "project-1" });
		expect(useTimelineStore.getState().tracks[0].transitions).toEqual(
			persistedTracks[0].transitions
		);
	});

	it("keeps hard cut by default and synchronizes optional audio crossfade", () => {
		const transitionId = useTimelineStore.getState().addTransition({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			videoMediaIds: VIDEO_MEDIA_IDS,
			presetId: "dissolve",
			type: "dissolve",
			duration: 0.5,
		});
		expect(useTimelineStore.getState().tracks[0].audioCrossfades ?? []).toEqual(
			[]
		);

		useTimelineStore.getState().setTransitionAudioCrossfade({
			trackId: "track-1",
			fromElementId: "a",
			toElementId: "b",
			duration: 0.5,
			enabled: true,
		});
		expect(useTimelineStore.getState().tracks[0].audioCrossfades).toEqual([
			expect.objectContaining({
				fromElementId: "a",
				toElementId: "b",
				duration: 0.5,
				curve: "equal-power",
			}),
		]);

		useTimelineStore.getState().updateTransition({
			trackId: "track-1",
			transitionId: transitionId!,
			videoMediaIds: VIDEO_MEDIA_IDS,
			updates: { duration: 0.75 },
		});
		expect(
			useTimelineStore.getState().tracks[0].audioCrossfades?.[0].duration
		).toBe(0.75);

		useTimelineStore.getState().removeTransition({
			trackId: "track-1",
			transitionId: transitionId!,
		});
		expect(useTimelineStore.getState().tracks[0].audioCrossfades).toEqual([]);
	});
});
