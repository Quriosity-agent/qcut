import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { skeletonHead } from "./portrait-subject.js";
import { landmarkRectangle } from "./face-rectangle.js";

interface Canvas {
	width: number;
	height: number;
}

export interface ShakePoint {
	x: number;
	y: number;
}

// Paired face capture rotates the 128×224 detector on landscape input.
// The shake camera keeps the portrait detector plane in both orientations.
export function pairedShakeLandmarks({ width, height }: Canvas) {
	return width <= height;
}

export function shakeSubject({
	width,
	height,
	face,
	body,
}: Canvas & {
	face?: FacePropSample | null;
	body?: BodyPose | null;
}): ShakePoint {
	if (face?.secondary || body?.secondary) return { x: 0.5, y: 0.55 };
	if (face?.points.length) {
		const rect = landmarkRectangle({
			sample: face,
			width,
			height,
			compact: true,
			multiFace: pairedShakeLandmarks({ width, height }),
		});
		return {
			x: rect.x + rect.width / 2,
			y: rect.y + rect.height * 0.75,
		};
	}
	return skeletonHead({ body }) ?? { x: 0.5, y: 0.5 };
}
