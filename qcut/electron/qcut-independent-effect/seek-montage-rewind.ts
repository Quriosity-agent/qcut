import { fragment, historyStep, type Stage } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import type { MontageMaterial as Material } from "./seek-montage.js";
import { captureSize } from "./seek-retime.js";

export function rewind({
	values,
	shaders: [grab, offset, mix],
	width,
	height,
	frameRate,
}: Material) {
	const [speed = 1, chroma = 0.8, blur = 0.375] = values;
	const cycle = 15 + 21 * speed;
	const depth = Math.ceil((cycle * 1.35) / Math.PI);
	const target = captureSize({ width, height });
	const mid =
		Math.max(width, height) > 1080 ? target : { width: 720, height: 1280 };
	const save = {
		width: Math.max(1, mid.width >> 1),
		height: Math.max(1, mid.height >> 1),
	};
	const history = {
		frameRate,
		captures: [
			{ source: 1, depth, stride: 1, indexed: true },
			{ source: 5, depth: 1, stride: 1 },
		],
	};
	const passes: Stage[] = [
		{
			source: fragment({ bytes: grab }),
			inputs: { _MainTex: 0 },
			uniforms: {},
			...target,
		},
		{
			source: fragment({ bytes: grab }),
			inputs: {},
			uniforms: {},
			history: { _MainTex: { cache: 0, age: 1 } },
			...mid,
		},
		{
			source: fragment({ bytes: offset }),
			inputs: { u_inputTexture: 2 },
			uniforms: { u_offsetX: (chroma - 0.5) * 0.104, u_offsetY: 0 },
			...mid,
		},
		{
			source: fragment({ bytes: mix, replace: { u_mix: "qClock.x" } }),
			inputs: { u_tex1: 3 },
			uniforms: {},
			history: { u_tex0: { cache: 1, age: 1 } },
		},
		{
			source: fragment({ bytes: grab }),
			inputs: { _MainTex: 4 },
			uniforms: {},
			...save,
		},
		sourceOverStage({ layer: 4 }),
	];
	const step = historyStep({ frameRate });
	const records = new Map<number, number>();
	let lap = -1;
	let last = [0, 0, 0, 0];
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		const move = step({ seconds, duration });
		if (move === 1) return last;
		const raw = (Math.round(seconds * 1e6) / 1e6) * 30 + 0.01;
		const round = Math.floor(raw / cycle);
		if (!move || lap !== round) {
			records.clear();
			lap = round;
		}
		const frame = raw % cycle;
		const idx = Math.floor(frame) + 1,
			old = records.get(idx);
		const write =
			idx <= depth && (old === undefined || idx - frame <= idx - old) ? idx : 0;
		if (write) records.set(write, frame);
		const phase = frame / cycle;
		const angle = Math.PI * phase;
		const requested = Math.round(
			(Math.sin(angle) * (1.35 - 0.35 * Math.abs(Math.cos(angle))) * cycle) /
				Math.PI
		);
		let read = records.has(requested) ? requested : 0;
		for (let j = 1; !read && j <= 10; j++) {
			const previous = records.get(requested - j),
				next = records.get(requested + j);
			if (
				previous !== undefined &&
				(next === undefined ||
					Math.abs(frame - previous) < Math.abs(frame - next))
			)
				read = requested - j;
			else if (next !== undefined) read = requested + j;
		}
		const transition = Math.max(0, 1 - 3 * Math.min(phase, 1 - phase));
		const base = Math.max(0, (blur - 0.05) / 0.95);
		const pulse =
			blur < 0.05
				? 10 * blur
				: blur < 0.2875
					? 0.5 + (0.3 * (blur - 0.05)) / 0.2375
					: 0.8 + (0.2 * (blur - 0.2875)) / 0.7125;
		const amount = 0.8 * (base + (pulse - base) * transition);
		last = [
			!move || seconds < 1 / 30 ? 0 : 0.1 + 0.9 * (1 - amount) ** 3,
			0,
			write,
			read,
		];
		return last;
	};
	return { passes, history, clock };
}
