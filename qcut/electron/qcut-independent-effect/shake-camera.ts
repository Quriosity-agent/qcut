import { readCurveSet } from "./animation-curves.js";
import { sampledAnimation } from "./animation-frames.js";
import { writeLayerTransform } from "./animation-transform.js";
import { seekSeconds } from "./effect-clock.js";
import type { FrameTime } from "./layer-composition.js";

const blurSamples = 32;

function rig({ text, index }: { text: string; index: number }) {
	const select = sampledAnimation({ text, name: "AE_Motion" + index });
	const position = select({ key: "position", dimensions: 2 });
	const size = select({ key: "scale", dimensions: 2 });
	const angle = select({ key: "rotate", dimensions: 1 });
	return ({
		seconds,
		intensity,
		width,
		height,
	}: {
		seconds: number;
		intensity: number;
		width: number;
		height: number;
	}) => {
		const time = { seconds };
		const [x, y] = position(time);
		const root = index === 3;
		const dx = (x - (root ? 540 : 50)) * intensity;
		const dy = (y - (root ? 960 : 50)) * intensity;
		return {
			width: 100,
			height: 100,
			x: (root ? width / 2 : 50) + (width > height ? -dy : dx),
			y: (root ? height / 2 : 50) - (width > height ? dx : dy),
			scale: 1 + (size(time)[0] / 100 - 1) * intensity,
			rotation: root ? 0 : -angle(time)[0] * intensity,
		};
	};
}

export function shakeCamera({
	width,
	height,
	values,
	animation,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	animation: Buffer;
}) {
	const text = animation.toString("utf8");
	const [speed = 0.35, strength = 0.8, shutter = 1, light = 0.8, size = 0.8] =
		values;
	const ratio = 1080 / Math.min(width, height);
	const view = { width: width * ratio, height: height * ratio };
	const read = [3, 2, 1].map((index) => rig({ text, index }));
	const leaf = { ...view, x: 50, y: 50 };
	const [exposure] = readCurveSet({
		text,
		name: "AE_Exposure",
		tracks: ["ADBE IE-5a1ff1b7caffac514aaba44-0001_2"],
		iterations: 17,
	});
	const [iris] = readCurveSet({
		text,
		name: "AE_Blur",
		tracks: ["BCC Fast Lens Blur-9961714_10"],
		iterations: 17,
	});
	const rate = speed < 1 / 3 ? 0.3 + 2.1 * speed : 1 + (speed - 1 / 3) * 1.5;
	function phase({
		seconds,
		duration,
	}: Pick<FrameTime, "seconds" | "duration">) {
		const elapsed = seekSeconds({ seconds });
		const mix = Math.min(
			1,
			Math.max(0, (Math.max(2.8, duration) - elapsed) / 0.3)
		);
		return { seconds: (elapsed * rate) % 3, mix };
	}
	function matrices(frame: Pick<FrameTime, "seconds" | "duration">) {
		const { seconds, mix } = phase(frame);
		const spread = (shutter * mix) / 30;
		const output = new Float32Array((blurSamples + 1) * 9);
		for (let i = 0; i <= blurSamples; i++) {
			const time = seconds - spread + (2 * spread * i) / blurSamples;
			const params = { ...view, seconds: time, intensity: strength * mix };
			const planes = read.map((sample) => sample(params));
			writeLayerTransform({ output, offset: i * 9, planes: [...planes, leaf] });
		}
		return output;
	}
	function tone(frame: Pick<FrameTime, "seconds" | "duration">) {
		const time = phase(frame);
		const gain = time.mix * light;
		return [
			iris(time)[0] * 0.04,
			size * time.mix,
			1 + 4 * gain,
			exposure(time)[0] * gain,
		];
	}
	return {
		matrices,
		tone,
		screen: [view.width, view.height],
		count: (blurSamples + 1) * 3,
	};
}
