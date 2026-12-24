import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { materialStages, fragment } from "./seek-graph.js";
import { camcorderLowPass } from "./seek-camcorder.js";
import { screenParams } from "./seek-edge-pass.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_GRAIN_PRESETS } from "./seek-grain-presets.js";
export type GrainKind = (typeof SEEK_GRAIN_PRESETS)[number]["kind"];
export function isGrain(kind: string): kind is GrainKind {
	return SEEK_GRAIN_PRESETS.some((p) => p.kind === kind);
}
export function grainControls({
	values,
	width,
	height,
}: Pick<LayerSession, "values" | "width" | "height">) {
	const [filter, noise = 17.5, size = 0, intensity, speed] = values;
	// Startup material values are different from explicit slider events.
	const strength =
		intensity === undefined
			? 1.3125
			: intensity * (width < height ? 1.875 : 1.125);
	return {
		filter: filter ?? 1,
		overlay: filter === undefined ? 1 : filter * 0.6,
		grain: noise,
		scale: 1 + size * 2,
		intensity: intensity ?? 1,
		strength,
		frequency: speed === undefined ? 1 : 3 + 27 * speed,
		warp: intensity === undefined ? 1 : intensity * 1.2,
		blurX: intensity === undefined ? 3.9 : intensity * 0.48,
		blurY: intensity === undefined ? 3.3 : intensity * 0.48,
		step: intensity === undefined ? 2 : intensity * 2.4,
		sharpness: intensity === undefined ? 4 : intensity * 3.6,
	};
}
export function grainClock({ frequency }: { frequency: number }) {
	// Hold the timestamp of the first draw in a grain interval, including after seeks.
	let tick = -1;
	let held = 0;
	return ({ seconds }: { seconds: number }) => {
		const time = (Math.round(seconds * 1e6) / 1e6) % 10;
		const next = Math.floor(time * frequency);
		if (next !== tick) {
			tick = next;
			held = time;
		}
		return [held];
	};
}
type Plan = {
	graph: LayerGraph;
	width: number;
	height: number;
	stages: Buffer[];
	params: ReturnType<typeof grainControls>;
};
function sharpen({ graph, width, height, stages, params }: Plan) {
	// The highlight pass retains its portrait target at every input aspect.
	const fixed = { width: 720, height: 1280 };
	const working = {
		width: Math.floor((440 * width) / Math.min(width, height)),
		height: Math.floor((440 * height) / Math.min(width, height)),
	};
	const pass = ({ index }: { index: number }) =>
		fragment({ bytes: stages[index] });
	const target = {
		imageWidth: working.width,
		imageHeight: working.height,
		blurRadius: 0,
		m_resolution_scale: 1,
	};
	// The two bypass passes use a disabled pixel grid and a zero-width border.
	const half = graph.stage({
		...working,
		source: pass({ index: 5 }),
		inputs: { inputImageTexture: 0 },
		uniforms: { ...target, blurStep: [0.6, 0] },
	});
	const detail = graph.stage({
		...fixed,
		source: pass({ index: 6 }),
		inputs: { inputImageTexture: half },
		uniforms: {
			imageWidth: fixed.width,
			imageHeight: fixed.height,
			blurRadius: 0,
			blurStep: [0, 0.1],
			m_resolution_scale: 1,
		},
	});
	const sharp = graph.stage({
		source: pass({ index: 7 }),
		inputs: { inputImageTexture: half, firstBlurTexture: detail },
		uniforms: { ...target, blurStep: [0, 1], sharpness: 0.6 },
	});
	const tone = graph.stage({
		source: pass({ index: 8 }),
		inputs: { inputImageTexture: sharp, inputImageTexture2: -1 },
		uniforms: { uniAlpha: -0.1 },
	});
	const base = graph.stage({
		source: pass({ index: 10 }),
		inputs: { inputImageTexture: tone, oriTexture: 0 },
		uniforms: { ins: params.intensity, flagFloat: 0 },
	});
	const light = graph.stage({
		...fixed,
		source: pass({ index: 11 }),
		inputs: { inputImageTexture: base },
		uniforms: {},
	});
	const low = graph.stage({
		...fixed,
		source: pass({ index: 12 }),
		inputs: { inputImageTexture: light },
		uniforms: { inputWidth: fixed.width, inputHeight: fixed.height },
	});
	return graph.stage({
		source: pass({ index: 13 }),
		inputs: {
			inputImageTexture1: light,
			inputImageTexture2: low,
			inputImageTexture3: base,
		},
		uniforms: { strength: params.strength, inputScale: 1 },
	});
}
export function openGrain(session: LayerSession & { kind: GrainKind }) {
	const { width, height } = session;
	const params = grainControls(session);
	const stages = materialStages(session);
	const graph = layerGraph({ width, height });
	const layer = camcorderLowPass({
		graph,
		width,
		height,
		layer: sharpen({ graph, width, height, stages, params }),
		materials: stages,
		blur: params.blurX,
		verticalBlur: params.blurY,
		step: params.step,
		sharpness: params.sharpness,
	});
	const scale = Math.min(1, 720 / Math.min(width, height)) * 0.99;
	const field = graph.stage({
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
		source: fragment({ bytes: stages[14], replace: { iTime: "qClock.x" } }),
		inputs: {},
		uniforms: {},
		clock: grainClock(params),
	});
	const screen = screenParams(session);
	const rgb = graph.stage({
		source: fragment({ bytes: stages[15] }),
		inputs: { inputImageTexture: layer },
		uniforms: { u_ScreenParams: screen, glithIns: params.warp },
	});
	const small = {
		width: Math.max(1, Math.floor(width * 0.45)),
		height: Math.max(1, Math.floor(height * 0.45)),
	};
	const softRgb = graph.stage({
		...small,
		source: fragment({ bytes: stages[16] }),
		inputs: { inputImageTexture: rgb },
		uniforms: { u_ScreenParams: screenParams(small), blurSize: params.warp },
	});
	const colored = graph.stage({
		source: fragment({ bytes: stages[17] }),
		inputs: { inputImageTexture: softRgb, oriTex: layer },
		uniforms: { u_ScreenParams: screen, blurSize: params.warp },
	});
	graph.stage({
		sourceAlpha: true,
		...pairedShaders({ fragment: stages[18], vertex: stages[19] }),
		inputs: {
			inputImageTexture: colored,
			_2blackTex: -2,
			_3gTex: -3,
			filter2: -4,
			_4Tex: -5,
			noiseTex: field,
		},
		uniforms: {
			u_ScreenParams: screen,
			filterIns: params.filter,
			colIns: 0.15,
			texIns: params.overlay,
			noiseScale: params.scale,
			noiseIns: params.grain,
		},
	});
	compositeLastLayer({ graph });
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
