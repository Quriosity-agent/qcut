import type {
	FacePropSample,
	storedFaceCamera,
} from "./face-prop-transform.js";
import { transform, type Basis, type Vec } from "./face-rotation.js";

interface Canvas {
	width: number;
	height: number;
}
type Camera = ReturnType<typeof storedFaceCamera>;

export const hiddenEyePlane = [0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 0, 1];

export function eyeCamera({
	camera,
	offset,
	local,
}: {
	camera: Camera;
	offset: Vec;
	local: Basis;
}): Camera {
	const { axes, origin } = camera;
	const [x, y, z] = transform({ axes, point: offset });
	return {
		origin: [x + origin[0], y + origin[1], z + origin[2]],
		axes: [
			transform({ axes, point: local[0] }),
			transform({ axes, point: local[1] }),
			transform({ axes, point: local[2] }),
		],
	};
}

export function eyeOpening({
	sample,
	width,
	height,
	right,
}: Canvas & { sample: FacePropSample; right: boolean }) {
	const offset = right ? 87 : 0;
	function mean({ start, count }: { start: number; count: number }) {
		let x = 0,
			y = 0;
		for (let i = start; i < start + count; i++) {
			const point = sample.points[i + offset];
			x += point.x;
			y += point.y;
		}
		// Strip the eyelid bias applied when building the material's eye mesh.
		return {
			x: x / count / width,
			y: y / count / height / (right ? 0.999 : 1.0015),
		};
	}
	const a = mean({ start: 4, count: 4 }),
		b = mean({ start: 16, count: 3 });
	return 100 * Math.hypot(a.x - b.x, a.y - b.y);
}
