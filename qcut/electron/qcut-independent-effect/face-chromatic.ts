import { chromaticMotion } from "./chromatic-motion.js";
import type { FaceLensOptions } from "./face-lens.js";
import { referenceSize } from "./layer-blur.js";
import { cameraShutter } from "./layer-camera-shutter.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { strongSharpen } from "./layer-strong-sharpen.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function chromaticCamera(
	options: Omit<FaceLensOptions, "profile" | "frameRate">
) {
	const { width, height, shaders } = options;
	const graph = layerGraph({ width, height });
	const motion = chromaticMotion(options);
	let state: ReturnType<typeof motion>;
	const camera = cameraShutter({
		graph,
		width,
		height,
		bytes: shaders[0],
		minSamples: 0,
		maxSamples: 0,
		read: () => state.shutter,
	});
	let moving = graph.place({
		layer: camera,
		edge: "mirror",
		pose: () => state.placement,
	});
	for (const steps of [30, 10]) {
		moving = graph.stage({
			source: fragment({
				bytes: shaders[1],
				replace: { u_Sample: "qClock.x", u_Angle: "qClock.y" },
			}),
			inputs: { u_InputTexture: moving },
			uniforms: {
				u_ScreenParams: screenParams({ width, height }),
				u_Steps: steps,
				u_ExpandFlag: 1,
				u_mirrorEdge: 1,
			},
			clock: () => state.direction,
		});
	}
	const crisp = strongSharpen({
		graph,
		width,
		height,
		layer: moving,
		materials: shaders.slice(2, 4),
		amount: () => state.sharpen,
		taps: 3,
		range: 1,
	});
	const shifted = graph.stage({
		source: fragment({ bytes: shaders[4], replace: { u_offsetY: "qClock.x" } }),
		inputs: { u_inputTexture: crisp },
		uniforms: { u_offsetX: 0 },
		clock: () => [state.offset],
	});
	function difference({ bytes, other }: { bytes: Buffer; other: number }) {
		return graph.stage({
			source: fragment({ bytes }),
			inputs: { inputTexture: moving, inputTexture_2: other },
			uniforms: {},
		});
	}
	let chroma = difference({ bytes: shaders[5], other: shifted });
	const step = (4 * referenceSize({ width, height })) / 1000;
	for (const [axis, size] of [width, height].entries()) {
		const key = axis === 0 ? "X" : "Y";
		const delta = step / size;
		chroma = graph.stage({
			source: fragment({
				bytes: shaders[6 + axis],
				replace: {
					["u_sample" + key]: "qClock.x",
					["u_sigma" + key]: "qClock.y",
				},
			}),
			uniforms: {
				["u_step" + key]: delta,
				u_borderType: 0,
				u_blurAlpha: 1,
				u_inverseGammaCorrection: 1,
				u_gamma: 2.2,
			},
			inputs: { u_inputTexture: chroma },
			clock: () => [state.gaussian, (state.gaussian * delta) / 2.5],
		});
	}
	const base = difference({ bytes: shaders[8], other: chroma });
	const w = Math.min(360, width);
	const light = splitChannelGlow({
		plan: { width, height, graph },
		layer: base,
		materials: shaders.slice(9, 15),
		brightness: () => state.brightness,
		size: { width: w, height: Math.max(1, Math.floor((w * height) / width)) },
		threshold: 0.2,
		spread: 0.1,
		mirror: true,
		channels: [1, 1.2, 1.4, 1],
	});
	graph.stage({
		source: layerShader({
			body: "uniform sampler2D lit;void main(){pixel=vec4(texture(lit,vUv).rgb*(1.-qClock.x),1.);}",
		}),
		inputs: { lit: light },
		uniforms: {},
		clock: () => [Math.round(255 * state.shade) / 255],
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds, duration }: { seconds: number; duration: number }) => {
			state = motion({ seconds, duration });
		},
	};
}
