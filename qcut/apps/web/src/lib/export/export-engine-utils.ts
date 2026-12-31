import {
	buildCompositionPlan,
	type MediaBlendMode,
	type MediaCrop,
	type TimelineElement,
	type TimelineTrack,
} from "@/types/timeline";
import { TEST_MEDIA_ID } from "@/constants/timeline-constants";
import type { MediaItem } from "@/stores/media/media-store-types";
import { debugLog, debugWarn } from "@/lib/debug/debug-config";
import { useEffectsStore } from "@/stores/ai/effects-store";
import { getTimelineElementDuration } from "@/lib/timeline";

/** Interface for active elements at a specific time */
export interface ActiveElement {
	element: TimelineElement;
	track: TimelineTrack;
	mediaItem: MediaItem | null;
}

/**
 * An end less than this past a frame boundary is noise, not a frame of its
 * own: summed clip lengths in float, or an audio clip a hair longer than the
 * picture. 212.250301 s at 24 fps is 5094 frames, as the native export
 * makes it, not 5095. The same floor as `calculateFrameSampleDuration`.
 */
const FRAME_END_NOISE_SECONDS = 0.001;

/** Calculate total number of frames needed for export */
export function calculateTotalFrames(
	totalDuration: number,
	fps: number
): number {
	return Math.max(
		0,
		Math.ceil((totalDuration - FRAME_END_NOISE_SECONDS) * fps)
	);
}

export function calculateFrameTime({
	frameIndex,
	frameRate,
}: {
	frameIndex: number;
	frameRate: number;
}): number {
	return frameIndex / frameRate;
}

/**
 * How long frame `frameIndex` is shown. Every frame lasts 1/fps except the
 * last, which ends where the timeline ends: `calculateTotalFrames` counts a
 * frame for any end more than a millisecond past a boundary, and a fixed
 * last duration made the file up to a frame longer than the timeline (and
 * than the native export). A remainder within a millisecond of a whole
 * frame (or, for a caller with its own count, of nothing) keeps the full
 * frame.
 */
export function calculateFrameSampleDuration({
	frameIndex,
	totalFrames,
	fps,
	totalDuration,
}: {
	frameIndex: number;
	totalFrames: number;
	fps: number;
	totalDuration: number;
}): number {
	const frameDuration = 1 / fps;
	if (frameIndex !== totalFrames - 1) return frameDuration;
	const remainder = totalDuration - frameIndex / fps;
	if (!(remainder > 0.001) || remainder >= frameDuration - 0.001) {
		return frameDuration;
	}
	return remainder;
}

/**
 * A clip edge less than this after a frame's start counts as on that frame.
 * Cut points kept to the millisecond sit up to half a millisecond off the
 * frame grid (a ripple delete of 60.708 − 48.125 s moves every later clip a
 * third of a millisecond past its frame), and at each such cut the clip
 * before was still the one shown: the new shot came one frame late, where
 * the native export cuts on the frame.
 */
const ELEMENT_EDGE_NOISE_SECONDS = 0.001;

/** Get active elements at a specific time */
export function getActiveElements(
	tracks: TimelineTrack[],
	mediaItems: MediaItem[],
	currentTime: number,
	fps = 30,
	transitions?: {
		forceActiveElementIds: ReadonlySet<string>;
		activeTransitionIds: ReadonlySet<string>;
	}
): ActiveElement[] {
	const plan = buildCompositionPlan({
		tracks,
		// Only which clips are on screen; each still renders at currentTime.
		currentTime: currentTime + ELEMENT_EDGE_NOISE_SECONDS,
		forceActiveElementIds: transitions?.forceActiveElementIds,
		activeTransitionIds: transitions?.activeTransitionIds,
		getElementDuration: ({ element }) =>
			getTimelineElementDuration({ element, fps }),
	});
	const activeElements = plan.visualLayers.map(({ element, track }) => {
		let mediaItem = null;
		if (element.type === "media" && element.mediaId !== TEST_MEDIA_ID) {
			mediaItem =
				mediaItems.find((item) => item.id === element.mediaId) || null;
			if (!mediaItem) {
				debugWarn(`[ExportEngine] Media item not found: ${element.mediaId}`);
			}
		}
		return { element, track, mediaItem };
	});

	// Log active elements for investigation
	if (activeElements.length > 0 && currentTime % 1 === 0) {
		debugLog(
			`\n🔍 EXPORT @ ${currentTime.toFixed(1)}s: ${activeElements.length} active elements`
		);
		for (const { element } of activeElements) {
			const effects = useEffectsStore.getState().getElementEffects(element.id);
			const hasEffects = effects && effects.length > 0;
			debugLog(
				`  🎥 Element: ${element.id} (${element.type}) - Effects: ${hasEffects ? effects.length : "none"}`
			);
			if (hasEffects) {
				debugLog(
					`    ✨ Effects applied: ${effects.map((e) => `${e.name}(${e.enabled ? "on" : "off"})`).join(", ")}`
				);
			}
		}
	}

	return activeElements;
}

