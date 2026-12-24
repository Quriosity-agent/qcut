import { apertureControls } from "./layer-flight-viewport.js";
import { type LayerGraph, type FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function circularBokeh({
	graph,
	width,
	height,
	strength,
	materials,
	layer,
	lights,
	region = 0.5,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	strength: (frame: FrameTime) => number;
	materials: readonly Buffer[];
	layer: number;
	region?: number;
	lights?: { noise: number; filter: number };
}) {
	const [v, h, iris, restore] = materials;
	const quality = lights ? 0.7 : 1;
	const aperture = apertureControls({ width, height, strength, quality });
	const screen = { u_baseTexWidth: width, u_baseTexHeight: height };
	const x = graph.stage({
		source: fragment({ bytes: v, replace: { u_sample: "qClock.x" } }),
		inputs: { u_inputTex: layer },
		uniforms: screen,
		clock: (f) => [aperture.prefilter(f)],
	});
	const y = graph.stage({
		source: fragment({
			bytes: h,
			replace: { u_sample: "qClock.x", u_intensity: "qClock.y" },
		}),
		inputs: {
			u_inputTex: x,
			...(lights
				? { noiseTex: lights.noise, darkFilterTex: lights.filter }
				: {}),
		},
		uniforms: { ...screen, ...(lights ? { u_darkIns: 2 } : {}) },
		clock: (f) => [aperture.prefilter(f), aperture.intensity(f)],
	});
	const disc = graph.stage({
		source: fragment({
			bytes: iris,
			replace: { u_intensity: "qClock.y", u_blurSize: "qClock.x" },
		}),
		inputs: { u_inputTex: y },
		clockSize: true,
		uniforms: {
			...screen,
			u_angle: 0,
			u_scaleX: 1,
			u_scaleY: 1,
			u_quality: quality,
			u_regionIns: region,
			u_lightIns: lights ? 4 : 1,
		},
		clock: (f) => {
			const [size, intensity, w, h] = aperture.clock(f);
			return [size, intensity, 0, 0, 0, 0, w, h];
		},
	});
	return graph.stage({
		source: fragment({ bytes: restore }),
		inputs: { u_inputTex: disc },
		uniforms: {},
	});
}
