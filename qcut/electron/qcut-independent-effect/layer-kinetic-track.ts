import type { FrameTime } from "./layer-composition.js";

// The pose is filtered once per displayed frame. Rebuild scalar tracks on a seek
// without decoding prior images or resetting at composition loop boundaries.
export function kineticSmoothing({
	frameRate,
	intensity,
	speed,
	cycle,
}: {
	frameRate?: number;
	intensity: number;
	speed: number;
	cycle: number;
}) {
	return function smooth({
		initial,
		value,
	}: {
		initial: number;
		value: (f: FrameTime) => number;
	}) {
		let previous = -1;
		let state = initial;
		return (frame: FrameTime) => {
			if (intensity === 0) return initial;
			const weight = 1 - intensity;
			if (!frameRate || frameRate < 0 || intensity === 1)
				return Math.fround(value(frame) * intensity + initial * weight);
			const sample = frame.seconds * frameRate;
			const target = Math.floor(sample + 1e-6);
			if (!Number.isSafeInteger(target) || target < 0)
				throw new RangeError("Invalid kinetic frame time.");
			if (target < previous) {
				previous = -1;
				state = initial;
			}
			const start = previous + 1;
			// Monotonic interpolation lets us stop replaying a long prefix when both
			// bounds round to exactly the same float32 result.
			for (let span = 128; start <= target; span *= 2) {
				const first = Math.max(start, target + 1 - span);
				let lo = first === start ? state : -3.4028234663852886e38;
				let hi = first === start ? state : 3.4028234663852886e38;
				for (let i = first; i <= target; i++) {
					const seconds = Math.round((i / frameRate) * 1e6) / 1e6;
					const point =
						value({
							seconds,
							duration: frame.duration,
							time: (seconds * speed) % cycle,
						}) * intensity;
					lo = Math.fround(lo * weight + point);
					hi = Math.fround(hi * weight + point);
				}
				if (lo === hi || first === start) {
					state = lo;
					previous = target;
					break;
				}
			}
			// Intermediate preview timestamps must not advance the next on-grid pose.
			return sample - target > 1e-6
				? Math.fround(state * weight + value(frame) * intensity)
				: state;
		};
	};
}
