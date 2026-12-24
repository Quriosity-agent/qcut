import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { lumiPhase, lumiUniforms } from "./lumi-material.js";
import { tween } from "./scene-clock.js";
import { inlineMaterial, postMaterial } from "./scene-inline.js";
import { sceneSide } from "./scene-surface.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { SCENE_LAYERS_PRESETS } from "./scene-layers-presets.js";
export type SceneLayersKind = (typeof SCENE_LAYERS_PRESETS)[number]["kind"];
export function isSceneLayers(kind: string): kind is SceneLayersKind {
	return SCENE_LAYERS_PRESETS.some((p) => p.kind === kind);
}
function plane({ depth = 10 }: { depth?: number } = {}) {
	return {
		width: sceneSide,
		height: sceneSide,
		vertex: `#version 410 core
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4((vUv-.5)*10.*2.0013144,0.,${depth.toFixed(3)});
}`,
	};
}
export function flickerClock({ ms }: { ms: number }) {
	const enter = tween({ ms, start: 50, span: 350 }),
		leave = tween({ ms, start: 2600, span: 350 });
	const mid = tween({ ms, start: 400, span: 2200 });
	const k =
		leave > 0
			? 1 - Math.sqrt(leave * (2 - leave))
			: 0.5 - 0.5 * Math.cos(Math.PI * enter);
	const p =
		mid === 0 || mid === 1
			? mid
			: mid < 0.5
				? 2 ** (20 * mid - 11)
				: 1 - 2 ** (9 - 20 * mid);
	return [k * (0.1 + 0.8 * p), 0.16 * k, 18 * k, 1 + 0.03 * k, k];
}
export function rippleClock({
	ms,
	index,
	aspect,
}: {
	ms: number;
	index: number;
	aspect: number;
}) {
	// Both circular masks retain the authored initial radius during their delay.
	const start = index * 200;
	const position = tween({ ms, start, span: 2400 });
	return [
		ms <= 10 ? 0.00208 : ms * 0.001,
		position ? 1.5 * Math.sin(Math.PI * 0.5 * position) : 0.00200276473,
		aspect,
	];
}
function ripple({
	graph,
	text,
	phase,
	aspect,
}: {
	graph: LayerGraph;
	text: string;
	phase: (f: { seconds: number }) => number;
	aspect: number;
}) {
	let layer = graph.stage({
		...plane(),
		...inlineMaterial({ text }),
		inputs: { uTex: 0 },
	});
	for (const index of [1, 2]) {
		const { source, uniforms } = inlineMaterial({
			text,
			index,
			replace: {
				uTime: "qClock.x",
				uMaskRadius: "qClock.y",
				ratio: "qClock.z",
			},
		});
		// Source-alpha blending applies to coverage as well as RGB.
		const mix =
			source.replace(/void\s+main\s*\(\s*\)/, "void reveal()") +
			`
uniform sampler2D backdrop;
void main(){
 reveal();
 vec4 old=texelFetch(backdrop,ivec2(gl_FragCoord.xy),0);
 pixel=mix(old,pixel,pixel.a);
}`;
		layer = graph.stage({
			...plane({ depth: 10 - 0.01 * index }),
			source: mix,
			uniforms,
			inputs: { uTex: 0, backdrop: layer },
			clock: (f) =>
				rippleClock({
					ms: phase(f) * 3000,
					index,
					aspect: f.seconds === 0 ? 1 : aspect,
				}),
		});
	}
}
export function openSceneLayers(
	session: LayerSession & { kind: SceneLayersKind }
) {
	const { kind, values, width, height } = session;
	const graph = layerGraph(session);
	const [bytes, pass, scene] = materialStages(session);
	const text = (kind === "flicker-duo" ? scene : bytes).toString("utf8");
	const phase = ({ seconds }: { seconds: number }) =>
		lumiPhase({ seconds, speed: values[0] ?? 0.5 });
	// The initial uniform is square. Later loops retain the decoded frame aspect.
	const aspect = width / height;
	if (kind === "sweep-cross") {
		graph.stage({
			...plane(),
			...inlineMaterial({
				text,
				replace: { u_time: "qClock.x", u_ratio: "qClock.y" },
			}),
			inputs: { u_texture: 0 },
			sourceAlpha: true,
			clock: (f) => {
				const ms = phase(f) * 1000;
				return [
					tween({ ms, start: 50, span: 900 }),
					f.seconds === 0 ? 1 : aspect,
				];
			},
		});
	} else if (kind === "ripple-reveal") ripple({ graph, text, phase, aspect });
	else {
		const main = graph.stage({
			...plane(),
			...inlineMaterial({ text, replace: { u_progress: "qClock.x" } }),
			inputs: { texture1: 0 },
			clock: (f) => [tween({ ms: phase(f) * 3000, start: 50, span: 2900 })],
		});
		const source = postMaterial({
			text: bytes.toString("utf8"),
			names: ["progress", "globalAmp", "randFreq", "brightness", "u_Intensity"],
		});
		graph.stage({
			width: sceneSide,
			height: sceneSide,
			source,
			uniforms: lumiUniforms({ text: pass.toString("utf8") }),
			inputs: { texture1: main },
			sourceAlpha: true,
			clock: (f) => flickerClock({ ms: phase(f) * 3000 }),
		});
	}
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
