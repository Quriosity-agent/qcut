import { hostTimestamp, seekSeconds } from "./effect-clock.js";
import { luaRandom } from "./lua-random.js";

interface Sample {
	width: number;
	height: number;
	frameRate: number;
	speed: number;
}

export function vhsClock({ width, height, frameRate, speed }: Sample) {
	if (
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		!Number.isFinite(speed) ||
		speed < 0 ||
		speed > 1
	)
		throw new RangeError("Invalid VHS playback rate.");
	const rate = speed * 33;
	const tick = ({ frame }: { frame: number }) =>
		Math.floor(hostTimestamp({ seconds: frame / frameRate }) * rate);
	const start = tick({ frame: 0 });
	return ({ seconds }: { seconds: number }) => {
		const frame = Math.max(0, Math.round(seconds * frameRate));
		const current = tick({ frame });
		const count = Math.min(frame, current - start);
		// The previous frame selects the strip before this frame updates the dropout.
		const previous =
			frame === 0
				? 0
				: Math.min(
						frame,
						count + Number(current === tick({ frame: frame - 1 }))
					);
		const index = rate === 0 ? 0 : previous % 19;
		let time = 0,
			alpha = 1,
			jitter = 0;
		if (rate > 0) {
			const random = luaRandom({ skip: count * 2 });
			jitter = random();
			alpha = 0.7 + 0.3 * random();
			let draw = frame;
			if (rate < frameRate) {
				draw = Math.max(0, Math.floor((current / rate - 0.2) * frameRate));
				if (draw < frame && tick({ frame: draw }) < current) draw++;
			}
			time = hostTimestamp({ seconds: draw / frameRate });
		}
		const pitch = (frame === 0 ? 2.8 : 1.18) * (1 + 0.05 * jitter);
		return {
			time,
			alpha,
			index,
			width: Math.max(1, Math.trunc(width / pitch)),
			height: Math.max(1, Math.trunc(height / pitch)),
			noiseTime: Math.floor((seekSeconds({ seconds }) % 10) * 9) / 9.001,
		};
	};
}
