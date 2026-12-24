import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import {
	SEEK_RECORDER_PRESETS,
	type RecorderKind,
} from "./seek-recorder-presets.js";
import { sourceOverStage } from "./source-composite.js";

export function isRecorder(kind: string): kind is RecorderKind {
	return SEEK_RECORDER_PRESETS.some((p) => p.kind === kind);
}

const layouts = [
	[1, -204, -414],
	[0.75, -195, -434],
	[1.3333, -190, -410],
	[0.5625, -210, -438],
	[1.77777, -270, -410],
	[2.11111, -310, -400],
	[0.47368421, -216, -446],
] as const;

export function recorderSettings({
	kind,
	width,
	height,
	values,
}: Pick<LayerSession, "values" | "width" | "height"> & { kind: RecorderKind }) {
	const [filter = 1, intensity] = values;
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((value) => value !== undefined && !(value >= 0 && value <= 1))
	)
		throw new RangeError("Invalid recorder settings.");
	const delta = layouts.map(([aspect]) => Math.abs(width / height - aspect));
	const layout = delta.indexOf(Math.min(...delta));
	const [, x, y] = layouts[layout];
	const initial = kind === "film-memory" && intensity === undefined;
	const side = Math.max(width, height);
	const nominal = 440 * (2 - (intensity ?? 1));
	const zoom =
		((side > 1000 ? ((side * nominal) / 1000) * 1.1 : nominal) / side) * 1.25;
	// Without an intensity event, the original material retains a portrait buffer and a separate sampling grid.
	const target = initial
		? { width: 412, height: 550 }
		: {
				width: Math.max(1, Math.trunc(width * zoom)),
				height: Math.max(1, Math.trunc(height * zoom)),
			};
	const grid = initial
		? { imageWidth: 720, imageHeight: 1280 }
		: { imageWidth: target.width, imageHeight: target.height };
	return {
		filter,
		initial,
		target,
		grid,
		overlay: -4 - layout,
		position: [x / 1000, y / 1000, 0, 0],
	};
}

export function recorderClock({
	seconds,
	initial,
}: {
	seconds: number;
	initial: boolean;
}) {
	const time = Math.round(seconds * 1e6) / 1e6;
	return [
		(time / 30) % 1,
		time % 1 < 0.5 ? 1 : 0,
		initial && time === 0 ? 1.5 : 3.5,
	];
}

export function openRecorder({
	kind,
	...session
}: LayerSession & { kind: RecorderKind }) {
	const { width, height, values } = session;
	const { filter, initial, grid, target, overlay, position } = recorderSettings(
		{ kind, width, height, values }
	);
	const [vertical, horizontal, smooth, detail, grain, grade, frame, indicator] =
		materialStages(session);
	function blurPass({
		bytes,
		input,
		step,
		radius,
	}: {
		bytes: Buffer;
		input: number;
		step: number[];
		radius: number;
	}): Stage {
		return {
			...target,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: input },
			uniforms: { ...grid, blurStep: step, blurRadius: radius },
		};
	}
	const passes: Stage[] = [
		blurPass({ bytes: vertical, input: 0, step: [0, 0.07], radius: 15 }),
		blurPass({ bytes: horizontal, input: 1, step: [0.07, 0], radius: 15 }),
		blurPass({ bytes: smooth, input: 2, step: [0.3, 0], radius: 5 }),
		{
			source: fragment({ bytes: detail, replace: { sharpness: "qClock.z" } }),
			inputs: { inputImageTexture: 3, firstBlurTexture: 2, srcTexture: 0 },
			uniforms: { ...grid, blurStep: [0, 0.3], blurRadius: 5, uniAlpha: 0 },
		},
		// Grain writes the reduced render target consumed by grading, bypassing the color-shift branch.
		{
			...target,
			source: fragment({ bytes: grain, replace: { iTime: "qClock.x" } }),
			inputs: { inputImageTexture: 4, blurTexture: -2, originTex: 0 },
			uniforms: { orientation: 0, speed: 1, blurTexAlpha: filter },
		},
		{
			source: fragment({ bytes: grade }),
			inputs: { inputImageTexture: 5, inputImageTexture2: -1 },
			uniforms: {
				uniAlpha: Math.fround(0.7) * filter,
				kuangThickness: [0.03, 0.03],
			},
		},
		{
			source: fragment({ bytes: frame }),
			inputs: { mainTexture: 6, filterTexture: overlay, originTex: 0 },
			uniforms: { uniAlpha: 1 },
		},
		{
			source: fragment({
				bytes: indicator,
				replace: { reddotAlpha: "qClock.y" },
			}),
			inputs: { mainTexture: 7, reddotTex: -3, originInput: 0 },
			uniforms: {
				screenSize: [width, height],
				reddotAttr: position,
				reddotTexSize: [36, 35],
			},
			sourceAlpha: true,
		},
	];
	passes.push(sourceOverStage({ layer: passes.length }));
	return openGraphSession({
		...session,
		passes,
		clock: ({ seconds }) => recorderClock({ seconds, initial }),
		premultiply: { name: "*", rounding: "byte" },
	});
}
