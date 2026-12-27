import { compositeLastLayer } from "./source-composite.js";
import { bendSurface } from "./layer-bend-surface.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { deepGlow } from "./layer-footage-glow.js";
import { orbitBindings, orbitLens, orbitSource } from "./layer-orbit.js";
import {
	disturbanceMotion,
	type DisturbanceSettings,
} from "./portrait-disturbance-motion.js";
import { eraseForeground, eraserResolution } from "./portrait-eraser.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function disturbanceGraph({
	width,
	height,
	shaders,
	mesh,
	script,
	values,
}: DisturbanceSettings & {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	mesh?: Buffer;
}) {
	if (!mesh || shaders.length !== 27)
		throw new Error("Incomplete disturbance material.");
	const graph = layerGraph({ width, height });
	const { state, weight } = disturbanceMotion({ script, values });
	const [warp, layer, crop, property, blur, normal, water] = shaders.slice(13);
	const lens = orbitLens({ width, height });
	const u_ScreenParams = screenParams({ width, height });
	const source = orbitSource({ bytes: layer });
	function frameLayer({
		input,
		original,
	}: {
		input: number;
		original: boolean;
	}) {
		return graph.stage({
			source,
			...orbitBindings({ lens, layer: input, mirror: true, alpha: 1 }),
			clock: (f) => {
				const scale = original ? 1 : state(f).scale;
				const ratio = original ? 9 / 16 : 16 / 9;
				return [0, 0, scale, 0, scale * lens.aspect * ratio];
			},
		});
	}
	const plate = frameLayer({ input: 0, original: true });
	const filled = eraseForeground({
		graph,
		width,
		height,
		shaders,
		source: plate,
		quality: 0.2,
		stretch: 1,
		removal: { opacity: (f) => state(f).opacity },
	});
	const bent = bendSurface({
		graph,
		screen: u_ScreenParams,
		fragment: warp,
		vertex: shaders[26],
		plane: mesh,
		layer: filled,
		axis: 1,
		style: 11,
		amount: (f) => state(f).bend,
	});
	const scene = frameLayer({ input: bent, original: false });
	function caustic() {
		const wave = graph.stage({
			source: fragment({ bytes: crop }),
			inputs: { u_seqTexture: -2 },
			uniforms: {
				u_ScreenParams,
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_scale: [1, 1],
				u_rotation: 0,
				u_position: [0, 0],
				u_pivot: [0, 0],
				u_seqTexSize: [512, 512],
				u_cropType: 1,
				u_edgeType: 0,
				u_opacity: 1,
			},
		});
		let heights = graph.stage({
			source: fragment({ bytes: property }),
			inputs: { u_inputTexture: wave },
			uniforms: { u_property: 5, u_edgeMode: 2 },
		});
		const small = eraserResolution({ width, height, ratio: 0.1 });
		const smooth = fragment({ bytes: blur });
		for (const angle of [0, Math.PI / 2, 0, Math.PI / 2]) {
			heights = graph.stage({
				...small,
				source: smooth,
				inputs: { u_inputTexture: heights },
				uniforms: {
					u_ScreenParams: screenParams(small),
					u_stride: 0.3,
					u_angle: angle,
					u_steps: 82,
				},
			});
		}
		const base = Math.min(width, height) / 20;
		function lighting({
			bytes,
			replace,
		}: {
			bytes: Buffer;
			replace?: Record<string, string>;
		}) {
			return fragment({ bytes, replace }).replace(
				"#define v_xy vUv",
				"#define v_xy ((vUv-.5)*u_ScreenParams.xy)"
			);
		}
		const normals = graph.stage({
			source: lighting({ bytes: normal }),
			inputs: { u_inputTexture: heights },
			uniforms: {
				u_ScreenParams,
				u_height: base * 0.58,
				u_causticsStep: 1,
				u_causticsSize: 5,
				u_enable: 0,
			},
		});
		const refracted = graph.stage({
			source: lighting({ bytes: water, replace: { u_refract: "qClock.x" } }),
			inputs: {
				u_heightTexture: heights,
				u_bottomTexture: scene,
				u_normalTexture: normals,
				u_skyTexture: 0,
			},
			uniforms: {
				u_ScreenParams,
				u_height: base * 0.58,
				u_lightMode: 1,
				u_lightDirOrPos: [
					-width / 2,
					height / 2,
					0.6 * Math.max(width, height),
				],
				u_height0: base,
				u_bottomEdgeMode: 2,
				u_bottomSize: [width, height],
				u_causticsIntensity: 0,
				u_waterColor: [0, 0.458824, 1],
				u_waterOpacity: 0,
				u_skyIntensity: 0,
				u_skyReflect: 0,
				u_skyEdgeMode: 2,
				u_skySize: [width, height],
				u_lightColor: [1, 1, 1],
				u_lightDiffuse: 0,
				u_lightIntensity: 0,
				u_diffuse: 2,
				u_specular: 0.7,
				u_specularExp: 12,
			},
			clock: (f) => [state(f).refract],
		});
		return deepGlow({
			graph,
			width,
			height,
			layer: refracted,
			stages: shaders.slice(20, 25),
			quality: 0.295,
			radius: 60,
			downSample: 0.383,
			exposure: (f) => state(f).exposure,
		});
	}
	function merge({ overlay, base }: { overlay: number; base: number }) {
		const bindings = orbitBindings({ lens, layer: overlay, base });
		return graph.stage({
			source,
			inputs: bindings.inputs,
			uniforms: { ...bindings.uniforms, u_hasTrs: 0 },
		});
	}
	const ripples = graph.during({
		visible: (f) => state(f).active,
		render: caustic,
	});
	const lit = merge({ overlay: ripples, base: scene });
	const prism = graph.stage({
		source: fragment({
			bytes: shaders[25],
			replace: {
				u_globalTransform: "qClock.x",
				u_scaleStart: "qClock.y",
				u_scaleEnd: "qClock.z",
			},
		}),
		inputs: { u_inputTexture: lit },
		uniforms: {
			u_ScreenParams,
			u_center: [0.5, 0.5],
			u_angleStart: 0,
			u_angleEnd: 0,
			u_smoothness: 1,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
			u_weight: weight,
			u_fallOff: 0,
		},
		clock: (f) => state(f).prism,
	});
	merge({ overlay: prism, base: lit });
	compositeLastLayer({ graph });
	function indices({
		seconds,
		duration,
	}: Pick<FrameTime, "seconds" | "duration">) {
		const current = state({ seconds, duration, time: seconds });
		return { clips: [], streams: [current.index] };
	}
	return { ...graph, indices };
}
