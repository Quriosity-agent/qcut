import { adjustCameraGlow } from "./camera-adjust-glow.js";
import { cameraBlur } from "./camera-blur.js";
import type { FlashControls } from "./camera-flash-motion.js";
import { elasticMotion } from "./face-elastic-motion.js";
import { protectFace } from "./face-camera-mask.js";
import { type LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";

export function faceElasticGraph(
	options: FlashControls & {
		graph: LayerGraph;
		shaders: readonly Buffer[];
		coverage: number;
	}
) {
	const { graph, shaders, coverage, width, height } = options;
	if (shaders.length !== 10)
		throw new Error("Incomplete elastic flash material.");
	const [, mirror, blur, noise, stretch, , , , , exposure] = shaders;
	const motion = elasticMotion(options);
	const move = fragment({ bytes: mirror }).replace(
		"#define v_uv vUv",
		"#define v_uv (vUv+qClock.xy)"
	);
	const moved = graph.stage({
		source: move,
		inputs: { u_base: 0 },
		uniforms: {},
		clock: (f) => motion(f).translate,
	});
	const face = graph.stage({
		width: 1296,
		height: 1536,
		source: move,
		inputs: { u_base: coverage },
		uniforms: {},
		clock: (f) => motion(f).translate,
	});
	const smeared = cameraBlur({
		graph,
		width,
		height,
		bytes: blur,
		input: moved,
		steps: [1, 0.5, 0.25, 0.125, 0.0625, 0.03125],
		offset: (f) => [motion(f).step, 0],
	});
	const source = protectFace({
		source: roundLattice({
			source: fragment({
				bytes: noise,
				replace: {
					u_Scale: "qClock.xx",
					u_Contrast: "qClock.y",
					u_Evolution: "qClock.z",
				},
			}),
		}),
	});
	const displacement = graph.stage({
		source,
		inputs: { inputImageTexture: smeared, maskImageTexture: face },
		uniforms: {
			...turbulenceUniforms({ scale: 1, tile: 0 }),
			u_Offset: [0.8, 1.2],
			u_fix_type: 1,
			u_ScreenParams: screenParams({ width, height }),
		},
		clock: (f) => motion(f).field,
	});
	const scaled = graph.stage({
		source: fragment({ bytes: stretch }).replace(
			"#define v_uv vUv",
			"#define v_uv vec2(vUv.x,(vUv.y-.5)/qClock.x+.5)"
		),
		inputs: { u_base: displacement },
		uniforms: {},
		clock: (f) => [motion(f).stretch],
	});
	const composite = adjustCameraGlow({
		graph,
		width,
		height,
		layer: scaled,
		materials: shaders.slice(5, 9),
		radius: 100,
		threshold: (f) => motion(f).threshold,
		brightness: (f) => motion(f).brightness,
		highlight: [1, 0, 1],
		output: { width: 720, height: 1280 },
	});
	graph.stage({
		source: fragment({ bytes: exposure, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: composite },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1 },
		clock: (f) => [motion(f).exposure],
	});
}
