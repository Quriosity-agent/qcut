import { layerGraph, type FrameTime } from "./layer-composition.js";
import { referenceSize } from "./layer-blur.js";
import { contrastUniforms } from "./layer-contrast.js";
import { fragment, materialStages } from "./seek-graph.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";
import { ease } from "./seek-keyframes.js";

export function waterfallTiming({
	values,
	frameRate,
}: Pick<LayerSession, "values" | "frameRate">) {
	const [
		speed = Math.fround(0.581),
		intensity = 1,
		texture = 0.218,
		,
		,
		blur = 0.286,
	] = values;
	const rate = 0.3 + speed * 1.7;
	const span = ({ duration }: Pick<FrameTime, "duration">) =>
		Math.max(3, duration);
	const progress = ({
		seconds,
		duration,
	}: Pick<FrameTime, "seconds" | "duration">) =>
		Math.min(
			1,
			Math.max(0, (rate * Math.round(seconds * 1e6)) / 1e6 / span({ duration }))
		);
	const scale = (frame: FrameTime) => {
		const p = progress(frame);
		return (
			1 +
			0.3 *
				(0.1 + intensity * 0.9) *
				(1 -
					ease({
						segment: {
							x1: 0.148278655,
							y1: 0.213613862,
							x2: 0.66666667,
							y2: 1,
						},
						progress: p,
					}))
		);
	};
	const samples = (frame: FrameTime) => {
		const p = progress(frame),
			f = p * 60;
		const amount =
			f < 34
				? 30 +
					20 *
						ease({
							segment: { x1: 0.33333333, y1: 0, x2: 0.947772325, y2: 1 },
							progress: f / 34,
						})
				: 50 *
					(1 -
						ease({
							segment: { x1: 0.751166337, y1: 0, x2: 0.988461538, y2: 1 },
							progress: (f - 34) / 26,
						}));
		return [
			Math.max(0.01, amount * 2 * blur * Math.min(1, (p * span(frame)) / 0.2)),
			Math.max(0.01, amount),
		];
	};
	const wave = (frame: FrameTime) => {
		const f = progress(frame) * 60;
		return (
			(0.4 + 0.5 * texture) *
			(f < 34
				? 1
				: 1 -
					ease({
						segment: { x1: 0.33333333, y1: 0, x2: 0.694814226, y2: 1 },
						progress: (f - 34) / 26,
					}))
		);
	};
	// The decoder snaps near-integer clip positions within two Float32 epsilons.
	const clipIndex = (stamp: Pick<FrameTime, "seconds" | "duration">) =>
		Math.floor(Math.fround(progress(stamp) * 90 * (1 + 2 ** -22)));
	const video = (frame: FrameTime) => {
		const n = clipIndex(frame);
		// The shorter plate loses its decoder delay only when this timeline samples
		// frame zero at the wrap. Derive that crossing even on a backward seek.
		let delay = 1;
		if (n >= 80) {
			const boundary = (80 * span(frame) * frameRate) / (90 * rate);
			const near = Math.floor(boundary);
			const indexAt = ({ index }: { index: number }) =>
				clipIndex({ seconds: index / frameRate, duration: frame.duration });
			const before = indexAt({ index: near });
			const first = before >= 80 ? before : indexAt({ index: near + 1 });
			if (first === 80) delay = 0;
		}
		return [Math.max(0, (n % 80) - delay), Math.max(0, (n % 90) - 1)];
	};
	return { video, scale, samples, wave };
}

export function waterfallPlan({
	width,
	height,
	values,
	frameRate,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "frameRate" | "data">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 9) throw new Error("Incomplete waterfall materials.");
	const [transform, contrast, crop, x, y, dX, dY, refract, blend] = stages;
	const [, , , distortion = 0.431, range = 0.405] = values;
	const { scale, samples, wave, video } = waterfallTiming({
		values,
		frameRate,
	});
	const screen = screenParams({ width, height });
	const small = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const quarter = screenParams(small);
	const zoom = graph.stage({
		source: fragment({ bytes: transform }),
		vertex: `#version 410 core
uniform vec4 qClock;
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4((vUv*2.-1.)*qClock.x,0.,1.);
}`,
		inputs: { inputTex: 0 },
		uniforms: { alpha: 1, mirrorEdge: 0 },
		clock: (frame) => [scale(frame)],
	});
	const base = graph.stage({
		source: fragment({ bytes: contrast }),
		inputs: { u_inputTexture: zoom },
		uniforms: contrastUniforms({ intensity: 1, pivot: 0.43 }),
	});
	const copy = fragment({ bytes: crop });
	const mask = graph.stage({
		source: copy,
		inputs: { _MainTex: -2 },
		uniforms: { u_ScreenParams: screen },
	});
	function blur({
		axis,
		bytes,
		layer,
	}: {
		axis: "X" | "Y";
		bytes: Buffer;
		layer: number;
	}) {
		const step =
			referenceSize({ width, height }) / (axis === "X" ? width : height) / 1000;
		return graph.stage({
			source: fragment({
				bytes,
				replace: {
					["u_sample" + axis]: "qClock.x",
					["u_causticsSample" + axis]: "qClock.y",
					["u_sigma" + axis]: "qClock.z",
					["u_causticsSigma" + axis]: "qClock.w",
				},
			}),
			inputs: { u_inputTexture: layer, u_maskTexture: mask },
			uniforms: {
				["u_step" + axis]: step,
				u_inverseGammaCorrection: 1,
				u_gamma: 2.2,
				u_borderType: 0,
				u_blurAlpha: 1,
			},
			clock: (frame) => {
				const [radius, caustics] = samples(frame);
				return [
					radius,
					caustics,
					(radius * step) / 2.5,
					(caustics * step) / 2.5,
				];
			},
		});
	}
	const horizontal = blur({ axis: "X", bytes: x, layer: base });
	const soft = blur({ axis: "Y", bytes: y, layer: horizontal });
	// The red-channel height field is packed into RGBA before the second blur.
	let depth = graph.stage({
		...small,
		source: copy,
		inputs: { _MainTex: -1 },
		uniforms: { u_ScreenParams: quarter },
	});
	for (const bytes of [dX, dY]) {
		depth = graph.stage({
			...small,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: depth },
			uniforms: {
				u_ScreenParams: quarter,
				blurSize: 0.18 + 0.7 * (0.15 + 0.6 * distortion),
			},
		});
	}
	const displaced = graph.stage({
		source: fragment({ bytes: refract, replace: { waveIns: "qClock.x" } }),
		inputs: { sdfImageTexture: depth, inputImageTexture: soft },
		uniforms: { u_ScreenParams: screen, stepIns: 5 + 25 * range },
		clock: (frame) => [wave(frame)],
	});
	graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { albedoTex: soft, maskTex: mask, sourceTex: displaced },
		uniforms: { maskIntensity: 1 },
	});
	compositeLastLayer({ graph });
	return { graph, video };
}

export function openWaterfall(session: LayerSession) {
	return openLayerSession({ ...session, ...waterfallPlan(session) });
}