export { calculateElementBounds } from "./export-element-bounds";

/** The subset of resolved media visual properties the canvas transform needs. */
export interface MediaTransformVisual {
	x: number;
	y: number;
	rotation: number;
	scaleX: number;
	scaleY: number;
	flipHorizontal: boolean;
	flipVertical: boolean;
	opacity: number;
	/** Element blend mode; undefined and "normal" both mean source-over. */
	blendMode?: MediaBlendMode;
	crop?: MediaCrop;
}

/**
 * The editor's blend modes are the CSS mix-blend-mode names the preview uses,
 * and Canvas 2D spells the same operations identically.
 */
const CANVAS_COMPOSITE_BY_BLEND_MODE: Record<
	Exclude<MediaBlendMode, "normal">,
	GlobalCompositeOperation
> = {
	multiply: "multiply",
	screen: "screen",
	overlay: "overlay",
	darken: "darken",
	lighten: "lighten",
};

export function canvasCompositeForBlendMode({
	blendMode,
}: {
	blendMode: MediaBlendMode | undefined;
}): GlobalCompositeOperation | undefined {
	if (!blendMode || blendMode === "normal") return undefined;
	return CANVAS_COMPOSITE_BY_BLEND_MODE[blendMode];
}

export function isIdentityMediaTransform({
	visual,
}: {
	visual: MediaTransformVisual;
}): boolean {
	return (
		visual.x === 0 &&
		visual.y === 0 &&
		visual.rotation === 0 &&
		visual.scaleX === 1 &&
		visual.scaleY === 1 &&
		!visual.flipHorizontal &&
		!visual.flipVertical &&
		visual.opacity === 1 &&
		(!visual.crop ||
			Object.values(visual.crop).every((inset) => inset === 0)) &&
		canvasCompositeForBlendMode({ blendMode: visual.blendMode }) === undefined
	);
}

/**
 * Draws a media element under its visual transform, matching the preview
 * semantics exactly: the element's bounds center moves to
 * (boundsCenter + x/y), rotation is clockwise-positive degrees about that
 * center (canvas and CSS agree in y-down space), flips ride the scale sign,
 * and opacity multiplies into globalAlpha. The preview clips its canvas-sized
 * inner element before the outer transform, even for overflowing cover media.
 */
export async function drawWithMediaTransform({
	ctx,
	visual,
	bounds,
	canvasSize,
	draw,
}: {
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
	visual: MediaTransformVisual;
	bounds: { x: number; y: number; width: number; height: number };
	canvasSize: { width: number; height: number; x?: number; y?: number };
	draw: () => Promise<void> | void;
}): Promise<void> {
	if (isIdentityMediaTransform({ visual })) {
		await draw();
		return;
	}
	const centerX = bounds.x + bounds.width / 2;
	const centerY = bounds.y + bounds.height / 2;
	ctx.save();
	try {
		ctx.translate(centerX + visual.x, centerY + visual.y);
		ctx.rotate((visual.rotation * Math.PI) / 180);
		ctx.scale(
			visual.scaleX * (visual.flipHorizontal ? -1 : 1),
			visual.scaleY * (visual.flipVertical ? -1 : 1)
		);
		ctx.translate(-centerX, -centerY);
		const crop = visual.crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
		ctx.beginPath();
		ctx.rect(
			(canvasSize.x ?? 0) + canvasSize.width * crop.left,
			(canvasSize.y ?? 0) + canvasSize.height * crop.top,
			canvasSize.width * (1 - crop.left - crop.right),
			canvasSize.height * (1 - crop.top - crop.bottom)
		);
		ctx.clip();
		ctx.globalAlpha *= Math.min(1, Math.max(0, visual.opacity));
		const composite = canvasCompositeForBlendMode({
			blendMode: visual.blendMode,
		});
		if (composite) ctx.globalCompositeOperation = composite;
		await draw();
	} finally {
		ctx.restore();
	}
}
