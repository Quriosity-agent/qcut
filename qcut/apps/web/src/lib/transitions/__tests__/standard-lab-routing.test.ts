import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	getClipTransitionPresetConfig,
	getTransitionPresetById,
} from "@/components/editor/media-panel/views/transitions/transition-presets";
import { extractVideoTransitions } from "@/lib/export-cli/sources/video-transitions";
import { partitionJianyingTransitions } from "@/lib/export/export-engine-cli-jianying";
import { selectNativePreviewTracks } from "@/lib/preview/native-preview-tracks";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { ClipTransition, TimelineTrack } from "@/types/timeline";
import {
	desktopPreviewIdentity,
	resolveJianyingTimelinePreviewCandidate,
} from "../jianying-timeline-preview";

function clip({ presetId }: { presetId: string }): ClipTransition {
	const preset = getTransitionPresetById({ presetId });
	if (!preset) throw new Error(`Missing preset ${presetId}`);
	const config = getClipTransitionPresetConfig({ preset });
	if (!config) throw new Error("Expected a clip configuration");
	return {
		...config,
		id: "cut",
		presetId,
		engine: preset.backend,
		packageHash: preset.packageHash,
		duration: preset.defaultDuration,
		easing: config.easing ?? "easeInOut",
		fromElementId: "a",
		toElementId: "b",
	};
}

function plan({ transition }: { transition: ClipTransition }) {
	const mediaItems: MediaItem[] = ["a", "b"].map((id) => ({
		id,
		name: id,
		type: "video",
		file: new File(["fixture"], id),
	}));
	const tracks: TimelineTrack[] = [
		{
			id: "v",
			name: "Video",
			type: "media",
			transitions: [transition],
			elements: mediaItems.map(({ id }, index) => ({
				id,
				name: id,
				type: "media",
				mediaId: id,
				startTime: 2 * index,
				duration: 2,
				trimStart: 0,
				trimEnd: 0,
			})),
		},
	];
	const context = { tracks, mediaItems, fps: 30 };
	const candidate = resolveJianyingTimelinePreviewCandidate({
		...context,
		currentTime: 2,
		canvasSize: { width: 540, height: 960 },
		resolveMediaPath: ({ mediaItem }) => `/fixtures/${mediaItem.id}.mp4`,
	});
	return {
		preview: candidate?.request,
		base: selectNativePreviewTracks({ ...context, timelineTime: 2 })[0]
			.transitions,
		...partitionJianyingTransitions({
			transitions: extractVideoTransitions(context),
		}),
	};
}

describe.each([
	{ presetId: "move-left", local: "jianying-local-6726711499676455435" },
	{ presetId: "page-flip", local: "jianying-local-6747979085894390279" },
])("$presetId desktop routing", ({ presetId, local }) => {
	beforeEach(() => {
		vi.stubGlobal("electronAPI", {
			platform: "darwin",
			jianyingTransitions: {
				timelinePreview: vi.fn(),
				renderTimeline: vi.fn(),
			},
		});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("matches the pinned lab preview and applies the export pass exactly once", () => {
		const standard = clip({ presetId });
		const lab = clip({ presetId: local });
		const identity = { presetId: local, packageHash: lab.packageHash };
		const routes = plan({ transition: standard });
		expect(routes.preview).toMatchObject(identity);
		expect(routes.preview).toEqual(plan({ transition: lab }).preview);
		expect(routes.jianyingTransitions).toMatchObject([
			{ ...identity, duration: standard.duration },
		]);
		expect(routes.base).toEqual([]);
		expect(routes.qcutTransitions).toEqual([]);
		expect(standard).toEqual(clip({ presetId }));
		expect(desktopPreviewIdentity({ ...standard, engine: undefined })).toEqual(
			identity
		);
		expect(
			plan({ transition: { ...standard, duration: 0.7 } }).preview?.duration
		).toBe(0.7);
	});

	it("keeps custom, masked and animated transitions in the original renderer", () => {
		const original = clip({ presetId });
		const overrides: Partial<ClipTransition>[] = [
			{ type: "slide" },
			{ direction: "up" },
			{ easing: "easeInOut" },
			{ maskShape: "circle" },
			{ tuning: { intensity: 1.1 } },
			{ tuning: { ...original.tuning, tint: "#ffaacc" } },
			{ tuning: { ...original.tuning, frequency: 2 } },
			{
				tuningKeyframes: {
					intensity: [
						{ id: "kf", position: 0.4, value: 1.5, easing: "linear" },
					],
				},
			},
			{ packageHash: "unexpected" },
		];
		for (const edit of overrides) {
			const transition = { ...original, ...edit };
			const routes = plan({ transition });
			expect(routes.preview).toBeUndefined();
			expect(routes.base).toEqual([transition]);
			expect(routes.jianyingTransitions).toEqual([]);
			expect(routes.qcutTransitions).toMatchObject([transition]);
		}
	});

	it.each([
		"linux",
		"win32",
		undefined,
	])("keeps the portable cut on %s", (platform) => {
		vi.stubGlobal(
			"electronAPI",
			platform
				? {
						platform,
						jianyingTransitions: {
							timelinePreview: vi.fn(),
							renderTimeline: vi.fn(),
						},
					}
				: undefined
		);
		const transition = clip({ presetId });
		expect(plan({ transition })).toMatchObject({
			preview: undefined,
			base: [transition],
			jianyingTransitions: [],
			qcutTransitions: [transition],
		});
	});
});
