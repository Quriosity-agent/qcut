import { openInterlace } from "./seek-interlace.js";
import { openNegativeTrail } from "./seek-negative-trail.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { faceMaskFragment, fragment, materialStages } from "./seek-graph.js";
import { faceGeometry } from "./tint-surface.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { SEEK_ANALOG_PRESETS } from "./seek-analog-presets.js";

// A bare CLI render uses the packaged 360px target. Sending the UI defaults selects 211px.
export function grainSettings({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	const [
		intensity = 0.65,
		speed = 1,
		size = 0.25,
		filter = 1,
		blur,
		sharpen = 0.1,
		noise = 0.6,
	] = values;
	const rate = speed * 60;
	return {
		intensity,
		filter,
		noise,
		strength: sharpen * 10,
		spread: blur === undefined ? [1.7, 1.6] : [2.5 * blur, 2 * blur],
		edge: Math.floor(720 / (1 + size * 4)),
		time: ({ seconds }: { seconds: number }) =>
			Math.floor((seekSeconds({ seconds }) % 10) * rate) / (rate + 0.001),
	};
}
export function colorGrainGraph({
	graph,
	width,
	height,
	shaders,
	values,
	coverage,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	coverage: number;
}) {
	const [, lights, x, y, noise, color, smooth, detail] = shaders;
	const settings = grainSettings({ values });
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const params = screenParams(half);
	const hot = graph.stage({
		...half,
		source: fragment({ bytes: lights }),
		inputs: { inputImageTexture: 0 },
		uniforms: {},
	});
	const h = graph.stage({
		...half,
		source: fragment({ bytes: x }),
		inputs: { inputImageTexture: hot },
		uniforms: {
			u_ScreenParams: params,
			angle: 0,
			blurSize: settings.spread[0],
		},
	});
	const graded = graph.stage({
		...half,
		source: fragment({ bytes: y }),
		inputs: {
			inputImageTexture: h,
			oriImageTexture: 0,
			faceTexture: coverage,
			myfilter: -2,
		},
		uniforms: {
			u_ScreenParams: params,
			angle: 0,
			blurSize: settings.spread[1],
			how: settings.filter,
		},
	});
	const grain = { width: settings.edge, height: settings.edge };
	const random = graph.stage({
		...grain,
		source: fragment({ bytes: noise, replace: { iTime: "qClock.x" } }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			rgins: settings.intensity,
			u_ScreenParams: screenParams(grain),
		},
		clock: (frame) => [settings.time(frame)],
	});
	const plate = graph.stage({
		...half,
		source: fragment({ bytes: color }),
		inputs: { noiseTex: random, inputImageTexture: graded },
		uniforms: {
			x_difSize: 1,
			y_difSize: 1,
			blendMode: 22,
			noiseIns: settings.noise,
			u_ScreenParams: params,
		},
	});
	const unit = Math.min(width, height) / 720;
	const blurred = graph.stage({
		...half,
		source: fragment({ bytes: smooth }),
		inputs: { inputImageTexture: plate },
		uniforms: {
			inputWidth: Math.trunc(width / unit),
			inputHeight: Math.trunc(height / unit),
		},
	});
	graph.stage({
		source: fragment({ bytes: detail }),
		inputs: { inputImageTexture1: plate, inputImageTexture2: blurred },
		uniforms: { strength: settings.strength, inputScale: 1 },
	});
}
export type AnalogKind = (typeof SEEK_ANALOG_PRESETS)[number]["kind"];
export function isAnalog(kind: string): kind is AnalogKind {
	return SEEK_ANALOG_PRESETS.some((p) => p.kind === kind);
}

// The grain scene keeps its authored 720 × 1280 mesh even when faces move.
const maskVertex = `#version 410 core
layout(location=0) in vec2 position;
layout(location=1) in vec2 uv;
out vec2 vUv;
void main(){
 gl_Position=vec4(position*vec2(2./720.,-2./1280.)+vec2(-1.,1.),0.,1.);
 vUv=uv;
}`;
export function openAnalog({
	kind,
	...session
}: LayerSession & { kind: AnalogKind }) {
	if (kind === "dv-fields") return openInterlace(session);
	if (kind === "negative-trail") return openNegativeTrail(session);
	const { width, height, values, data } = session;
	const graph = layerGraph({ width, height });
	const shaders = materialStages({ data });
	if (kind !== "fixed-color-noise" || shaders.length !== 9)
		throw new Error("Missing grain material.");
	const coverage = graph.stage({
		geometry: faceGeometry({ bytes: shaders[8], authored: true }),
		vertex: maskVertex,
		source: faceMaskFragment({ bytes: shaders[0] }),
		inputs: { sucaiImageTexture: -1 },
		uniforms: {},
		depthClear: "transparent-replace",
	});
	colorGrainGraph({ width, height, values, shaders, graph, coverage });
	return openLayerSession({ ...session, graph });
}
