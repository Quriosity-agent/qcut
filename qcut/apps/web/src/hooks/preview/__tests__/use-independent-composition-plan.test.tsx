import { act, cleanup, renderHook } from "@testing-library/react";
import { useStabilizationStore } from "@/stores/stabilization-store";
import { DEFAULT_MEDIA_ENHANCEMENTS } from "@/lib/video/video-properties";
import {
	identityFrameMotion,
	STABILIZATION_ANALYSIS_VERSION,
} from "@/lib/stabilization/stabilization-protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MediaItem } from "@/stores/media/media-store-types";
import type {
	EffectElement,
	MediaElement,
	TextElement,
	TimelineElement,
	TimelineTrack,
} from "@/types/timeline";
import { useCanvasCompositionPlan } from "../use-canvas-composition-plan";

vi.mock("@/lib/export/export-engine-renderer", () => ({
	renderFrame: vi.fn(),
}));

const timing = { startTime: 0, duration: 2, trimStart: 0, trimEnd: 0 };
const media: MediaElement = {
	...timing,
	id: "clip",
	name: "Clip",
	type: "media",
	mediaId: "source",
};
const effect: EffectElement = {
	...timing,
	id: "region",
	name: "Region",
	type: "effect",
	effect: {
		id: "fx",
		name: "Trails",
		presetId: "jy-effect-1",
		packageHash: "a".repeat(32),
		engine: "qcut-independent",
		effectType: "motion",
		enabled: true,
		parameters: {},
		duration: 2,
	},
};
const title: TextElement = {
	...timing,
	id: "title",
	name: "Title",
	type: "text",
	content: "Preview",
	fontSize: 48,
	fontFamily: "Arial",
	color: "#ffffff",
	backgroundColor: "transparent",
	textAlign: "center",
	fontWeight: "normal",
	fontStyle: "normal",
	textDecoration: "none",
	x: 0,
	y: 0,
	rotation: 0,
	opacity: 1,
};
const overlays: TimelineElement[] = [
	title,
	{
		...timing,
		id: "caption",
		name: "Caption",
		type: "captions",
		language: "en",
		text: "Sample",
		source: "manual",
	},
	{
		...timing,
		id: "card",
		name: "Card",
		type: "markdown",
		markdownContent: "hello",
		theme: "light",
		fontSize: 16,
		fontFamily: "Arial",
		padding: 16,
		backgroundColor: "#ffffff",
		textColor: "#111111",
		scrollMode: "static",
		scrollSpeed: 0,
		x: 0,
		y: 0,
		width: 640,
		height: 420,
		rotation: 0,
		opacity: 1,
	},
	{
		...timing,
		id: "label",
		name: "Label",
		type: "sticker",
		mediaId: "art",
		stickerId: "stamp",
	},
	{ ...timing, id: "grade", name: "Grade", type: "adjustment", opacity: 0.6 },
];

function scene({ elements }: { elements: TimelineElement[] }) {
	const tracks: TimelineTrack[] = elements.map((element) => ({
		type: element.type,
		id: element.id,
		name: element.name,
		elements: [element],
	}));
	const mediaItems: MediaItem[] = [
		{
			id: "source",
			name: "Shot",
			type: "video",
			file: new File(["a"], "a.mp4"),
			url: "blob:a",
		},
		{
			id: "art",
			name: "Stamp",
			type: "image",
			file: new File(["b"], "b.png"),
			url: "blob:b",
		},
	];
	return { tracks, mediaItems, width: 1920, height: 1080, fps: 24 };
}

