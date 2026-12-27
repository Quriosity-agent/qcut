import { readCurveSet } from "./animation-curves.js";
import { sampledAnimation } from "./animation-frames.js";
import { seekSeconds } from "./effect-clock.js";
import type { FrameTime } from "./layer-composition.js";

export interface FlashControls {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	animation?: Buffer | null;
}

export function cameraTracks({
	width,
	height,
	values,
	animation,
}: FlashControls) {
	if (!animation) throw new Error("Missing camera animation.");
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1 ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid camera controls.");
	const text = animation.toString("utf8");
	const short = Math.min(width, height);
	return {
		vw: (width * 1080) / short,
		vh: (height * 1080) / short,
		sample: ({ name }: { name: string }) => sampledAnimation({ text, name }),
		curves: ({
			name,
			tracks,
			iterations = 17,
		}: {
			name: string;
			tracks: string[];
			iterations?: 8 | 17;
		}) => readCurveSet({ text, name, tracks, iterations, lastProbe: true }),
	};
}

export function cameraClock<T>({
	evaluate,
}: {
	evaluate: (f: FrameTime) => T;
}) {
	let last: { seconds: number; duration: number; state: T } | undefined;
	return (frame: FrameTime) => {
		const { seconds, duration } = frame;
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			!Number.isFinite(duration) ||
			duration <= 0
		)
			throw new RangeError("Invalid camera time.");
		if (!last || last.seconds !== seconds || last.duration !== duration)
			last = { seconds, duration, state: evaluate(frame) };
		return last.state;
	};
}

export function cameraFade({
	seconds,
	duration,
	tail,
}: {
	seconds: number;
	duration: number;
	tail: number;
}) {
	// The host reserves at least three seconds including a 200ms preroll.
	const remaining = Math.max(2.8, duration) - seconds;
	return Math.min(1, Math.max(0, remaining / tail));
}

export function verticalMotion(options: FlashControls) {
	const { vw, vh, sample, curves } = cameraTracks(options);
	// Authored rates sit just below one third and keep exact boundaries in the prior loop.
	const [
		number = 0.5,
		blur = 0.7,
		intensity = 1,
		light = 0.6,
		range = 0.31,
		animate = 1,
		speed = 0.33333333333,
	] = options.values;
	const first = sample({ name: "AE_Layer1" });
	const second = sample({ name: "AE_Layer2" });
	const third = sample({ name: "AE_Layer3" });
	const parent = first({ key: "scale", dimensions: 2 });
	const zoom = second({ key: "scale", dimensions: 2 });
	const drift = second({ key: "position", dimensions: 2 });
	const shake = third({ key: "position", dimensions: 2 });
	const [opacity] = curves({ name: "AE_Edge", tracks: ["ADBE Opacity_51"] });
	const [radius] = curves({
		name: "AE_DirBlur",
		tracks: ["ADBE Motion Blur-0002_3"],
	});
	const [exposure, gamma] = curves({
		name: "AE_Exposure",
		tracks: [
			"ADBE IE-5a1ff1b7caffac514aaba44-0001_2",
			"ADBE IE-5a1ff1b7caffac514aaba44-0003_4",
		],
	});
	const [brightness, threshold, contrast] = curves({
		name: "AE_Glow",
		tracks: [
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0001_2",
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0003_4",
			"ADBE IE-adc0d88f4eea75689279588-0001_21",
		],
	});
	const gap = 0.8 * (1 - number);
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const time = seekSeconds({ seconds });

			const fade = cameraFade({ seconds: time, duration, tail: 0.3 });
			const elapsed = time * (0.5 + 1.5 * speed);
			const round = {
				seconds: 38 / 30 + Math.max(0, (elapsed % (gap + 0.6)) - gap),
			};
			const strength = intensity * 2 * fade;
			const [x, y] = drift(round),
				[dx, dy] = shake({ seconds: elapsed % 3 });
			const outer = 1 + (parent(round)[0] * 0.01 - 1) * strength;
			const inner = 1 + (zoom(round)[0] * 0.01 - 1) * strength;
			const scale = 1 / (outer * inner);
			// AE nests two 100px coordinate spaces inside a double-height surface.
			const transform = [
				scale,
				scale * 2,
				0.5 - 0.5 * scale - (((x - 50) / inner + dx - 50) * strength) / vw,
				0.5 - scale + (((y - 50) / inner + dy - 50) * strength) / vh,
			];
			const bg = animate * fade;
			const lit = (light / 0.6) * fade;
			const gain = exposure(round)[0];
			return {
				transform,
				alpha: opacity(round)[0] * 0.01 * bg,
				brightness: brightness(round)[0] * lit,
				threshold: 1 + (threshold(round)[0] - 1) * (range / 0.69) * fade,
				contrast: contrast(round)[0] * 0.01 * bg,
				blur: ((radius(round)[0] * 0.5 * blur) / 0.7 / (8 * vh)) * fade,
				exposure: gain * (gain >= 0 ? lit : bg),
				gamma: 1 + (gamma(round)[0] - 1) * bg,
			};
		},
	});
}

export function repeatMotion(options: FlashControls) {
	const [light = 0, , intensity = 1, blur = 1, range = 1, speed = 0.333333333] =
		options.values;
	const { vw, vh, curves } = cameraTracks(options);
	const [position, scale] = curves({
		name: "AE_Motion",
		tracks: ["ADBE Position_3", "ADBE Scale_7"],
	});
	const [first, second] = curves({
		name: "AE_Blend",
		tracks: ["ADBE Opacity_1", "ADBE Opacity_2"],
	});
	const [angle, radius, brightness, exposure] = curves({
		name: "AE_Effect",
		tracks: [
			"ADBE Motion Blur-0001_2",
			"ADBE Motion Blur-0002_3",
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0001_2",
			"ADBE IE-5a1ff1b7caffac514aaba44-0001_2",
		],
	});
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const time = seekSeconds({ seconds });
			const fade = cameraFade({ seconds: time, duration, tail: 0.3 });
			const t = { seconds: (time * (0.5 + 1.5 * speed)) % 3 };
			const strength = (fade * intensity) / 0.6;
			const [x, y] = position(t);
			const zoom = 100 / scale(t)[0];
			const angleRad = ((90 + angle(t)[0]) * Math.PI) / 180;
			const step = (radius(t)[0] * fade * blur) / 0.6 / 8;
			const gain = (fade * light) / 0.7;
			return {
				transform: [
					zoom,
					zoom,
					0.5 - 0.5 * zoom + (61 - (61 + (x - 79) * strength) * zoom) / vw,
					0.5 - 0.5 * zoom + (18 - (17.8 - (y - 80.2) * strength) * zoom) / vh,
				],
				opacities: [first(t)[0] * 0.01 * fade, second(t)[0] * 0.01 * fade],
				offset: [
					(Math.cos(angleRad) * step) / vw,
					(Math.sin(angleRad) * step) / vh,
				],
				brightness: brightness(t)[0] * gain,
				exposure: (exposure(t)[0] * gain * fade * range) / 0.5,
			};
		},
	});
}
