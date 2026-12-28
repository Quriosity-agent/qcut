import type { BodyPose } from "./effect-pose.js";

export function skeletonHead({ body }: { body?: BodyPose | null }) {
	let x = 0;
	let y = 0;
	let count = 0;
	for (const index of [0, 17, 16]) {
		const point = body?.points[index];
		if (!point || !(point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1))
			continue;
		x += point.x;
		y += point.y;
		count++;
	}
	return count ? { x: x / count, y: y / count } : undefined;
}
