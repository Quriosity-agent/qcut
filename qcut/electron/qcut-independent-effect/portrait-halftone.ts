import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { portraitProgress, type PortraitPassOptions } from "./portrait-pass.js";

export function halftoneGraph({
	width,
	height,
	shaders,
	values,
}: PortraitPassOptions) {
	const [hue = 0.6, amount = 0.25, range = 0, shift = 0.5, strength = 0.5] =
		values;
	const graph = layerGraph({ width, height });
	const screen = [width, height];
	const small = {
		width: Math.max(1, Math.trunc(0.3 * width)),
		height: Math.max(1, Math.trunc(0.3 * height)),
	};
	const blurSource = fragment({ bytes: shaders[0] });
	function smear({
		input,
		angle,
		radius,
		matte = false,
		reduced = false,
		finish = false,
	}: {
		input: number;
		angle: number;
		radius: number;
		matte?: boolean;
		reduced?: boolean;
		finish?: boolean;
	}) {
		const size = reduced ? small : { width, height };
		return graph.stage({
			...size,
			source: blurSource,
			inputs: { inputTexture: input },
			uniforms: {
				intensity: finish ? 0.7 : 1,
				u_ScreenParams: [size.width, size.height],
				angle,
				blurSize: radius,
				isMatting: Number(matte),
				clamp40smoothstep41: Number(reduced),
			},
		});
	}
	function pair({
		input,
		angle = 90.5,
		radius,
	}: {
		input: number;
		angle?: number;
		radius: number;
	}) {
		return smear({ input: smear({ input, angle, radius }), angle: 0, radius });
	}
	function sharpen({
		radius,
		angle,
		intensity,
	}: {
		radius: number;
		angle: number;
		intensity: number;
	}) {
		const blurred = pair({ input: 0, radius, angle });
		return graph.stage({
			source: fragment({ bytes: shaders[7] }),
			inputs: { inputTex: 0, blurTex: blurred },
			uniforms: { intensity },
		});
	}
	const fine = sharpen({ radius: 2, angle: 90.5, intensity: 8 });
	const dots = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { inputTex: fine },
		uniforms: { u_ScreenParams: screen, tile_num: 99 - 61 * amount },
	});
	const cutout = graph.stage({
		source: fragment({ bytes: shaders[8] }),
		inputs: { halftoneTex: dots, mattingTex: -1 },
		uniforms: {},
	});
	const matte = smear({ input: -1, angle: 90.5, radius: 2.23, reduced: true });
	const edge = smear({
		input: matte,
		angle: 0,
		radius: 2.23,
		reduced: true,
		finish: true,
		matte: true,
	});
	const flow = graph.stage({
		source: fragment({ bytes: shaders[6], replace: { iTime: "qClock.x" } }),
		inputs: { inputTexture: edge, colorTex: -2, color2Tex: -3 },
		uniforms: {
			u_ScreenParams: screen,
			hue,
			flow_size: 2 + 8 * range,
			flow_edgeValue: 4 + 8 * range,
		},
		clock: ({ seconds, duration }) => [
			3 * portraitProgress({ seconds, duration }),
		],
	});
	const split_distance = 0.1 + 0.4 * shift;
	const layers = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { mattingTex: -1, flowTex: flow, splitTex: cutout },
		uniforms: { u_ScreenParams: screen, split_distance },
	});
	const soft = pair({ input: layers, radius: amount * 0.5 });
	const bloom = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { inputTex: layers, blurTex: soft },
		uniforms: { intensity: [1, 0.7] },
	});
	const horizontal = smear({ input: bloom, angle: 0, radius: 8 * amount });
	const face = sharpen({ radius: 1, angle: 90, intensity: 2 * strength });
	graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: {
			filterTex: -4,
			oriTex: 0,
			sharpnessTex: face,
			mattingTex: -1,
			combination_blur_tex: bloom,
			combination_blur_h_tex: horizontal,
			maskTex: cutout,
		},
		uniforms: {
			filter_alpha: strength,
			u_ScreenParams: screen,
			split_distance,
			blurIntensity: [1, 0.25],
		},
	});
	return graph;
}
