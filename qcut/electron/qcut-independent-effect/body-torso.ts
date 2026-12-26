import type { BodyPose } from "./effect-pose.js";
function measureTorso({ pose }: { pose: BodyPose | null }) {
	if (!pose) return;
	const { points, rect } = pose;
	const neck = points[1],
		left = points[8],
		right = points[11];
	if ([neck, left, right].some((p) => !p.valid || p.score <= 0.4)) return;
	const x = (left.x + right.x) / 2,
		y = (left.y + right.y) / 2;
	const dx = x - neck.x,
		dy = y - neck.y;
	return {
		x: x + neck.x - 1,
		y: y + neck.y - 1,
		scale: (1 + rect.width * rect.height) / 2,
		angle:
			dy === 0 ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : -Math.atan(dx / dy),
	};
}

// Parent translation lags the current bounds by one tick. A first-tick detection
// has no calibrated extent to project into the next tick.
export function torsoTracker() {
	let first = true;
	let previous: { x: number; y: number } | undefined = { x: 0, y: 0 };
	return ({ pose }: { pose: BodyPose | null }) => {
		const torso = measureTorso({ pose });
		const center = previous;
		if (torso) previous = first ? undefined : { x: torso.x, y: torso.y };
		first = false;
		return { torso, center };
	};
}
