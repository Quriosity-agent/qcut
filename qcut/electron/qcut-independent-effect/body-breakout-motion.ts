import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { readCurveSet } from "./animation-curves.js";
import { seekSeconds } from "./effect-clock.js";
import type { BodyPose } from "./effect-pose.js";
import { silhouetteBounds } from "./portrait-bounds.js";

interface ScreenSize {
	width: number;
	height: number;
}
interface Subject {
	x: number;
	y: number;
	height: number;
	anchor: number;
	fit: number;
}

export function breakoutSize({ width, height }: ScreenSize) {
	return width > height
		? { w: width / 2, h: height / 2 }
		: { w: width, h: width * 0.75 };
}

export function breakoutSubject({
	width,
	height,
	pose,
	mask,
}: ScreenSize & { pose: BodyPose | null; mask: SkinMaskFrame }): Subject {
	const box = pose && silhouetteBounds(mask);
	if (!box || !pose || box.width <= 0.001 || -box.height <= 0.001)
		return { x: 0.5, y: 0.2, height: 0.6, anchor: 0.4, fit: 1 };
	const visible = (index: number) =>
		pose.points[index]?.valid && pose.points[index].score > 0;
	const cropped = box.y === 1;
	return {
		x: box.x + box.width / 2,
		y: 1 - box.y,
		height: -box.height,
		anchor: cropped && (!visible(13) || !visible(10)) ? 0 : 0.4,
		fit: cropped && (!visible(12) || !visible(9)) ? 0.75 : 1,
	};
}

export function breakoutTransform({
	width,
	height,
	subject,
	progress,
	pan,
}: ScreenSize & { subject: Subject; progress: number; pan: number }) {
	const { w, h } = breakoutSize({ width, height });
	const { x, y, height: span, anchor, fit } = subject;
	const natural = (h * fit) / (span * height);
	const peak = (height + h) / 2 / (height * span * (1 - anchor));
	const zoom = natural + (peak - natural) * progress;
	const center = w / 2 + (1 - pan) * (x - 0.5) * width * zoom;
	const sx = w / width / zoom,
		sy = h / height / zoom;
	const window = [
		sx,
		sy,
		x - center / (width * zoom),
		y + span * anchor - sy * anchor,
	];
	const bx = width / w,
		by = height / h;
	const back = [bx, by, 0.5 - bx * 0.5, 0.5 - by * 0.5];
	return {
		window,
		back,
		foreground: [
			1 / zoom,
			1 / zoom,
			window[2] + sx * back[2],
			window[3] + sy * back[3],
		],
	};
}

interface Capture {
	pixels: Buffer;
	mask: SkinMaskFrame;
}

function smoothSubject({
	samples,
	index,
}: {
	samples: Map<number, Subject>;
	index: number;
}) {
	const tracked: Subject[] = [];
	for (let i = 0; i < 6; i++) {
		const subject = samples.get(index - i);
		if (subject) tracked.push(subject);
	}
	if (!tracked.length) return;
	const mean = (key: keyof Subject) =>
		tracked.reduce((sum, s) => sum + s[key], 0) / tracked.length;
	return {
		x: mean("x"),
		y: mean("y"),
		height: mean("height"),
		anchor: mean("anchor"),
		fit: mean("fit"),
	};
}

export function breakoutMotion({
	width,
	height,
	script,
}: ScreenSize & { script: Buffer }) {
	const [retime, scale, translate] = readCurveSet({
		text: script.toString("utf8"),
		name: "AE",
		tracks: ["TimeScale", "Scale", "Translate"],
		iterations: 8,
		lastProbe: true,
	});
	const samples = new Map<number, Subject>();
	const captured = new Map<number, Capture>();
	let transform: ReturnType<typeof breakoutTransform> | undefined;
	let previous = -1;
	const unit = (v: number) => Math.max(0, Math.min(1, v));
	return ({
		seconds,
		input,
		pose,
		mask,
	}: {
		seconds: number;
		input: Uint8Array;
		pose: BodyPose | null;
		mask: SkinMaskFrame;
	}) => {
		const t = seekSeconds({ seconds }) % 3;
		const k = { seconds: t };
		const current = Math.round(t * 30);
		const target = Math.round(retime(k)[0] * 30);
		if (seconds < previous) {
			samples.clear();
			captured.clear();
			transform = undefined;
		}
		previous = seconds;
		const subject = breakoutSubject({ width, height, pose, mask });
		samples.set(current, subject);
		const averaged = smoothSubject({ samples, index: target });
		if (averaged || !transform) {
			transform = breakoutTransform({
				width,
				height,
				subject: averaged ?? subject,
				progress: unit(
					(scale(k)[0] - 78.6107897465604) /
						(155.048646823316 - 78.6107897465604)
				),
				pan: unit((translate(k)[0] - 1125) / (1916.99998474121 - 1125)),
			});
		}
		// The native grab slots are 30 Hz keys 50–65. Playback accepts the previous key on a miss.
		const grab = Math.max(50, current);
		const play = Math.max(50, Math.min(65, target));
		let kept = 0;
		for (let i = 65; i >= 50; i--) {
			if (!captured.has(i)) continue;
			if (i > grab || kept >= 6) captured.delete(i);
			else kept++;
		}
		if (grab <= 65) {
			const pixels =
				captured.get(grab)?.pixels ?? Buffer.allocUnsafe(input.length);
			pixels.set(input);
			captured.set(grab, {
				pixels,
				mask: { ...mask, bytes: Buffer.from(mask.bytes) },
			});
		}
		const hit = captured.get(play) ?? captured.get(play - 1);
		return {
			transform,
			hit: !!hit,
			held: hit && hit !== captured.get(grab) ? hit : undefined,
		};
	};
}
