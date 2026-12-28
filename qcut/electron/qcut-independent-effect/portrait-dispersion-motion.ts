import { lightingKeys } from "./lighting-glow.js";
import type { FrameTime } from "./layer-composition.js";

export function dispersionPhase({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(speed) ||
		speed < 0 ||
		speed > 1
	)
		throw new RangeError("Invalid dispersion clock.");
	// The scene overrides the Lua default duration. The noise continues during the 20-frame hold.
	const duration = Math.fround(2.87);
	const stamp = seconds === 0 ? 0.2 : Math.round(seconds * 1e6) / 1e6;
	const progress = ((stamp * (0.33 + 2 * speed)) % duration) / duration;
	const raw = progress * 106;
	const motion = (raw < 26 ? raw : raw < 46 ? 26 : raw - 20) / 86;
	const time = motion * 85;
	const quantity =
		motion <= 53 / 86 || motion > 57 / 86
			? 0.1
			: 0.3 - (motion * 86 - 53) * 0.05;
	return {
		progress,
		motion,
		time,
		quantity,
		filter: Math.min(84, Math.floor(time)),
	};
}

export function dispersionMotion({
	script,
	values,
}: {
	script: Buffer;
	values: readonly (number | undefined)[];
}) {
	const [shift = 0.66, speed = 0.33] = values;
	const read = lightingKeys({ script });
	const key = (name: string, axis = 0) => read({ name: "ADBE_" + name, axis });
	const opacity = key("Opacity_0_0"),
		curve = key("IE_curve_0_1"),
		background = key("Find_Edges_0003_0_0");
	const blur = key("Gaussian_Blur_3_0001_0_1"),
		motionBlur = key("Motion_Blur_0002_0_2"),
		grain = key("Noise_0001_0_5");
	const beams = key("Find_Edges_0002_0_1"),
		spread = key("Gaussian_Blur_4_0001_0_4"),
		fade = key("Opacity_0_9");
	const dx = key("Position_0_4"),
		dy = key("Position_0_4", 1),
		sx = key("Scale_0_5"),
		sy = key("Scale_0_5", 1);
	const detail = key("Find_Edges_0002_0_0"),
		dark = key("Extract_0003_0_1"),
		softness = key("Gaussian_Blur_2_0001_0_2");
	const tint = key("Opacity_0_5"),
		light = key("Opacity_0_7");
	const offset = (2.25 * shift) / 1280;
	function at({ seconds }: Pick<FrameTime, "seconds">) {
		const f = dispersionPhase({ seconds, speed });
		return {
			...f,
			opacity: Math.min(1, opacity(f) / 100),
			curve: curve(f) / 100,
			background: background(f),
			blur: Math.floor(blur(f) / 3),
			motionBlur: Math.floor(motionBlur(f) * 0.3 + 1.001),
			grain: grain(f) / 100,
			beams: beams(f),
			spread: Math.floor(spread(f) * 0.65),
			fade: fade(f) / 100,
			position: [(dx(f) - 640) * offset, (dy(f) - 640) * offset],
			scale: [sx(f) / 100, sy(f) / 100],
			detail: detail(f),
			dark: dark(f),
			softness: Math.floor(softness(f) * 0.55),
			tint: tint(f) / 100,
			light: light(f) / 100,
		};
	}
	let last: number | undefined, cached: ReturnType<typeof at> | undefined;
	return (frame: Pick<FrameTime, "seconds">) => {
		if (!cached || last !== frame.seconds) {
			cached = at(frame);
			last = frame.seconds;
		}
		return cached;
	};
}
