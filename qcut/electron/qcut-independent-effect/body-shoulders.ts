import type { BodyPose } from "./effect-pose.js";
import { bodyDistance, perspective } from "./body-pair-motion.js";

export function shoulderRig({
	aspect,
	reference,
	exponent = 3,
}: {
	aspect: number;
	reference: number;
	exponent?: number;
}) {
	let zoom = 1,
		armed = false,
		lx = 0.2 * aspect,
		ly = 0.2,
		rx = -0.3 * aspect,
		ry = 0.5;
	return {
		update({ pose, active }: { pose: BodyPose | null; active: boolean }) {
			const distance = pose ? bodyDistance(pose) : 0;
			if (distance > 0) zoom = perspective({ distance, reference, exponent });
			if (!active) {
				armed = false;
				return;
			}
			const left = pose?.points[5],
				right = pose?.points[2];
			// The left sprite locks at activation. The right follows the shoulder on every update.
			if (!armed || !pose) {
				lx =
					left && left.score > 0.5
						? 2 * left.x - 1 + 0.1 * aspect
						: 0.2 * aspect;
				ly = left && left.score > 0.5 ? 2 * left.y - 1 - 0.2 : 0.2;
			}
			armed = true;
			rx = right && right.score > 0.5 ? 2 * right.x - 1 : -0.3 * aspect;
			ry = right && right.score > 0.5 ? 2 * right.y - 1 : 0.5;
		},
		transform({ left, visible }: { left: boolean; visible: boolean }) {
			const size = zoom * (left ? 0.327 : 0.214);
			return [
				(1 + (left ? lx : rx)) * 0.5,
				(1 + (left ? ly : ry)) * 0.5,
				visible ? size * aspect : 0,
				size,
			];
		},
	};
}
