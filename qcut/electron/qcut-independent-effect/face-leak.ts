import type { FaceLensOptions } from "./face-lens.js";
import type { FACE_LEAK } from "./face-leak-presets.js";
import { leakMotion } from "./face-leak-motion.js";
import { animatedLut } from "./layer-animated-lut.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { kineticGlow } from "./layer-kinetic.js";
import { barrelCoefficients } from "./lens-polynomial.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function leakCamera({
	width,
	height,
	values,
	profile,
	script,
	shaders,
	readFocus,
}: Omit<FaceLensOptions, "profile" | "frameRate"> & {
	profile: (typeof FACE_LEAK)[number];
}) {
	const graph = layerGraph({ width, height });
	const read = leakMotion({ width, height, values, script, readFocus });
	const size = { width: width * 2, height: height * 2 };
	const k = 1080 / Math.min(width, height);
	const narrow = graph.during({
		visible: (f) => !read(f).late,
		render: () => {
			const graded = animatedLut({
				graph,
				bytes: shaders[0],
				profile,
				frame: (f) => read(f).frame,
				last: 57,
				layer: 0,
				intensity: values[4] ?? 0,
			});
			const source = fragment({
				bytes: shaders[1],
				replace: {
					u_directionPoiint2: "qClock.xy",
					u_directionPoiint1: "qClock.zw",
					u_width: "qExtra.x",
					u_blurWidth: "qExtra.y",
					u_height: "qExtra.z",
					u_opacity0: "qExtra.w",
				},
			}).replace(
				"#define v_Muv vUv",
				"uniform vec4 qShift[1];\n#define v_Muv (vUv+qShift[0].xy)"
			);
			return graph.stage({
				source,
				inputs: { u_inputTex: graded },
				uniforms: { u_screenSize: [width * k, height * k] },
				clock: (f) => read(f).mask,
				samples: [
					{
						name: "qShift",
						width: 4,
						count: 1,
						sample: (f) => [...read(f).shift, 0, 0],
					},
				],
			});
		},
	});
	const pulse = graph.during({
		visible: (f) => read(f).late,
		render: () => {
			const smear = graph.stage({
				...size,
				source: fragment({
					bytes: shaders[2],
					replace: { u_opacity0: "qClock.w" },
				})
					.replace("#define v_uv vUv", "#define v_uv (vUv*2.-.5-qClock.xy)")
					.replace(
						"#define v_moveUv vUv",
						"#define v_moveUv ((vUv*2.-1.-qClock.xy)/qClock.z+.5)"
					),
				inputs: { u_inputTex: 0 },
				uniforms: {},
				clock: (f) => {
					const { moveX, moveY, scale, opacity } = read(f);
					return [moveX, moveY, scale, opacity];
				},
			});
			const distorted = graph.stage({
				...size,
				source: fragment({
					bytes: shaders[3],
					replace: { u_distortParam1: "qClock.x", u_distortParam2: "qClock.y" },
				}),
				inputs: { u_inputTexture: smear },
				uniforms: {
					u_center: [0.5, 0.5],
					u_fovXScale: 1,
					u_fovYScale: height / width,
					u_inverseLensDistortion: 0,
					u_fillBorders: 1,
				},
				clock: (f) => barrelCoefficients({ turn: read(f).turn }),
			});
			// Keep the doubled viewport for identical sample centers. The crop only reads
			// the middle half plus a bilinear footprint, including on odd dimensions.
			const fxaa = fragment({ bytes: shaders[4] }).replace(
				/void\s+main\s*\(\s*\)\s*\{/,
				`void main(){
 if(any(greaterThan(abs(vUv-.5),vec2(.25)+2./u_ScreenParams.xy))){pixel=vec4(0.);return;}
`
			);
			const smooth = graph.stage({
				...size,
				source: fxaa,
				inputs: { u_inputTexture: distorted },
				uniforms: { u_ScreenParams: screenParams(size) },
			});
			const centered = graph.stage({
				source: fragment({ bytes: shaders[5] }).replace(
					"#define v_uv vUv",
					"#define v_uv (vUv*.5+.25)"
				),
				inputs: { u_inputTex: smooth },
				uniforms: {},
			});
			return kineticGlow({
				graph,
				width,
				height,
				layer: centered,
				stages: shaders.slice(6),
				quality: 0.2,
				radius: 100,
				threshold: (f) => read(f).threshold,
				intensity: (f) => read(f).brightness,
			});
		},
	});
	graph.stage({
		source: layerShader({
			body: `
uniform sampler2D strip, flare;
void main(){pixel=qClock.x>0.?texture(flare,vUv):texture(strip,vUv);}`,
		}),
		inputs: { strip: narrow, flare: pulse },
		uniforms: {},
		clock: (f) => [Number(read(f).late)],
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds, duration }: { seconds: number; duration: number }) => {
			read({ seconds, duration, time: seconds });
		},
	};
}
