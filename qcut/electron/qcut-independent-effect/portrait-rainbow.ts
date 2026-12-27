import { auraSimulation } from "./aura-graph.js";
import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { withFeedback } from "./portrait-feedback.js";
import {
	rainbowControls,
	rainbowMotion,
	type RainbowSettings,
} from "./portrait-rainbow-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function rainbowGraph({
	width,
	height,
	script,
	values,
	shaders,
}: RainbowSettings & { shaders: readonly Buffer[] }) {
	if (shaders.length !== 21 || width < 2 || height < 2)
		throw new Error("Invalid rainbow material.");
	const graph = layerGraph({ width, height });
	const controls = rainbowControls({ values });
	const state = rainbowMotion({ width, height, script, controls });
	const half = { width: Math.floor(width / 2), height: Math.floor(height / 2) };
	const small = {
		width: 180,
		height: Math.max(1, Math.floor((180 * height) / width)),
	};
	const u_ScreenParams = screenParams({ width, height });
	const [
		mask,
		copy,
		firstWave,
		secondWave,
		move,
		gradient,
		blurX,
		blurY,
		distort,
	] = shaders;
	const [motionX, motionY, mix, flow, noise, finish] = shaders.slice(15);
	const layer = graph.stage({
		...half,
		source: fragment({
			bytes: mask,
			replace: { first: "qClock.x", fadeOpacity: "qClock.y" },
		}),
		inputs: { mattingTex: -1, u_albedo: 0 },
		history: { lastPoitTex: { cache: 3, age: 1 } },
		uniforms: {},
		clock: (f) => [Number(f.time === 0), state(f).fade],
	});
	const trail = graph.stage({
		...half,
		source: fragment({ bytes: copy }),
		inputs: { midTex: layer },
		uniforms: {},
	});
	let wave = trail;
	for (const [index, bytes] of [firstWave, secondWave].entries()) {
		wave = graph.stage({
			source: fragment({ bytes, replace: { uTime: "qClock.x" } }),
			inputs: { u_albedo: wave, ...(index === 0 ? { filterTex: -5 } : {}) },
			uniforms: {
				u_ScreenParams,
				angle: index === 0 ? 42 : -42,
				distortionIntensity: controls.distortion,
				filterIntensity: 1,
			},
			clock: (f) => [state(f).wave],
		});
	}
	const shifted = graph.stage({
		source: fragment({
			bytes: move,
			replace: { offset1: "qClock.x", offset2: "qClock.y" },
		}),
		inputs: { midTex: wave },
		uniforms: {},
		clock: (f) => state(f).move,
	});
	const gray = graph.stage({
		source: fragment({ bytes: gradient }),
		inputs: { u_albedo: shifted },
		uniforms: {},
	});
	function soften({
		input,
		kernels,
	}: {
		input: number;
		kernels: readonly Buffer[];
	}) {
		let layer = input;
		for (const [axis, bytes] of kernels.entries()) {
			// Both gradient targets mirror their edges. The source silhouette and the color halo clamp.
			const material = fragment({ bytes });
			const source =
				bytes === blurY
					? material.replaceAll(
							/texture2D\(i_InputTex, (cur(?:Right|Left)Coordinate)\)/g,
							"texture2D(i_InputTex,1.-abs(1.-mod($1,vec2(2.))))"
						)
					: material;

			layer = graph.stage({
				...small,
				source,
				inputs: { u_InputTex: layer },
				uniforms: {
					u_ScreenParams: screenParams(small),
					u_Steps: 1,
					u_GLOWSAMPLE: 100,
					u_Angle: axis * 90,
				},
			});
		}
		return layer;
	}
	const chroma = graph.stage({
		source: fragment({
			bytes: distort,
			replace: { offset: "qClock.x" },
		}).replaceAll(
			/texture2D\(gradientTex, (uv0 \+ vec2\([^)]+\))\)/g,
			"texture2D(gradientTex,1.-abs(1.-mod($1,vec2(2.))))"
		),
		inputs: {
			u_albedo: shifted,
			gradientTex: soften({ input: gray, kernels: [blurX, blurY] }),
			filterTex: -6,
			colorTex: -3,
		},
		uniforms: {
			u_ScreenParams,
			intensityIntensity: 7.4,
			sizeIntensity: controls.size,
			colorIntensity: controls.color,
		},
		clock: (f) => [state(f).hue],
	});
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: chroma,
		materials: shaders.slice(9, 15),
		size: small,
		threshold: 0.597,
		spread: 0.021,
		quality: 29.9,
		channels: [1, 0.994, 0.994],
		mirror: true,
		color: [1, 1, 0.99999],
		filterTexture: -4,
		brightness: () => controls.light,
	});
	let streak = glow;
	for (const [axis, bytes] of [motionX, motionY].entries()) {
		const source = fragment({
			bytes,
			replace: { u_ScreenParams: "vec4(qExtra.zw,1.+1./qExtra.zw)" },
		}).replace(
			/uniform\s+int\s+u_GLOWSAMPLE\s*;/,
			axis === 0
				? "\n#define u_GLOWSAMPLE int(qClock.x)\n"
				: "\n#define u_GLOWSAMPLE 0\n"
		);
		streak = graph.stage({
			clockSize: true,
			source,
			inputs: { u_InputTex: streak },
			uniforms: { u_Steps: 1, u_Angle: axis * 90 },
			clock: (f) => state(f).motion,
		});
	}
	const halo = soften({ input: streak, kernels: [motionX, motionY] });
	const composite = graph.stage({
		source: fragment({
			bytes: mix,
			replace: {
				offsetX: "qClock.x",
				offsetY: "qClock.y",
				scale: "qClock.z",
				chromaIntensity: "qClock.w",
			},
		}),
		inputs: {
			u_albedo: 0,
			mattingTex: -1,
			chromaTex: glow,
			blurTex: streak,
			glowTex: halo,
		},
		uniforms: {},
		clock: (f) => state(f).transform,
	});
	const { solver, signals } = auraSimulation({
		graph,
		width,
		height,
		shaders: [flow, noise],
		range: 4.55,
		solverSize: half,
		input: composite,
		palette: -3,
	});
	const output = graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { inputImageTexture: composite, solverTex: solver, bgMask: -1 },
		uniforms: {},
	});
	const history = [output, ...signals, trail].map((source) => ({
		source,
		depth: 1,
		stride: 1,
	}));
	return withFeedback({ graph, history });
}
