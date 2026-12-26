import { seekSeconds as portraitSeconds } from "./effect-clock.js";
export {
	predictedSeekSeconds as predictedPortraitSeconds,
	seekSeconds as portraitSeconds,
} from "./effect-clock.js";
export interface PortraitPassOptions {
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

export { screenParams } from "./seek-edge-pass.js";
export function portraitProgress({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) {
	return portraitSeconds({ seconds }) / Math.max(2.8, duration);
}
