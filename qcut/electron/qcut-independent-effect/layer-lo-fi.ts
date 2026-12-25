import { orbitLens } from "./layer-orbit.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { streamIndex } from "./seek-stream.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";

export function loFiPlan({
	width,
	height,
	data,
	values,
}: Pick<LayerSession, "width" | "height" | "data" | "values">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 15) throw new Error("Incomplete lo-fi materials.");
	const [blend, gx, gy, kernel, sharp, split] = stages;
	const [matte, lut, grain] = stages.slice(12);
	// The material keeps its own defaults until each slider receives an event.
	const [luminance = 0.2, , color = 0, filter = 1, blur, sharpen = 0.03] =
		values;
	const mixSource = fragment({ bytes: blend });
	function mix({
		base,
		layer,
		mode = 0,
	}: {
		base: number;
		layer: number;
		mode?: number;
	}) {
		return graph.stage({
			source: mixSource,
			sourceAlpha: true,
			inputs: { u_BaseTexure: base, u_SourceTexture: layer },
			uniforms: { u_NeedBlend: 1, u_BlendMode: mode },
		});
	}
	const softness = blur ?? 1;
	const screen = screenParams({ width, height });
	const {
		aspect,
		depth,
		rayScale: [rx, ry],
	} = orbitLens({ width, height });
	function place({ scale, layer }: { scale: number; layer: number }) {
		const f = Math.fround;
		const factor = f(f(100 * scale) / 100);
		return graph.stage({
			vertex: `#version 410 core
uniform vec4 qClock;
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4((vUv*2.-1.)*qClock.xy,0.,qClock.z);
}`,
			source: layerShader({
				body: "uniform sampler2D layer;void main(){pixel=texture(layer,vUv);}",
			}),
			uniforms: {},
			inputs: { layer },
			clock: () => [f(factor * f(aspect)) / rx, factor / ry, depth],
		});
	}
	function reduce({ scale }: { scale: number }) {
		const low = place({ layer: 0, scale });
		return place({ layer: low, scale: 1 / scale });
	}
	const base = mix({
		base: reduce({ scale: 1 - 0.5 * softness }),
		layer: reduce({ scale: 1 - 0.9 * softness }),
		mode: 11,
	});
	let haze = base;
	for (const [angle, bytes] of [
		[0, gx],
		[90, gy],
	] as const)
		haze = graph.stage({
			source: fragment({ bytes }),
			inputs: { u_InputTex: haze },
			uniforms: {
				u_ScreenParams: screen,
				u_Angle: angle,
				u_Steps: 1,
				u_Sample: Math.floor((blur ?? 0) * 7),
				u_ExpandFlag: 0,
			},
		});
	const spread = graph.stage({
		source: fragment({ bytes: kernel }),
		inputs: { inputImageTexture: haze },
		uniforms: { inputWidth: width, inputHeight: height },
	});
	const high = graph.stage({
		source: fragment({ bytes: sharp }),
		inputs: { inputImageTexture1: haze, inputImageTexture2: spread },
		uniforms: { strength: sharpen * 10, inputScale: 1 },
	});
	const offset = graph.stage({
		source: fragment({ bytes: split }),
		inputs: { inputImageTexture: high },
		uniforms: { offset_x: -0.004, offset_y: 0 },
	});
	const processed = mix({ base, layer: offset });
	const w = Math.min(width, 360);
	const lit = splitChannelGlow({
		plan: { graph, width, height },
		layer: processed,
		materials: stages.slice(6, 12),
		brightness: () => luminance * 10,
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		spread: 0.022,
		threshold: 0.55,
		mirror: true,
	});
	const last = graph.passes[lit - 1];
	last.inputs.oriTexture = 0;
	last.inputs.colorTexture = -1;
	last.uniforms.colorIntensity = color;
	const masked = graph.stage({
		source: fragment({ bytes: matte }),
		inputs: { u_InputTexture: lit, u_MaskTexture: 0 },
		uniforms: { u_MatteMode: 3 },
	});
	const shaded = mix({ base: processed, layer: masked });
	const graded = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { inputImageTexture: shaded, filter_bg: -2 },
		uniforms: { uniAlpha: filter, flipY: 0 },
	});
	const toned = mix({ base: shaded, layer: graded });
	// Grain.onUpdate overwrites the noise event with intensity 2 / 10 before every draw.
	const texture = graph.stage({
		source: fragment({ bytes: grain }),
		inputs: { _MainTex: -3, u_InputTexture: toned, oriTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_combine: 3,
			u_intensity: 0.2,
			u_intensityR: 0.5,
			u_intensityG: 0.59,
			u_intensityB: 1,
			u_borderWidth: 0,
			u_center: [0.5, 0.5],
			u_size: [1.64907, 1.06741],
			u_radius: 0,
			u_smoothing: 0,
			u_borderColor: [1, 1, 1],
		},
	});
	// The last source-alpha draw targets the uncleared grade buffer.
	graph.stage({
		source:
			mixSource.replace("void main()", "void shade()") +
			`
uniform sampler2D grade;
void main(){
 shade();
 pixel=mix(texture(grade,vUv),pixel,pixel.a);
}`,
		inputs: { u_BaseTexure: shaded, u_SourceTexture: texture, grade: toned },
		uniforms: { u_NeedBlend: 1, u_BlendMode: 0 },
	});

	compositeLastLayer({ graph });
	const images = ({ seconds }: FrameTime) => [
		streamIndex({ seconds, fps: 30, frames: 8 }),
	];
	return { graph, images };
}
export function openLoFi(session: LayerSession) {
	return openLayerSession({ ...session, ...loFiPlan(session) });
}