afterEach(cleanup);
describe("independent composition preview eligibility", () => {
	it("uses export sampling for tracked legs once motion analysis is ready", () => {
		const enhancements = { ...DEFAULT_MEDIA_ENHANCEMENTS, stabilization: 50 };
		const element: MediaElement = {
			...media,
			enhancements,
			portraitAdjustments: {
				engine: "independent",
				enabled: true,
				values: {},
				trackedLegs: {
					slim: 80,
					lengthen: 50,
					frames: [
						{
							time: 0,
							left: {
								hip: { x: 0.4, y: 0.4, radius: 0.1 },
								knee: { x: 0.4, y: 0.6, radius: 0.07 },
								ankle: { x: 0.4, y: 0.8, radius: 0.05 },
								confidence: 1,
							},
						},
					],
				},
			},
		};
		const { result, rerender } = renderHook(useCanvasCompositionPlan, {
			initialProps: scene({ elements: [element] }),
		});
		expect(result.current).toBeNull();
		const previous = useStabilizationStore.getState().entries;
		try {
			act(() =>
				useStabilizationStore.setState({
					entries: {
						source: {
							status: "ready",
							progress: 1,
							error: null,
							analysis: {
								version: STABILIZATION_ANALYSIS_VERSION,
								contentSha256: "a".repeat(64),
								sourceWidth: 1920,
								sourceHeight: 1080,
								analysisWidth: 640,
								analysisHeight: 360,
								frames: [identityFrameMotion({ ptsUs: 0 })],
							},
						},
					},
				})
			);
			expect(result.current?.tracks[0].elements[0]).toEqual(element);
			rerender(
				scene({
					elements: [
						{ ...element, enhancements: { ...enhancements, denoise: 20 } },
					],
				})
			);
			expect(result.current).toBeNull();
			rerender(scene({ elements: [{ ...media, enhancements }] }));
			expect(result.current).toBeNull();
		} finally {
			act(() => useStabilizationStore.setState({ entries: previous }));
		}
	});
	it("retains canvas layers in order with a single indexed timeline sticker", () => {
		const elements = [effect, ...overlays, media];
		const props = scene({ elements });
		const { result } = renderHook(() => useCanvasCompositionPlan(props));
		expect(result.current?.tracks.flatMap((t) => t.elements)).toEqual(elements);
		expect(result.current?.renderIndex.timelineStickerIds).toEqual(
			new Set(["stamp"])
		);
	});

	it("refreshes paused previews on same-size sticker edits and keeps ordinary projects on the existing path", () => {
		const props = scene({ elements: [effect, media] });
		const initialProps = { ...props, overlayStickers: new Map([["label", 1]]) };
		const { result, rerender } = renderHook(useCanvasCompositionPlan, {
			initialProps,
		});
		const first = result.current;
		expect(first).not.toBeNull();
		rerender({ ...initialProps });
		expect(result.current).toBe(first);
		rerender({ ...props, overlayStickers: new Map([["label", 2]]) });
		expect(result.current).not.toBe(first);
		expect(result.current).not.toBeNull();
		const edited = { ...media, opacity: 0.5 };
		const ordinary = scene({ elements: [edited] });
		rerender({ ...ordinary, overlayStickers: initialProps.overlayStickers });
		expect(result.current).toBeNull();
		rerender({ ...ordinary, overlayStickers: new Map() });
		expect(result.current).not.toBeNull();
	});

	it("keeps native text, neural interpolation and ordinary markdown on their own renderers", () => {
		const native: TextElement = {
			...title,
			jianyingTextStyle: {
				schemaVersion: 1,
				source: "jianying-cache",
				packageKind: "TextStyle",
				resourceId: "one",
				packageHash: "a".repeat(32),
				editMode: "runtime-with-preload-fallback",
				slotMapping: "line-to-widget",
				timeMapping: "stretch",
				templateDuration: 2,
			},
		};
		const { result, rerender } = renderHook(useCanvasCompositionPlan, {
			initialProps: scene({ elements: [effect, native, media] }),
		});
		expect(result.current).toBeNull();
		rerender(
			scene({
				elements: [effect, title, { ...media, frameInterpolation: "neural" }],
			})
		);
		expect(result.current).toBeNull();
		rerender(scene({ elements: [overlays[2], { ...media, opacity: 0.5 }] }));
		expect(result.current).toBeNull();
	});

	it("limits editable titles to the paused canvas and releases it after the title is removed", () => {
		const video = { ...media, opacity: 0.5 };
		const { result, rerender } = renderHook(useCanvasCompositionPlan, {
			initialProps: scene({ elements: [title, video] }),
		});
		expect(result.current?.pausedOnly).toBe(true);
		expect(result.current?.tracks.flatMap((t) => t.elements)).toEqual([
			title,
			video,
		]);
		rerender(scene({ elements: [video] }));
		expect(result.current).not.toBeNull();
		expect(result.current?.pausedOnly).toBeUndefined();
	});
});
