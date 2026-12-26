import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

export function traceEdge({
	graph,
	shaders,
	width,
	height,
	tint,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	tint: () => number[];
}) {
	const matte = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { inputTexture: -1 },
		uniforms: {},
	});
	function blur({ input, blurSize }: { input: number; blurSize: number }) {
		let stage = input;
		for (const index of [1, 2]) {
			const shader = fragment({ bytes: shaders[index] });
			const source =
				index === 2 && blurSize === 1.7
					? shader.replace(
							"#define texture2D texture",
							`
    vec4 nearestPixel(sampler2D tex,vec2 point){
     ivec2 size=textureSize(tex,0);
     return texelFetch(tex,clamp(ivec2(point*vec2(size)),ivec2(0),size-1),0);
    }
    #define texture2D nearestPixel`
						)
					: shader;
			stage = graph.stage({
				source,
				inputs: { inputImageTexture: stage },
				uniforms: { u_ScreenParams: [width, height], blurSize },
			});
		}
		return stage;
	}
	const soft = blur({ input: matte, blurSize: 1.7 });
	const line = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_oriTex: matte, u_bluredTex: soft },
		uniforms: {},
	});
	const edge = graph.stage({
		source: fragment({
			bytes: shaders[4],
			replace: { u_colorIndex: "qClock.x", u_color: "qClock.y" },
		}),
		inputs: { u_edgeTex: line, u_colorTex: -2 },
		uniforms: {},
		clock: tint,
	});
	return {
		u_MattingLineOriTex: edge,
		u_MattingLineBlurTex: blur({ input: edge, blurSize: 2 }),
	};
}

export function neonComposite({
	graph,
	bytes,
	inputs,
	clock,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	inputs: Record<string, number>;
	clock: () => number[];
}) {
	graph.stage({
		source: fragment({
			bytes,
			replace: {
				u_BloomIntensity1: "qClock.x",
				u_BloomIntensity: "qClock.y",
				u_appearuvx: "qClock.z",
				u_BloomState: "qClock.w",
			},
		}),
		inputs,
		uniforms: {
			u_SoulOutScale: 1.5,
			u_SoulOutMix: 0.41,
			u_UseSoulOut: 0,
			u_colorFlag: 0,
			u_Intensity: 1,
			u_appearuvy: 1,
			brightness: 1,
			scale: 1,
			shakeUV: [0, 0],
			u_TrailState: 0,
			u_shakeScale: 1,
		},
		clock,
	});
}
