import { adjustCameraGlow } from "./camera-adjust-glow.js";
import { cameraPlane } from "./layer-camera-plane.js";
import { layerGraph } from "./layer-composition.js";
import { gradeLayer } from "./layer-grade.js";
import {
	liquidGlitchMotion,
	liquidLensAngle,
	type LiquidGlitchSettings,
} from "./portrait-liquid-glitch-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";

export function liquidGlitchGraph({
	shaders,
	...settings
}: LiquidGlitchSettings & { shaders: readonly Buffer[] }) {
	if (shaders.length !== 16)
		throw new Error("Incomplete liquid glitch material.");
	const { width, height } = settings;
	const state = liquidGlitchMotion(settings);
	const graph = layerGraph({ width, height });
	const u_ScreenParams = screenParams({ width, height });
	const [mask, radial, transform, repeat, lens, warp] = shaders;
	const split = shaders[9];
	const [blur, mix] = shaders.slice(14);
	const raw = graph.stage({
		source: fragment({ bytes: mask }).replace(
			"#define uv0 vUv",
			"#define uv0 vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { inputTex: 0, matTex: -1 },
		uniforms: {},
	});
	const rays = graph.stage({
		source: fragment({
			bytes: radial,
			replace: { u_Amount: "qClock.x", u_Center: "qClock.yz" },
		}).replace("#define uv0 vUv", "#define uv0 (2.*vUv-.5)"),
		inputs: { u_InputTex: raw },
		uniforms: { u_ScreenParams, u_Quality: 25.848 },
		clock: (f) => state(f).radial,
	});
	const subject = cameraPlane({
		graph,
		width,
		height,
		layer: rays,
		bytes: transform,
		fovX: liquidLensAngle,
		mirrorEdge: false,
		doubleExtent: true,
		view: (f) => state(f).view,
	});
	const repeated = graph.stage({
		source: fragment({
			bytes: repeat,
			replace: { max_vertical_replace: "qClock.x" },
		}),
		inputs: { inputTex: 0 },
		uniforms: {},
		clock: (f) => [state(f).offset],
	});
	const bubble = graph.stage({
		source: fragment({
			bytes: lens,
			replace: {
				u_Center: "qClock.xy",
				u_Radius: "qClock.z",
				u_Convergence: "qClock.w",
			},
		}),
		inputs: { u_InputTex: repeated },
		uniforms: { u_ScreenParams },
		clock: (f) => state(f).lens,
	});
	const displaced = graph.stage({
		source: roundLattice({
			source: fragment({
				bytes: warp,
				replace: {
					uv_extra_scale: "qClock.x",
					u_Scale: "qClock.yy",
					u_Contrast: "qClock.z",
				},
			}),
		}),
		inputs: { inputImageTexture: bubble },
		uniforms: {
			...turbulenceUniforms({ scale: 1, tile: 2 }),
			u_ScreenParams,
			u_fix_type: 1,
			u_Evolution: 0,
		},
		clock: (f) => state(f).warp,
	});
	const graded = gradeLayer({
		graph,
		width,
		height,
		layer: displaced,
		materials: shaders.slice(6, 9),
		lut: -2,
		curves: [-3, -4, -5, -6],
		parameters: {},
		strength: 0.5,
		lutSize: { width: 289, height: 17 },
		adjustment: (f) => state(f).grade,
	});
	const chromatic = graph.stage({
		source: fragment({ bytes: split, replace: { u_step: "qClock.x" } }),
		inputs: { inputTex: graded },
		uniforms: { u_ScreenParams },
		clock: (f) => [state(f).separation],
	});
	const glow = adjustCameraGlow({
		graph,
		width,
		height,
		layer: chromatic,
		materials: shaders.slice(10, 14),
		radius: 22,
		fullResolutionMask: true,
		highlight: [1, 0, 0],
		shadow: [0, 1, 0],
		threshold: () => 0.13,
		brightness: (f) => state(f).glow,
	});
	const liquid = graph.stage({
		source: fragment({
			bytes: blur,
			replace: { u_Amount: "qClock.x", exposure: "qClock.y" },
		}),
		inputs: { inputTex: glow },
		uniforms: { u_ScreenParams },
		clock: (f) => state(f).blur,
	});
	graph.stage({
		source: fragment({
			bytes: mix,
			replace: {
				pos: "qClock.xy",
				mat_alpha: "qClock.z",
				mat_exposure: "qClock.w",
				exposure_intensity: "qExtra.x",
			},
		}),
		inputs: { bgTex: 0, matTex: subject, liquidTex: liquid, rawMatTex: raw },
		uniforms: { u_ScreenParams },
		clock: (f) => state(f).mix,
	});
	return graph;
}
