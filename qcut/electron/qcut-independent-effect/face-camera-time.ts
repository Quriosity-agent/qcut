import { seekSeconds } from "./effect-clock.js";

interface CameraFrame {
	values: readonly (number | undefined)[];
	seconds: number;
}

export function panElapsed({ values, seconds }: CameraFrame) {
	return seekSeconds({ seconds }) / (1 + 2 * (values[1] ?? 0));
}

export function panMoving(frame: CameraFrame) {
	return panElapsed(frame) < 0.6;
}

export function exposureMotion({ values, seconds }: CameraFrame) {
	const [blur = 1, soft = 1, light = 1, speed = 0.3333333333] = values;
	const elapsed = seekSeconds({ seconds }) * (0.5 + 1.5 * speed);
	const t = Math.max(0, 1 - elapsed * 0.5);
	const zoom = 4 * blur * Math.max(0, 1 - (elapsed * 1.25) / 3);
	const fade = t < 0.5 ? 2 * t * t : t * (4 - 2 * t) - 1;
	return {
		zoom,
		finished: zoom === 0 && fade === 0,
		grade: fade * soft,
		light: fade * (0.5 + 2 * light),
		threshold: 0.001 + 49.999 * fade,
		radius: 0.001 + 15.999 * (values[0] ?? 0.5),
	};
}
