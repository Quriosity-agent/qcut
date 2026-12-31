import {
	hasMediaPortraitAdjustments,
	trackedLegFrameAt,
	type MediaPortraitAdjustments,
} from "@qcut/editor-core";
import type { StabilizedSourceTransform } from "@/lib/stabilization/stabilization-plan";
import { warpTrackedLegs } from "./tracked-leg-warp";

export function localLegsOnly({
	adjustments,
}: {
	adjustments: MediaPortraitAdjustments;
}): boolean {
	return Boolean(
		adjustments.trackedLegs &&
			adjustments.engine === "independent" &&
			!hasMediaPortraitAdjustments({
				adjustments: { ...adjustments, trackedLegs: undefined },
			})
	);
}

/** Desktop effects run first. Never write into a decoded frame or an engine cache. */
export function applyTrackedLegs({
	source,
	adjustments,
	timestampSeconds,
	transform,
}: {
	source: ImageData;
	adjustments: MediaPortraitAdjustments;
	timestampSeconds?: number;
	transform?: StabilizedSourceTransform;
}): ImageData {
	const track = adjustments.trackedLegs;
	if (
		!adjustments.enabled ||
		adjustments.engine !== "independent" ||
		!track ||
		(!track.slim && !track.lengthen) ||
		timestampSeconds === undefined
	)
		return source;
	const frame = trackedLegFrameAt({
		frames: track.frames,
		time: timestampSeconds,
	});
	if (!frame) return source;
	const pixels = new ImageData(
		new Uint8ClampedArray(source.data),
		source.width,
		source.height
	);
	warpTrackedLegs({
		pixels,
		frame,
		transform,
		source: source.data,
		slim: track.slim,
		lengthen: track.lengthen,
	});
	return pixels;
}

export function playbackLegAdjustments({
	adjustments,
}: {
	adjustments?: MediaPortraitAdjustments;
}): MediaPortraitAdjustments | undefined {
	if (
		!adjustments?.enabled ||
		adjustments.engine !== "independent" ||
		!adjustments.trackedLegs
	)
		return;
	return {
		enabled: true,
		engine: "independent",
		values: {},
		trackedLegs: adjustments.trackedLegs,
	};
}
