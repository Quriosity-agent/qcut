import {
	cameraTracks,
	cameraClock,
	type FlashControls,
} from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";

export const shutterTaps = 32;

export function shutterPlane({
	width,
	height,
	position,
	rotation,
	scale,
	intensity,
	angle,
}: {
	width: number;
	height: number;
	position: readonly number[];
	rotation: readonly number[];
	scale: readonly number[];
	intensity: number;
	angle: number;
}) {
	const pitch = (rotation[0] * angle * Math.PI) / 180;
	const yaw = (-rotation[1] * angle * Math.PI) / 180;
	const [sx, sy, sz] = scale.map(
		(percent) => 1 + (percent / 100 - 1) * intensity
	);
	const z = (width * 0.5) / Math.tan((19.8 * Math.PI) / 180);
	const sinX = Math.sin(pitch),
		cosX = Math.cos(pitch);
	const sinY = Math.sin(yaw),
		cosY = Math.cos(yaw);
	const x = ((position[0] - 540) / 1080) * intensity;
	const y = ((960 - position[1]) / 1920) * intensity;
	const a = sx * cosY;
	const d = (sy * sinX * sinY * width) / height;
	const e = sy * cosX;
	const g = (sz * cosX * sinY * width) / z;
	const h = (-sz * sinX * height) / z;
	// Inverse project centered screen coordinates back to the mirrored plane.
	// Its common determinant cancels in the homogeneous divide.
	return [
		e - y * h,
		x * h,
		-x * e,
		y * g - d,
		a - x * g,
		x * d - a * y,
		d * h - e * g,
		-a * h,
		a * e,
	];
}

export function shutterMotion(options: FlashControls) {
	const { vw, vh, sample, curves } = cameraTracks(options);
	const [
		intensity = 0.7,
		angle = 0.7,
		light = 0.8,
		size = 0.8,
		blur = 1,
		speed = 0.333333333,
	] = options.values;
	const camera = sample({ name: "AE_Motion" });
	const position = camera({ key: "position", dimensions: 3 });
	const rotation = camera({ key: "rotate", dimensions: 3 });
	const scale = camera({ key: "scale", dimensions: 3 });
	const [soft, expose, warp, dim] = curves({
		name: "AE_Effect",
		tracks: [
			"BCC Fast Lens Blur-9961714_10",
			"ADBE IE-5a1ff1b7caffac514aaba44-0001_2",
			"ADBE WRPMESH-0003_4",
			"ADBE Opacity_12",
		],
	});
	const samples = size > 0.5 ? size * 120 + 1 : 60;
	let radius = 1;
	for (let j = 0; j <= samples; j++)
		radius = Math.fround(radius + Math.fround(1 / radius));
	const at = cameraClock({
		evaluate: ({ seconds }) => {
			const elapsed = (seekSeconds({ seconds }) * (0.5 + 1.5 * speed)) % 3;
			const t = { seconds: elapsed };
			const planes = new Float32Array(shutterTaps * 9);
			for (let i = 0; i < shutterTaps; i++) {
				const point = {
					seconds: elapsed + (0.05 * blur * i) / (shutterTaps - 1),
				};
				planes.set(
					shutterPlane({
						width: vw,
						height: vh,
						intensity: intensity / 0.7,
						angle: angle / 0.7,
						position: position(point),
						rotation: rotation(point),
						scale: scale(point),
					}),
					9 * i
				);
			}
			const strength = soft(t)[0] / 3;
			return {
				planes,
				soft: strength * 0.48,
				samples,
				radius,
				bokeh: Math.min(0.5, size) * 2.5 * strength,
				exposure: expose(t)[0] * light * 2.5,
				warp: warp(t)[0] * -0.014,
				black: dim(t)[0] * 0.01,
			};
		},
	});
	return { vw, vh, at };
}
