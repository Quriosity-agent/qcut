import { afterEach, describe, expect, it, vi } from "vitest";
import { INDEPENDENT_TRANSITIONS } from "../../../../../../electron/native-pipeline/transitions/independent-presets";
import type { JianyingTimelineRenderRequest } from "@/types/electron";
import { extractVideoTransitions } from "@/lib/export-cli/sources/video-transitions";
import {
	applyJianyingTimelineTransitions,
	partitionJianyingTransitions,
} from "@/lib/export/export-engine-cli-jianying";
import type { MediaItem } from "@/stores/media/media-store-types";
import type {
	ClipTransition,
	MediaElement,
	TimelineTrack,
} from "@/types/timeline";
import {
	resolveJianyingTimelinePreviewCandidate,
	resolveJianyingTimelinePreviewDimensions,
} from "../jianying-timeline-preview";

const PACKAGE_HASH = "a".repeat(32);

function mediaElement({
	id,
	startTime,
	reverse = false,
	speedKeyframes,
}: {
	id: string;
	startTime: number;
	reverse?: boolean;
	speedKeyframes?: MediaElement["speedKeyframes"];
}): MediaElement {
	return {
		id,
		name: id,
		type: "media",
		mediaId: `${id}-media`,
		startTime,
		duration: 2,
		trimStart: 0,
		trimEnd: 0,
		reverse,
		speedKeyframes,
	};
}

function mediaItem({ id }: { id: string }): MediaItem {
	return {
		id: `${id}-media`,
		name: `${id}.mp4`,
		type: "video",
		file: new File([new Uint8Array(128)], `${id}.mp4`, {
			lastModified: 1_700_000_000_000,
		}),
	};
}

function timeline({
	reverseFrom = false,
	packageHash = PACKAGE_HASH,
	speedKeyframes,
}: {
	reverseFrom?: boolean;
	packageHash?: string;
	speedKeyframes?: MediaElement["speedKeyframes"];
} = {}): { tracks: TimelineTrack[]; mediaItems: MediaItem[] } {
	const transition: ClipTransition = {
		id: "transition-ab",
		fromElementId: "a",
		toElementId: "b",
		presetId: "jianying-local-3d-space",
		engine: "jianying-local",
		packageHash,
		type: "dissolve",
		duration: 1,
		easing: "linear",
	};
	return {
		tracks: [
			{
				id: "track-1",
				name: "Media",
				type: "media",
				elements: [
					mediaElement({
						id: "a",
						startTime: 0,
						reverse: reverseFrom,
						speedKeyframes,
					}),
					mediaElement({ id: "b", startTime: 2 }),
				],
				transitions: [transition],
			},
		],
		mediaItems: [mediaItem({ id: "a" }), mediaItem({ id: "b" })],
	};
}

function candidateFor({
	reverseFrom = false,
	packageHash = PACKAGE_HASH,
	speedKeyframes,
}: {
	reverseFrom?: boolean;
	packageHash?: string;
	speedKeyframes?: MediaElement["speedKeyframes"];
} = {}) {
	const fixture = timeline({ reverseFrom, packageHash, speedKeyframes });
	return resolveJianyingTimelinePreviewCandidate({
		...fixture,
		currentTime: 0,
		fps: 30,
		canvasSize: { width: 3840, height: 2160 },
		resolveMediaPath: ({ mediaItem: item }) => `/private/media/${item.name}`,
	});
}

describe("Jianying timeline transition preview", () => {
	it("builds a local two-sided proxy request before the transition starts", () => {
		const candidate = candidateFor();

		expect(candidate).not.toBeNull();
		expect(candidate).toMatchObject({
			transitionId: "transition-ab",
			windowStart: 1.5,
			windowEnd: 2.5,
			request: {
				presetId: "jianying-local-3d-space",
				packageHash: PACKAGE_HASH,
				duration: 1,
				fps: 30,
				width: 960,
				height: 540,
				inputA: {
					kind: "video",
					sourceStart: 1.5,
					sourceDuration: 0.5,
					playbackRate: 1,
					reverse: false,
				},
				inputB: {
					kind: "video",
					sourceStart: 0,
					sourceDuration: 0.5,
					playbackRate: 1,
					reverse: false,
				},
			},
		});
		expect(candidate?.cacheKey).not.toContain("/private/media");
	});

	it("keeps the 15-frame curl aligned to a 7/8 split on the project grid", () => {
		const fixture = timeline();
		const clip = fixture.tracks[0].transitions?.[0];
		if (!clip) throw new Error("Missing fixture");
		clip.presetId = "jianying-local-6747979085894390279";
		clip.packageHash = "8bed2cd10ef9673107511b411b8179a1";
		clip.duration = 0.5;
		const candidate = resolveJianyingTimelinePreviewCandidate({
			...fixture,
			currentTime: 2,
			fps: 30,
			canvasSize: { width: 640, height: 360 },
			resolveMediaPath: ({ mediaItem }) => mediaItem.name,
		});
		expect(candidate?.windowStart).toBeCloseTo(53 / 30);
		expect(candidate?.windowEnd).toBeCloseTo(68 / 30);
		expect(candidate?.request.inputA.sourceStart).toBeCloseTo(53 / 30, 5);
		expect(candidate?.request.inputA.sourceDuration).toBeCloseTo(7 / 30, 5);
		expect(candidate?.request.inputB.sourceDuration).toBeCloseTo(8 / 30, 5);
	});

	it("preserves reverse playback for the outgoing source", () => {
		const candidate = candidateFor({ reverseFrom: true });

		expect(candidate?.request.inputA).toMatchObject({
			sourceStart: 0,
			sourceDuration: 0.5,
			playbackRate: 1,
			reverse: true,
		});
	});

	it("rejects invalid package identities and nonlinear speed windows", () => {
		expect(candidateFor({ packageHash: "/local/package/path" })).toBeNull();
		expect(
			candidateFor({
				speedKeyframes: [{ id: "speed", frame: 0, value: 1, easing: "linear" }],
			})
		).toBeNull();
	});

	it("bounds preview dimensions without changing aspect ratio", () => {
		expect(
			resolveJianyingTimelinePreviewDimensions({ width: 1080, height: 1920 })
		).toEqual({ width: 540, height: 960 });
		expect(
			resolveJianyingTimelinePreviewDimensions({ width: 639, height: 359 })
		).toEqual({ width: 640, height: 360 });
	});
});

