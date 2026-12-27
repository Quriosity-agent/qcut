import { hostTimestamp } from "./effect-clock.js";
import { topDownQuad } from "./source-composite.js";
import { spriteStream, type StrokeOptions } from "./contour-sprites.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { pencilReader } from "./matte-pencil.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

// The composition trims ten microseconds per loop. The noise seed stays on the untrimmed clock.
export function pencilTime({ seconds }: { seconds: number }) {
	return (Math.round(seconds * 1e6) % 1_999_990) / 1e6;
}

export function pencilSeed({ seconds }: { seconds: number }) {
	// At whole periods the host double can land just below a multiple of 100.
	return (hostTimestamp({ seconds }) * 1000) % 100;
}

export function pencilGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	script,
	shaders,
}: StrokeOptions & { script: Buffer }) {
	if (shaders.length !== 4) throw new RangeError("Incomplete pencil material.");
	const graph = layerGraph({ width, height });
	const read = pencilReader({ width: maskWidth, height: maskHeight });
	const track = layerAnimation({ animation: script });
	const end = track({ name: "LumiMatting_49-effect0#endY#number" });
	const grow = track({ name: "LumiMatting_374-effect0#dilateWidth#number" });
	const zoom = track({ name: "LumiLayer_369-trs-blend#scale#vector" });

	const data = spriteStream({
		capacity: 32768,
		stride: 4,
		vertexBody: `
 if(sprite<int(qClock.y))return;
 int i=(sprite+1)*4;
 vec4 nextPair=vec4(readValue(i),readValue(i+1),readValue(i+2),readValue(i+3));
 vec4 pair=mix(data,nextPair,coord.x);
 gl_Position=vec4(mix(pair.xy,pair.zw,coord.y),0.,1.);
 vUv=vec2(coord.y*2.-1.);`,
	});
	let counts = { inner: 0, outer: 0 };
	const source = fragment({ bytes: shaders[0] }).replace(
		"varying float dist;",
		"#define dist 1.0\n"
	);
	const line = ({ outer }: { outer: boolean }) =>
		graph.stage({
			geometry: data.geometry,
			depthClear: "particles",
			vertex: data.vertex,
			source,
			inputs: { positions: -2 },
			uniforms: { u_lineType: 1 },
			clock: () =>
				outer
					? [counts.inner + 1 + counts.outer, counts.inner + 1]
					: [counts.inner],
		});
	const paint = ({ outer }: { outer: boolean }) =>
		graph.during({
			visible: () => (outer ? counts.outer > 0 : counts.inner > 0),
			render: () =>
				graph.stage({
					source: layerShader({
						body: `
 uniform sampler2D stroke,crayon;
 void main(){
  float coverage=texture(stroke,vUv).r*texture(crayon,vec2(vUv.x,1.-vUv.y)).a;
  pixel=coverage*${outer ? "vec4(1.,.794336,.383007,1.)" : "vec4(1.)"};
 }`,
					}),
					inputs: { stroke: line({ outer }), crayon: -3 },
					uniforms: {},
				}),
		});
	const ink = graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D base,inner,outer;
 void main(){
  vec4 original=texture(base,vUv);
  vec3 white=mix(original.rgb,vec3(1.),texture(inner,vUv).r);
  vec4 gold=texture(outer,(vUv-.5)/qClock.x+.5);
  pixel=vec4(white*(1.-gold.a)+gold.rgb,original.a);
 }`,
		}),
		inputs: {
			base: 0,
			inner: paint({ outer: false }),
			outer: paint({ outer: true }),
		},
		uniforms: {},
		clock: ({ seconds }) => [zoom({ time: pencilTime({ seconds }) }) * 0.01],
	});
	const grain = graph.stage({
		vertex: topDownQuad,
		source: fragment({ bytes: shaders[1], replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: ink },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_Brightness: 0,
			u_Contrast: 0.94,
			u_combine: 0,
			u_intensity: 0.05,
			u_intensityR: 1,
			u_intensityG: 1,
			u_intensityB: 1,
		},
		clock: ({ seconds }) => [pencilSeed({ seconds })],
	});
	const color = graph.stage({
		source: fragment({ bytes: shaders[2] }).replace(
			"#define v_uv vUv",
			"#define v_uv vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { u_inputTexture: grain },
		uniforms: {
			u_redVec3: [1.00735521, 0.0107303653, 0.00184148795],
			u_greenVec3: [-0.000520511589, 0.997588217, 0.000586701208],
			u_blueVec3: [-0.000780046103, -0.00282423804, 0.968871236],
		},
	});
	graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_inputTexture: color },
		uniforms: { u_highlightParam: 1, u_shadowParam: 1.074436 },
	});
	return {
		...graph,
		data,
		update({ seconds, bytes }: { seconds: number; bytes: Uint8Array }) {
			const time = pencilTime({ seconds });
			counts = read({
				bytes,
				slots: data.slots,
				progress: end({ time }),
				spread: time >= 1.2 ? grow({ time }) : undefined,
			});
		},
	};
}
