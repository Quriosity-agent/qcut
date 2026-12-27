import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { referenceSize } from "./layer-blur.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { softGlow } from "./layer-soft-glow.js";
import { stutterNoiseSource } from "./layer-stutter.js";
import { portraitCutout } from "./portrait-cutout.js";
import type { PulseOptions } from "./portrait-pulse.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function glitchFlash({
	width,
	height,
	script,
	shaders,
	values,
}: PulseOptions) {
	const speed = layerSpeed({ speed: values[0] });
	const read = layerAnimation({ animation: script });
	const brightness = read({
		name: "LumiTurbulentNoise_146-effect0#brightness#number",
	});
	const evolution = read({
		name: "LumiTurbulentNoise_146-effect0#evolution#number",
	});
	const graph = layerGraph({ width, height });
	const small = {
		width: Math.max(1, Math.floor(width * 0.5)),
		height: Math.max(1, Math.floor(height * 0.5)),
	};
	const noise = graph.stage({
		...small,
		source: stutterNoiseSource({ bytes: shaders[0], animatedBrightness: true }),
		inputs: {},
		uniforms: {
			u_cycle: 300,
			u_ScreenParams: screenParams(small),
			u_interpolationUVMap: 1000,
			u_type: 0,
			u_offset: [0, 0],
			u_scale: [10, 1.401],
			u_rotate: 0,
			u_complexity: 7,
			u_subImpact: 0.5,
			u_subScale: 0.54,
			u_subRotate: 0,
			u_subOffset: [0, 0],
			u_contrast: 1,
		},
		clock: ({ seconds }) => {
			const t = { time: layerElapsed({ seconds, speed }) % 3 };
			return [brightness(t), Math.abs(evolution(t)) / 90];
		},
	});
	const field = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: noise },
		uniforms: {},
	});
	const bars = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { u_inputTexture: field },
		uniforms: {
			u_sampleX: 64,
			u_stepX: referenceSize({ width, height }) / width / 1000,
			u_borderType: 0,
		},
	});
	const person = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[3],
		feather: 0.8,
	});
	const move = ({ layer, intensity }: { layer: number; intensity: number }) =>
		graph.stage({
			source: fragment({ bytes: shaders[4] }),
			inputs: {
				u_InputTexture: layer,
				u_horizontalImage: bars,
				u_verticalImage: bars,
			},
			uniforms: {
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalType: 0,
				u_horizontalIntensity: intensity,
				u_verticalType: 1,
				u_verticalIntensity: 0,
				u_ScreenParams: screenParams({ width, height }),
				u_edgeType: 0,
			},
		});
	const shifted = move({ layer: person, intensity: 0.1 });
	const subject = move({ layer: shifted, intensity: -0.1 });
	const glow = softGlow({
		graph,
		layer: subject,
		width,
		height,
		materials: shaders.slice(5),
		threshold: 0.5,
		exposure: 1.2,
		amount: 50,
		quality: 0.5,
		color: [1, 0.94901961, 0.745098],
	});
	graph.blend({ background: 0, foreground: glow });
	return graph;
}
