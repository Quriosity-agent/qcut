import { describe, expect, it } from "vitest";
import type { MediaElement, TimelineTrack } from "@/types/timeline";
import { formatTracksForExport } from "../claude-timeline-bridge-helpers";
import { rendererOnlyMediaVisuals } from "../renderer-only-visuals";

/**
 * A media clip's settings the timeline snapshot has no field for are named
 * in it, so that an export drawn from the snapshot alone is not started with
 * them missing.
 */

function clip(settings: Partial<MediaElement> = {}): MediaElement {
	return {
		id: "clip-1",
		type: "media",
		name: "clip.mp4",
		mediaId: "media-1",
		startTime: 0,
		duration: 3,
		trimStart: 0,
		trimEnd: 0,
		...settings,
	};
}

const MASK: NonNullable<MediaElement["mask"]> = {
	type: "ellipse",
	centerX: 0.5,
	centerY: 0.5,
	width: 0.5,
	height: 0.5,
	rotation: 0,
	feather: 0,
	invert: false,
};

const CHROMA_KEY: NonNullable<MediaElement["chromaKey"]> = {
	enabled: true,
	color: "#00ff00",
	similarity: 0.2,
	blend: 0.1,
	shadow: 0,
	cleanup: 0,
	spill: 0,
};

const TILTED: NonNullable<MediaElement["perspective"]> = {
	topLeftX: 0.1,
	topLeftY: 0,
	topRightX: 1,
	topRightY: 0,
	bottomRightX: 1,
	bottomRightY: 1,
	bottomLeftX: 0,
	bottomLeftY: 1,
};

describe("rendererOnlyMediaVisuals", () => {
	it("names nothing for a clip the snapshot describes in full", () => {
		expect(
			rendererOnlyMediaVisuals({
				element: clip({ x: 120, rotation: 15, scaleX: 2, opacity: 0.5 }),
			})
		).toEqual([]);
	});

	it.each([
		["perspective", { perspective: TILTED }],
		["mask", { mask: MASK }],
		["mask", { masks: [MASK] }],
		[
			"custom cutout",
			{
				customCutout: {
					enabled: true,
					applyStrokes: true,
					strokes: [
						{
							id: "stroke",
							frame: 0,
							mode: "foreground",
							size: 0.05,
							points: [{ x: 0.4, y: 0.5 }],
						},
					],
				},
			},
		],
		["chroma key", { chromaKey: CHROMA_KEY }],
		["in animation", { animationInType: "fade" }],
		["out animation", { animationOutType: "slide-left" }],
		["combo animation", { comboAnimationType: "pulse" }],
	] as Array<
		[string, Record<string, unknown>]
	>)("names %s", (name, settings) => {
		expect(
			rendererOnlyMediaVisuals({
				element: clip(settings as Partial<MediaElement>),
			})
		).toEqual([name]);
	});

	it("names every one a clip has, once each", () => {
		expect(
			rendererOnlyMediaVisuals({
				element: clip({
					mask: MASK,
					masks: [MASK],
					chromaKey: CHROMA_KEY,
					animationOutType: "fade",
				}),
			})
		).toEqual(["mask", "chroma key", "out animation"]);
	});

	it("leaves out a crop and the flips, which the snapshot carries", () => {
		expect(
			rendererOnlyMediaVisuals({
				element: clip({
					crop: { top: 0.1, right: 0.1, bottom: 0, left: 0 },
					flipHorizontal: true,
					flipVertical: true,
				}),
			})
		).toEqual([]);
	});

	it("leaves out what changes no pixel", () => {
		expect(
			rendererOnlyMediaVisuals({
				element: clip({
					perspective: TILTED,
					perspectiveEnabled: false,
					mask: { ...MASK, type: "none" },
					customCutout: { enabled: true, applyStrokes: true, strokes: [] },
					chromaKey: { ...CHROMA_KEY, enabled: false },
					animationInType: "none",
					animationOutType: "none",
					comboAnimationType: "none",
				}),
			})
		).toEqual([]);
	});
});

describe("a media clip in the timeline snapshot", () => {
	function exported(element: MediaElement) {
		const tracks: TimelineTrack[] = [
			{ id: "main", name: "Main", type: "media", elements: [element] },
		];
		return formatTracksForExport({ tracks, fps: 30 })[0].elements[0];
	}

	it("says which of its settings the snapshot leaves out", () => {
		expect(
			exported(clip({ mask: MASK, animationInType: "fade" }))
				.rendererOnlyVisuals
		).toEqual(["mask", "in animation"]);
	});

	it("carries its crop and its flips", () => {
		const crop = { top: 0.2, right: 0, bottom: 0.1, left: 0 };
		const snapshot = exported(clip({ crop, flipHorizontal: true }));
		expect(snapshot).toMatchObject({ crop, flipHorizontal: true });
		expect(snapshot).not.toHaveProperty("rendererOnlyVisuals");
	});

	it("has no such field when it leaves none out", () => {
		expect(exported(clip({ x: 40 }))).not.toHaveProperty("rendererOnlyVisuals");
	});
});
