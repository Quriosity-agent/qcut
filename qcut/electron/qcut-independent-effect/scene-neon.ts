import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { lumiPhase } from "./lumi-material.js";
import { tween } from "./scene-clock.js";
import { inlineMaterial, postMaterial } from "./scene-inline.js";
import { sceneSide } from "./scene-surface.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

function cosine({ t }: { t: number }) {
	return (1 - Math.cos(Math.PI * t)) / 2;
}
function decay({ t }: { t: number }) {
	return t === 1 ? 0 : 2 ** (-10 * t);
}
function back({ t }: { t: number }) {
	const p = t - 1;
	return 1 + p * p * (2.70158 * p + 1.70158);
}
function bounce({ t }: { t: number }) {
	const x = t * 2.75;
	if (x < 1) return x * x;
	if (x < 2) return (x - 1.5) ** 2 + 0.75;
	if (x < 2.5) return (x - 2.25) ** 2 + 0.9375;
	return (x - 2.625) ** 2 + 0.984375;
}
function outIn({ t, ease }: { t: number; ease: typeof back }) {
	return t < 0.5 ? 0.5 * ease({ t: t * 2 }) : 1 - 0.5 * ease({ t: 2 - 2 * t });
}
function hammer({ t }: { t: number }) {
	if (t < 0.35) return -0.25 * Math.sin((Math.PI * t) / 0.35);
	if (t < 0.6) return ((t - 0.35) / 0.25) ** 2;
	const k = (t - 0.6) / 0.4;
	return 1 - 0.06 * Math.exp(-5 * k) * Math.sin(k * 4 * Math.PI);
}
function phaseAt({ ms }: { ms: number }) {
	return ({ start, span }: { start: number; span: number }) =>
		tween({ ms, start, span });
}

export function neonAberration({ ms }: { ms: number }) {
	const at = phaseAt({ ms });
	const enter = cosine({ t: at({ start: 50, span: 1550 }) });
	const exit = cosine({ t: at({ start: 2200, span: 300 }) });
	const fade = enter * (1 - exit);
	const retreat = at({ start: 1900, span: 300 });
	const split =
		1 -
		decay({ t: at({ start: 1600, span: 300 }) }) -
		Math.sqrt(retreat * (2 - retreat));
	return [0.08 * fade * fade + 0.67 * split, 0.03 * fade * fade + 0.25 * split];
}

export function neonMotion({ ms, aspect }: { ms: number; aspect: number }) {
	const at = phaseAt({ ms });
	const spin = at({ start: 100, span: 1500 });
	const angle = cosine({ t: spin });
	const leave = at({ start: 1600, span: 600 });
	const opacity =
		cosine({ t: at({ start: 50, span: 50 }) }) * decay({ t: leave });
	const digit = ms <= 625 ? 3 : ms <= 1125 ? 2 : 1;
	const glitch =
		(1 - (1 - at({ start: 1600, span: 50 })) ** 3) *
		decay({ t: at({ start: 1650, span: 550 }) });
	const chroma =
		0.3 *
		((1 - at({ start: 1635, span: 415 })) ** 3 -
			(1 - at({ start: 1600, span: 35 })) ** 3);
	// Any positive remainder keeps particle bounce enabled after the last key.
	const burst =
		ms >= 1900
			? 0.82 * decay({ t: at({ start: 1900, span: 300 }) })
			: hammer({ t: at({ start: 1600, span: 180 }) }) -
				0.18 * outIn({ t: at({ start: 1780, span: 120 }), ease: bounce });
	const scale =
		1 +
		0.03 * back({ t: at({ start: 1600, span: 100 }) }) -
		0.04 * outIn({ t: at({ start: 1700, span: 120 }), ease: back }) +
		0.01 * cosine({ t: at({ start: 1820, span: 230 }) });
	const shift =
		0.18 * (1 - (1 - at({ start: 1600, span: 80 })) ** 3) -
		0.24 * outIn({ t: at({ start: 1680, span: 100 }), ease: back }) +
		0.06 * cosine({ t: at({ start: 1780, span: 270 }) });
	return [
		aspect,
		glitch,
		chroma,
		(1 - spin) * 0.8 + (1 - leave) * 0.2,
		-40 * angle,
		32 * angle,
		-24 * angle,
		opacity,
		digit,
		0.75 * spin,
		burst,
		scale,
		shift,
		0,
		0,
		0,
	];
}

const square = { width: sceneSide, height: sceneSide };
const vertex = `#version 410 core
out vec2 vUv;
uniform vec4 qNeon[4];
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 vec2 plane=(vUv-.5)*10.;
 gl_Position=vec4(plane*(2.0013144*qNeon[2].w)+vec2(2.0013144*qNeon[3].x,0.),0.,10.);
}`;
export function neonGraph({
	width,
	height,
	values,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "data">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 6)
		throw new Error("Incomplete neon countdown material.");
	const [scene, pass] = stages;
	const { source } = inlineMaterial({
		text: scene.toString("utf8"),
		replace: {
			ratio: "qNeon[0].x",
			u_glitchAmount: "qNeon[0].y",
			u_chromatic: "qNeon[0].z",
			u_blurStrength: "qNeon[0].w",
			u_ringRotationOuter: "qNeon[1].x",
			u_ringRotationMid: "qNeon[1].y",
			u_ringRotationInner: "qNeon[1].z",
			u_ringOpacityOuter: "qNeon[1].w",
			u_ringOpacityMid: "qNeon[1].w",
			u_ringOpacityInner: "qNeon[1].w",
			u_digitPhase: "qNeon[2].x",
			u_particleEmission: "qNeon[2].y",
			u_particleBurst: "qNeon[2].z",
		},
	});
	const speed = values[0] ?? 0.5;
	const time = ({ seconds }: FrameTime) => 3000 * lumiPhase({ seconds, speed });
	// JSSys has no source dimensions during setup. Subsequent seeks to zero
	// keep the clip aspect, even if the same timestamp is drawn twice.
	let first = true;
	const sample = (f: FrameTime) => {
		const aspect = first && f.seconds === 0 ? 1 : width / height;
		const result = neonMotion({ ms: time(f), aspect });
		first = false;
		return result;
	};
	const plane = graph.stage({
		...square,
		source: source.replace(
			"out vec4 pixel;",
			"out vec4 pixel;\nuniform vec4 qNeon[4];"
		),
		vertex,
		uniforms: {},
		inputs: { texture1: 0 },
		samples: [{ name: "qNeon", width: 4, count: 4, sample }],
	});
	graph.stage({
		...square,
		source: postMaterial({
			text: pass.toString("utf8"),
			names: ["offsetX", "offsetY"],
		}),
		inputs: { texture1: plane },
		uniforms: { ratio: 1, progress: 0.1 },
		sourceAlpha: true,
		clock: (f) => neonAberration({ ms: time(f) }),
	});
	compositeLastLayer({ graph });
	return graph;
}
export function openNeon(session: LayerSession) {
	return openLayerSession({ ...session, graph: neonGraph(session) });
}
