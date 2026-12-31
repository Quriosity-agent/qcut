import {
	hasMediaPortraitAdjustments,
	trackedLegFrameAt,
	type LegPoint,
	type TrackedLeg,
	type TrackedLegFrame,
	type MediaPortraitAdjustments,
} from "@qcut/editor-core";
import type { StabilizedSourceTransform } from "@/lib/stabilization/stabilization-plan";
import { warpTrackedLegs } from "./tracked-leg-warp";

function stabilizedLegFrame({
	frame,
	transform,
}: {
	frame: TrackedLegFrame;
	transform: StabilizedSourceTransform;
}): TrackedLegFrame {
	const {
		matrix: [a, b, c, d, e, f],
		width,
		height,
	} = transform;
	// Motion and crop operate in decoded pixels. Tracks use normalized
	// coordinates and a radius relative to the source width.
	const scale = Math.hypot(a, b);
	const project = ({ x, y, radius }: LegPoint): LegPoint => ({
		x: (a * x * width + c * y * height + e) / width,
		y: (b * x * width + d * y * height + f) / height,
		radius: radius * scale,
	});
	const leg = ({ hip, knee, ankle, confidence }: TrackedLeg): TrackedLeg => ({
		hip: project(hip),
		knee: project(knee),
		ankle: project(ankle),
		confidence,
	});
	return {
		time: frame.time,
		left: frame.left && leg(frame.left),
		right: frame.right && leg(frame.right),
	};
}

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
		frame: transform ? stabilizedLegFrame({ frame, transform }) : frame,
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
