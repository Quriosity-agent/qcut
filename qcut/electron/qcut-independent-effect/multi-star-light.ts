import { fragment } from "./seek-graph.js";
import {
	layerShader,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { sample, type FlatLayer } from "./multi-flat-track.js";
const quarter = { width: 250, height: 250 };
const full = { width: 1000, height: 1000 };
const small = [250, 250, 1.004, 1.004];
const screen = [1000, 1000, 1.001, 1.001];
export function starLight({
	graph,
	shape,
	shaders,
	frame,
	atlas,
}: {
	graph: LayerGraph;
	shape: FlatLayer;
	shaders: readonly Buffer[];
	frame: (f: FrameTime) => number;
	atlas: number;
}) {
	const light = (f: FrameTime) => {
		const at = frame(f);
		const y = sample({ value: shape.ks.p, frame: at })[1];
		return [
			y - (456.506 - 454.426) * 0.48155,
			sample({ value: shape.ks.o, frame: at })[0] / 100,
		];
	};
	const blur = graph.during({
		visible: (f) => {
			const [center, alpha] = light(f);
			return alpha > 0 && Math.abs(center - 500) < 500 + 34.417 * 0.48155 * 0.5;
		},
		render: () => {
			const stripe = graph.stage({
				...full,
				inputs: {},
				uniforms: {},
				clock: light,
				source: layerShader({
					body: `
 void main(){pixel=vec4(float(abs(1000.-gl_FragCoord.y-qClock.x)<34.417*.48155*.5)*qClock.y);}
 `,
				}),
			});
			const noise = graph.stage({
				...quarter,
				inputs: {},
				uniforms: {
					u_Cycle: 300,
					u_ScreenParams: small,
					u_Offset: [0, 0],
					u_Rotate: 0,
					u_Scale: [3.28, 3.28],
					u_type: 0,
					u_Complexity: 1,
					u_Evolution: 0,
					u_SubImpact: 0.6,
					u_SubScale: 56,
					u_SubRotate: 0,
					u_SubOffset: [0, 0],
				},
				source: fragment({ bytes: shaders[5] }),
			});
			const twist = graph.stage({
				...full,
				inputs: { noiseTexture: noise, inputImageTexture: stripe },
				uniforms: {
					u_Brightness: 0,
					u_Contrast: 0.09,
					u_ScreenParams: screen,
					u_Scale: [3.28, 3.28],
					u_Range: 0.3,
					u_type: 0,
					u_fix_type: 0,
					motion_tile_type: 0,
				},
				source: fragment({ bytes: shaders[4] }),
			});
			let lens = graph.stage({
				...quarter,
				inputs: { u_inputTex: twist },
				uniforms: {},
				source: fragment({ bytes: shaders[1] }),
			});
			for (const stride of [0.2, 0.8])
				for (const angle of [0, 90]) {
					lens = graph.stage({
						...quarter,
						inputs: { u_inputTex: lens },
						uniforms: {
							u_stride: stride,
							u_angle: angle,
							u_ScreenParams: small,
							u_steps: 100,
						},
						source: fragment({ bytes: shaders[2] }),
					});
				}
			return graph.stage({
				...full,
				inputs: { u_lens: lens, u_inputTex: twist },
				uniforms: {
					u_rotateWarpDir: 101,
					u_amountRelX: 1,
					u_amountRelY: 1,
					u_wrapModeX: 2,
					u_wrapModeY: 2,
					u_blurAmount: Math.sqrt(60),
					u_blurInterval: 0.156,
					u_warpAmount: -1.90682983,
					u_ScreenParams: screen,
				},
				// With no lens gradient the blur repeats its center tap. Only elide exact zero to preserve accumulation rounding.
				source: fragment({ bytes: shaders[3] }).replace(
					/vec4\s+(\w+)\s*=\s*texture2D\(\s*_p0\s*,\s*_p1\s*\)\s*;/,
					"$&\nif(all(equal(_p2,vec2(0.)))&&all(equal($1,vec4(0.))))return $1;\n"
				),
			});
		},
	});
	return graph.stage({
		width: 1000,
		height: 2000,
		inputs: { atlas, blur },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D atlas,blur;
 void main(){pixel=texture(atlas,vUv)+.2*texture(blur,vec2(vUv.x,1.-vUv.y));}
 `,
		}),
	});
}
