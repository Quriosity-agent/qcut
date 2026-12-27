import { layerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function oilGraph({
	width,
	height,
	values,
	shaders,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 11) throw new Error("Invalid portrait oil material.");
	const [light = 1, soft = 1, intensity = 0.5, filter = 1, texture = 1] =
		values;
	const [
		mask,
		direction,
		highlight,
		glintX,
		glintY,
		grain,
		midtones,
		softX,
		softCenter,
		softY,
		grade,
	] = shaders;
	const graph = layerGraph({ width, height });
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const u_ScreenParams = screenParams({ width, height });
	const exposed = graph.stage({
		source: fragment({ bytes: mask }),
		inputs: { inputImageTexture: 0, mattingImg: -1 },
		uniforms: {},
	});
	const backdrop = graph.stage({
		source: fragment({ bytes: direction }),
		inputs: { inputImageTexture: exposed, oriImageTexture: 0 },
		uniforms: { u_ScreenParams, blurSize: intensity * 2 },
	});
	const soften = ({
		threshold,
		grayLow,
		grayHigh,
		blurIns,
		passes,
	}: {
		threshold: Buffer;
		grayLow: number;
		grayHigh: number;
		blurIns: number;
		passes: [Buffer, number][];
	}) => {
		let input = graph.stage({
			...half,
			source: fragment({ bytes: threshold }),
			inputs: { inputImageTexture: 0 },
			uniforms: { grayLow, grayHigh },
		});
		for (const [bytes, blurSize] of passes) {
			input = graph.stage({
				...half,
				source: fragment({ bytes }),
				inputs: { inputImageTexture: input },
				uniforms: { u_ScreenParams: screenParams(half), blurSize, blurIns },
			});
		}
		return input;
	};
	const streaks = soften({
		threshold: highlight,
		grayLow: 0.75,
		grayHigh: 0.8,
		blurIns: 0.2,
		passes: [
			[glintX, 7],
			[glintY, 20],
		],
	});
	const textured = graph.stage({
		source: fragment({ bytes: grain }),
		inputs: { inputImageTexture: streaks, oriImgTex: backdrop, _MainTex: -3 },
		uniforms: {
			u_ScreenParams,
			blurSize: 0.75,
			lightIns: soft,
			texIns: texture,
		},
	});
	const glow = soften({
		threshold: midtones,
		grayLow: 0.5,
		grayHigh: 0.6,
		blurIns: 1,
		passes: [
			[softX, 7],
			[softCenter, 1],
			[softY, 7],
		],
	});
	graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: glow, oriImgTex: textured, filterTexture: -2 },
		uniforms: {
			u_ScreenParams,
			blurSize: 1,
			blurIns: 1,
			lightIns: light,
			filterIns: filter,
		},
	});
	return graph;
}