describe("timeline layout across preview and export", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it.each([
		{ presetId: "camera-tile-rise" },
		{ presetId: "camera-space-collage" },
		{ presetId: "camera-screen-spin" },
		{ presetId: "page-turn" },
		{
			presetId: "camera-screen-spin",
			layout: {
				layoutDraws: Array.from({ length: 96 }, (_, i) => i / 96),
				tweenClock: "1:1",
			},
		},
		{ presetId: "camera-tunnel", layout: { tweenClock: "1:2" } },
		{ presetId: "camera-tile-rise", layout: { layoutSeed: 0 } },
	])("restores $presetId across preview and export (case $index)", async ({
		presetId,
		layout,
	}) => {
		const preset = INDEPENDENT_TRANSITIONS.find(({ id }) => id === presetId);
		if (!preset) throw new Error("Missing independent preset");
		const renderTimeline = vi.fn(
			async ({ outputPath, transitions }: JianyingTimelineRenderRequest) => ({
				outputPath,
				transitionCount: transitions.length,
			})
		);
		vi.stubGlobal("electronAPI", {
			platform: "darwin",
			jianyingTransitions: { renderTimeline },
		});

		const { tracks, mediaItems } = timeline({
			packageHash: preset.packageHash,
		});
		const clip = tracks[0].transitions?.[0];
		if (!clip) throw new Error("Missing fixture");
		clip.presetId = preset.nativeId;
		if (layout) clip.cameraLayout = layout;

		function preview({ tracks }: { tracks: TimelineTrack[] }) {
			const candidate = resolveJianyingTimelinePreviewCandidate({
				tracks,
				mediaItems,
				currentTime: 2,
				fps: 24,
				canvasSize: { width: 1920, height: 1080 },
				resolveMediaPath: ({ mediaItem }) => mediaItem.name,
			});
			if (!candidate) throw new Error("Missing preview");
			return candidate;
		}

		const saved = JSON.stringify(tracks);
		const original = preview({ tracks });
		const before = original.request;
		const restored: TimelineTrack[] = JSON.parse(saved);
		const reopened = preview({ tracks: restored }).request;
		const { jianyingTransitions } = partitionJianyingTransitions({
			transitions: extractVideoTransitions({
				tracks: restored,
				mediaItems,
				fps: 30,
			}),
		});
		await applyJianyingTimelineTransitions({
			inputPath: "/tmp/project.mp4",
			transitions: jianyingTransitions,
			tracks: restored,
			fps: 30,
			width: 3840,
			height: 2160,
		});
		const exported = renderTimeline.mock.calls[0][0].transitions[0];
		expect(exported.presetId).toBe(preset.nativeId);
		clip.id = "transition-copy";
		const copy = preview({ tracks }).request;
		if (layout) {
			for (const request of [before, reopened, exported, copy]) {
				expect(request).toMatchObject(layout);
				if (!("layoutSeed" in layout))
					expect(request).not.toHaveProperty("layoutSeed");
			}
			const cut = restored[0].transitions?.[0];
			if (!cut) throw new Error("Missing restored cut");
			cut.cameraLayout = undefined;
			expect(preview({ tracks: restored }).cacheKey).not.toBe(
				original.cacheKey
			);
			return;
		}

		if (presetId === "page-turn") {
			for (const request of [before, reopened, exported, copy]) {
				expect(request).not.toHaveProperty("layoutSeed");
			}
			return;
		}
		// Pin the saved cut's layout even if all render paths change together.
		expect(before.layoutSeed).toBe(2981213218);
		expect(reopened.layoutSeed).toBe(before.layoutSeed);
		expect(exported.layoutSeed).toBe(before.layoutSeed);
		expect(copy.layoutSeed).toBe(2726738716);
	});
});
