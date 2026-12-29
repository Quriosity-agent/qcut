import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	filterTransitionPresets,
	getClipTransitionPresetConfig,
	getTransitionPresetById,
	transitionPresets,
} from "@/components/editor/media-panel/views/transitions/transition-presets";
import { extractVideoTransitions } from "@/lib/export-cli/sources/video-transitions";
import { partitionJianyingTransitions } from "@/lib/export/export-engine-cli-jianying";
import { selectNativePreviewTracks } from "@/lib/preview/native-preview-tracks";
import type { MediaItem } from "@/stores/media/media-store-types";
import {
	reconcileTrackTransitions,
	type ClipTransition,
	type MediaElement,
	type TimelineTrack,
} from "@/types/timeline";
import {
	INDEPENDENT_TRANSITIONS,
	resolveIndependentTimelinePreset,
	syncRendererMediaPresets,
} from "../../../../../../electron/native-pipeline/transitions/independent-presets";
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

function plan({
	transition,
	incoming,
	fps = 30,
	reconcile = false,
	missingPath,
}: {
	missingPath?: string;
	transition: ClipTransition;
	incoming?: Partial<MediaElement>;
	fps?: number;
	reconcile?: boolean;
}) {
	const mediaItems: MediaItem[] = ["a", "b"].map((id) => ({
		id,
		name: id,
		type: "video",
		file: new File(["fixture"], id),
		url: `blob:${id}`,
		localPath: missingPath === id ? undefined : `/fixtures/${id}.mp4`,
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
				...(index === 1 ? incoming : {}),
			})),
		},
	];
	if (reconcile) tracks[0] = reconcileTrackTransitions({ track: tracks[0] });
	const context = { tracks, mediaItems, fps };
	const candidate = resolveJianyingTimelinePreviewCandidate({
		...context,
		currentTime: 2,
		canvasSize: { width: 540, height: 960 },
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

const optionalPairs = [
	{ presetId: "zoom-blur", local: "jianying-local-7631878526341319979" },
	{ presetId: "dissolve-zoom-in", local: "jianying-local-7602154462643375402" },
	{ presetId: "shake-zoom", local: "jianying-local-7260415521852494397" },
	{
		presetId: "memory-slide-down",
		local: "jianying-local-7309840407406318117",
	},
	{ presetId: "light-sweep", local: "jianying-local-7106765945305043463" },
	{ presetId: "blinds-sweep", local: "jianying-local-blinds" },
];
const pairs = [
	{ presetId: "dissolve", local: "jianying-local-6724845717472416269" },
	{ presetId: "page-flip", local: "jianying-local-6747979085894390279" },
	{ presetId: "move-left", local: "jianying-local-6726711499676455435" },
	{ presetId: "move-right", local: "jianying-local-6726711296063967748" },
	{ presetId: "additive-overlay", local: "jianying-local-overlay" },
	{ presetId: "radial-burst", local: "jianying-local-radial" },
	{ presetId: "mosaic-shuffle", local: "jianying-local-7571680911138262298" },
	{ presetId: "circle-expand", local: "jianying-local-6724850215364334083" },
	{ presetId: "curtain-open", local: "jianying-local-6750893890712113677" },
	{ presetId: "fold-unfold", local: "jianying-local-7545797328058338586" },
	...optionalPairs,
];
const nativeIds = pairs.map(({ local }) => local);
const portableDurations = new Map(
	transitionPresets.map(({ id, defaultDuration }) => [id, defaultDuration])
);

function mockDesktop({ platform }: { platform?: string }) {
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
}

let previousIds: string[];
beforeEach(() => {
	previousIds = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
	syncRendererMediaPresets({ nativeIds });
	mockDesktop({ platform: "darwin" });
});
afterEach(() => {
	syncRendererMediaPresets({ nativeIds: previousIds });
	vi.unstubAllGlobals();
});

function expectPortable({
	transition,
	fps = 20,
	incoming,
}: {
	transition: ClipTransition;
	fps?: number;
	incoming?: Partial<MediaElement>;
}) {
	const routes = plan({ transition, fps, incoming });
	expect(routes.preview).toBeUndefined();
	expect(routes.base).toEqual([transition]);
	expect(routes.jianyingTransitions).toEqual([]);
	expect(routes.qcutTransitions).toMatchObject([transition]);
}

function expectLabRoute({
	transition,
	local,
	reconcile = false,
}: {
	transition: ClipTransition;
	local: string;
	reconcile?: boolean;
}) {
	const lab = { ...clip({ presetId: local }), duration: transition.duration };
	const identity = { presetId: local, packageHash: lab.packageHash };
	const routes = plan({ transition, reconcile });
	expect(routes.preview).toMatchObject({ ...identity, duration: lab.duration });
	expect(routes.preview).toEqual(plan({ transition: lab }).preview);
	expect(routes.jianyingTransitions).toMatchObject([
		{ ...identity, engine: "jianying-local", duration: lab.duration },
	]);
	expect(routes.base).toEqual([]);
	expect(routes.qcutTransitions).toEqual([]);
	return routes.preview;
}

function expectPanelDuration({
	presetId,
	duration,
}: {
	presetId: string;
	duration: number;
}) {
	const card = filterTransitionPresets({ category: "all", query: "" }).find(
		({ id }) => id === presetId
	);
	expect(card?.defaultDuration).toBe(duration);
	const transition = clip({ presetId });
	expect(transition.duration).toBe(duration);
	return transition;
}

function portableCut({ presetId }: { presetId: string }) {
	const duration = portableDurations.get(presetId);
	if (!duration) throw new Error(`Missing portable preset ${presetId}`);
	return expectPanelDuration({ presetId, duration });
}

describe.each(pairs)("$presetId desktop routing", ({ presetId, local }) => {
	it("matches the lab default, preview and single export pass without mutating the cut", () => {
		const lab = clip({ presetId: local });
		const standard = expectPanelDuration({ presetId, duration: lab.duration });
		expect(standard.engine).toBe("qcut");
		expect(standard.packageHash).toBeUndefined();
		expectLabRoute({ transition: standard, local });
		expectLabRoute({ transition: standard, local, reconcile: true });
		expect(standard).toEqual(clip({ presetId }));
	});

	it("routes legacy cuts without an engine and checks omitted easing against the timeline default", () => {
		const legacy = { ...clip({ presetId }), engine: undefined };
		expectLabRoute({ transition: legacy, local });
		const { easing, ...config } = legacy;
		const resolved = resolveIndependentTimelinePreset({
			...config,
			platform: "darwin",
		});
		expect(resolved?.nativeId).toBe(easing === "easeInOut" ? local : undefined);
	});

	it("preserves edited duration and the odd incoming frame in both render plans", () => {
		const transition = { ...clip({ presetId }), duration: 0.7 };
		const preview = expectLabRoute({ transition, local });
		expect(preview).toMatchObject({
			inputA: { sourceDuration: 0.333333 },
			inputB: { sourceDuration: 0.366667 },
		});
	});

	it("keeps a one-frame window in the base renderer", () => {
		expectPortable({
			transition: { ...clip({ presetId }), duration: 0.1 },
			fps: 10,
		});
	});

	it("keeps unsupported source timing in both portable renderers", () => {
		const transition = clip({ presetId });
		const timings: Partial<MediaElement>[] = [
			{ freezeFrameDuration: 0.5 },
			{
				speedKeyframes: [
					{ id: "a", frame: 0, value: 1, easing: "linear" },
					{ id: "b", frame: 15, value: 2, easing: "linear" },
				],
			},
		];
		for (const incoming of timings) expectPortable({ transition, incoming });
	});

	it("keeps the 24 fps minimum inside the IPC range after rounding to frames", () => {
		const transition = { ...clip({ presetId }), duration: 0.1 };
		const routes = plan({ transition, fps: 24 });
		expect(routes.preview?.duration).toBe(0.1);
		expect(routes.jianyingTransitions[0]?.duration).toBe(0.1);
	});

	it("does not request a half-frame source when slowing down a short cut", () => {
		expectPortable({
			transition: { ...clip({ presetId }), duration: 0.1 },
			fps: 20,
			incoming: { playbackRate: 0.5 },
		});
	});

	it("accepts two frames and a constant playback rate", () => {
		const transition = { ...clip({ presetId }), duration: 0.1 };
		const routes = plan({ transition, fps: 20, incoming: { playbackRate: 2 } });
		expect(routes.preview?.inputB.playbackRate).toBe(2);
		expect(routes.base).toEqual([]);
		expect(routes.jianyingTransitions).toHaveLength(1);
		expect(routes.qcutTransitions).toEqual([]);
	});

	it("keeps individual config edits and animations in the original renderer", () => {
		const original = clip({ presetId });
		const overrides: Partial<ClipTransition>[] = [
			{ type: "slide" },
			{ direction: original.direction === "up" ? "down" : "up" },
			{ direction: original.direction === "left" ? "right" : "left" },
			{ easing: original.easing === "easeInOut" ? "linear" : "easeInOut" },
			{ maskShape: original.maskShape === "circle" ? "clock" : "circle" },
			{ tuning: { ...original.tuning, intensity: 1.1 } },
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
		if (original.direction) overrides.push({ direction: undefined });
		if (original.maskShape) overrides.push({ maskShape: undefined });
		if (original.tuning) overrides.push({ tuning: undefined });
		for (const edit of overrides) {
			const transition = { ...original, ...edit };
			expect(transition).not.toEqual(original);
			expect(desktopPreviewIdentity(transition)).toBeNull();
			expectPortable({ transition });
		}
	});

	it.each([
		"linux",
		"win32",
		undefined,
	])("keeps the portable cut on %s", (platform) => {
		mockDesktop({ platform });
		const transition = portableCut({ presetId });
		expectPortable({ transition });
		expectPortable({ transition: { ...transition, engine: undefined } });
	});
});

it.each([
	"a",
	"b",
])("keeps the standard cut in the base preview when %s is a pathless blob", (missingPath) => {
	const transition = clip({ presetId: "move-left" });
	const routes = plan({ transition, missingPath });
	expect(routes.preview).toBeUndefined();
	expect(routes.base).toEqual([transition]);
});

it("uses the desktop file path when a blob has no saved local path", () => {
	vi.stubGlobal("electronAPI", {
		...window.electronAPI,
		getPathForFile: (file: File) => `/native/${file.name}.mp4`,
	});
	const routes = plan({
		transition: clip({ presetId: "move-left" }),
		missingPath: "a",
	});
	expect(routes.preview?.inputA.inputPath).toBe("/native/a.mp4");
	expect(routes.base).toEqual([]);
});

it.each(
	optionalPairs
)("keeps $presetId portable when its local resource is missing", ({
	presetId,
	local,
}) => {
	const saved = clip({ presetId });
	syncRendererMediaPresets({
		nativeIds: nativeIds.filter((id) => id !== local),
	});
	const transition = portableCut({ presetId });
	expect(desktopPreviewIdentity(transition)).toBeNull();
	expectPortable({ transition });
	expectPortable({ transition: { ...saved, engine: undefined } });
	syncRendererMediaPresets({ nativeIds });
	expectLabRoute({ transition: saved, local });
});
