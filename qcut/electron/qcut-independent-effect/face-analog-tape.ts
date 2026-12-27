import { hostTimestamp } from "./effect-clock.js";
import type { LayerGraph } from "./layer-composition.js";
import { luaRandom } from "./lua-random.js";
import { screenParams, sobelSource } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface TapeFrame {
	width: number;
	height: number;
	frameRate: number;
	size?: number;
}
export function tapeClock({ width, height, size, frameRate }: TapeFrame) {
	const scale = size === undefined ? 2.8 : 1 + size * 1.8;
	return ({ seconds }: { seconds: number }) => {
		const skip = Math.max(0, Math.round(seconds * frameRate));
		const pitch = scale * (1 + 0.05 * luaRandom({ skip })());
		return [
			hostTimestamp({ seconds }),
			0,
			0,
			0,
			0,
			0,
			Math.max(1, Math.floor(width / pitch)),
			Math.max(1, Math.floor(height / pitch)),
		];
	};
}

interface TapePlan extends TapeFrame {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	coverage: number;
}

function tapeSignal({
	graph,
	width,
	height,
	shaders,
	values,
	frameRate,
}: TapePlan) {
	const [sharpen, blur, size, color, , filter = 0.7] = values;
	const [, line, vertical, blurX, blurY, shift, glitch, combine, grade] =
		shaders;
	const clock = tapeClock({ width, height, size, frameRate });
	const dimensions = { inputWidth: width, inputHeight: height };
	const soft = {
		...dimensions,
		blurSize: blur === undefined ? 0.6 : blur * 1.2,
	};
	const h = graph.stage({
		clockSize: true,
		clock,
		source: fragment({ bytes: line, replace: { myTime: "qClock.x" } }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			...soft,
			line0: 0.004,
			line1: 0.003,
			line2: 0.005,
			line3: 0.003,
			line4: 0.005,
			u_AlbedoColor1: [0.70269388, 0.333337903, 0.7470783, 0.594453216],
			u_AlbedoColor2: [0.446471006, 0.860457003, 0.346404105, 0.441828012],
		},
	});
	const v = graph.stage({
		clockSize: true,
		clock,
		source: fragment({ bytes: vertical }),
		inputs: { inputImageTexture: h },
		uniforms: soft,
	});
	const radius = {
		imageWidth: width,
		imageHeight: height,
		blurRadius: 2,
		blurStep1: sharpen === undefined ? 1 : sharpen * 3,
	};
	const blurLayer = graph.stage({
		source: fragment({ bytes: blurX }),
		inputs: { inputImageTexture: v },
		uniforms: radius,
	});
	const detail = graph.stage({
		source: fragment({ bytes: blurY }),
		inputs: { inputImageTexture: blurLayer, firstBlurTexture: v },
		uniforms: { ...radius, sharpness: blur === undefined ? 5.8 : blur * 9 },
	});
	const red = graph.stage({
		source: fragment({ bytes: shift }),
		inputs: { inputImageTexture: detail },
		uniforms: {
			glithSize: 6.6,
			u_ScreenParams: screenParams({ width, height }),
			u_AlbedoColor1: [0.760160387, 0.120395198, 0.120395198, 1],
		},
	});
	const channels = graph.stage({
		source: fragment({ bytes: glitch }),
		inputs: { inputImageTexture: red },
		uniforms: { ...dimensions, blurSize: 2 },
	});
	const merged = graph.stage({
		source: fragment({ bytes: combine }),
		inputs: { inputImageTexture: channels, u_oriTex: detail },
		uniforms: {
			...dimensions,
			blurSize: 2,
			colAlpha: color === undefined ? 1 : color * 2,
		},
	});
	return graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { u_InputTex: merged, u_FilterTex: -4 },
		uniforms: { uniAlpha: filter },
	});
}

export function analogTapeGraph(plan: TapePlan) {
	const { graph, width, height, shaders, coverage, values } = plan;
	const layer = tapeSignal(plan);
	const [edge, smooth, focus, colors, mix, finish] = shaders.slice(9);
	const params = screenParams({ width, height });
	const pair = ({ input, low }: { input: number; low: boolean }) => {
		const dims = low
			? {
					width: Math.max(1, Math.floor(width / 4)),
					height: Math.max(1, Math.floor(height / 4)),
				}
			: { width, height };
		let texture = input;
		const stride = low ? 1 : 0.5;
		for (const vertical of [false, true])
			texture = graph.stage({
				...dims,
				source: fragment({ bytes: smooth }),
				inputs: { u_InputTex: texture },
				uniforms: {
					u_Delay: low ? 0.5 : 0.8,
					u_BlurStep: vertical ? [0, stride] : [stride, 0],
					u_Strength: low ? (vertical ? 4 : 1.5) : 1,
					u_ScreenParams: screenParams(dims),
				},
			});
		return texture;
	};
	const edges = graph.stage({
		source: sobelSource({ bytes: edge }),
		inputs: { u_InputTex: layer },
		uniforms: { u_Amount: 1, u_EdgeWidth: 1 },
	});
	const fine = graph.stage({
		source: fragment({ bytes: focus }),
		inputs: { u_OriTex: layer, u_EdgeTex: pair({ input: edges, low: false }) },
		uniforms: { u_EdgeStrength: 1 },
	});
	const rgb = graph.stage({
		source: fragment({ bytes: colors }),
		inputs: { u_InputTex: fine },
		uniforms: {
			u_ScreenParams: params,
			u_RVec2: [2, 2],
			u_GVec2: [-2, 2],
			u_BVec2: [-2, -2],
			u_Amount: 5,
		},
	});
	const textured = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: {
			u_OriTex: layer,
			u_EdgeTex0: pair({ input: rgb, low: true }),
			u_EdgeTex1: rgb,
			u_EdgeTex2: fine,
		},
		uniforms: {
			u_Strength: [0.3, 0.2, 0.1],
			u_EdgeStrength: (values[4] ?? 1) * 1.25,
			u_OriStrength: 1,
			u_Offset: [0, 0],
			u_ScreenParams: params,
		},
	});
	// Uncovered triangles leave transparent pixels. The tape matte starts white.
	graph.stage({
		source: fragment({ bytes: finish }).replace(
			"maskColor.r",
			"(maskColor.r+1.-maskColor.a)"
		),
		inputs: {
			u_InputTex0: layer,
			u_InputTex1: textured,
			u_MaskTex: coverage,
			oriTex: layer,
		},
		uniforms: {},
	});
}
