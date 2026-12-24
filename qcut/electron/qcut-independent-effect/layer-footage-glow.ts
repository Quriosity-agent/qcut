import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

type AnimatedValue = number | ((frame: FrameTime) => number);
interface GlowPlan {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	stages: readonly Buffer[];
	exposure?: AnimatedValue;
	radius?: AnimatedValue;
	quality?: number;
	iterations?: number;
	threshold?: number;
	thresholdSmooth?: number;

	ratio?: number;
	gamma?: number;
}

const fibonacci = [1, 1, 2, 3, 5, 8, 13] as const;
export function glowSteps({
	radius,
	base,
	pass,
	ratio,
}: {
	radius: number;
	base: number;
	pass: number;
	ratio: number;
}) {
	if (
		![radius, base, ratio].every(Number.isFinite) ||
		base <= 0 ||
		ratio < 0 ||
		ratio > 2 ||
		radius < 0 ||
		!Number.isInteger(pass) ||
		pass < 1 ||
		pass > fibonacci.length
	)
		throw new RangeError("Invalid glow sampling.");
	const factor = radius / 100;
	const stride = factor / (base * 1.5 * Math.max(1, 0.5 + factor / 2));

	const steps = Math.min(
		factor * fibonacci[pass - 1],
		pass * Math.min(factor, 6)
	);
	return [steps * ratio, stride * pass];
}
export function deepGlow({
	graph,
	width,
	height,
	layer,
	stages: [pre, down, blur, merge, post],
	exposure = 1.05,
	radius = 500,
	quality = 1,
	iterations = 8,
	threshold = 0,
	thresholdSmooth = 0,
	ratio = 1,
	gamma = 2,
}: GlowPlan) {
	if (
		!post ||
		![width, height, threshold, thresholdSmooth, quality, gamma, ratio].every(
			Number.isFinite
		) ||
		(typeof exposure === "number" && !Number.isFinite(exposure)) ||
		!Number.isInteger(iterations) ||
		iterations < 1 ||
		iterations > 8 ||
		!(
			width > 0 &&
			height > 0 &&
			quality > 0 &&
			quality <= 1 &&
			(typeof radius === "function" ||
				(radius >= 0 && Number.isFinite(radius))) &&
			ratio >= 0 &&
			ratio <= 2 &&
			gamma > 0
		)
	)
		throw new RangeError("Invalid glow configuration.");
	const highlights = graph.stage({
		source: fragment({ bytes: pre }),
		inputs: { u_inputTex: layer },
		uniforms: {
			u_threshold: threshold,
			u_thresholdSmooth: thresholdSmooth,
			u_greyScale: 0,
			u_gamma: 1,
			u_gammaValue: gamma,
			u_ca: 0,
			u_redOffset: 0.0025,
			u_greenOffset: 0,
			u_blueOffset: -0.0025,
			u_view: 1,
		},
	});
	const base = Math.max(width, height);

	// The shared downsample targets retain the scale of the final pass.
	const size = {
		width: Math.max(1, Math.floor((width * quality) / 2)),
		height: Math.max(1, Math.floor((height * quality) / 2)),
	};
	const scaleSource = fragment({ bytes: down });
	const blurSource = fragment({
		bytes: blur,
		replace:
			typeof radius === "function"
				? { u_steps: "qClock.x", u_stride: "qClock.y" }
				: {},
	});
	const mixSource = fragment({ bytes: merge, replace: { u_mult: "qClock.x" } });
	let layerId = highlights;
	// The composite always reads the odd target, even when the iteration count is even.

	const finalPass = iterations % 2 === 0 ? iterations - 1 : iterations;
	for (let pass = 1; pass <= finalPass; pass++) {
		let reduced = graph.stage({
			...size,
			source: scaleSource,
			inputs: { u_inputTex: layerId },
			uniforms: {},
		});
		for (const angle of [0, 90]) {
			const axis = angle ? 2 - ratio : ratio;
			const [steps, stride] =
				typeof radius === "number"
					? glowSteps({ radius, base, pass, ratio: axis })
					: [];

			reduced = graph.stage({
				...size,
				source: blurSource,
				clock:
					typeof radius === "number"
						? undefined
						: (f) => glowSteps({ radius: radius(f), base, pass, ratio: axis }),
				inputs: { u_inputTex: reduced },
				uniforms: {
					...(typeof radius === "number"
						? { u_steps: steps, u_stride: stride }
						: {}),
					u_stepsInt: 1.25,

					u_sigma: 4,
					u_angle: angle,
					u_rotate: 0,
					u_aspect: [width / base, height / base],
					u_gammaValue: gamma,
				},
			});
		}
		layerId = graph.stage({
			source: mixSource,
			inputs: { u_inputTex: layerId, u_blurTex: reduced },
			uniforms: {
				u_gammaValue: gamma,
				u_opacity: (gamma * 0.05 ** 0.125) / pass,
				u_comp: 1,
				u_blendMode: 0,
			},
			clock: (f) => [typeof exposure === "function" ? exposure(f) : exposure],
		});
	}
	return graph.stage({
		source: fragment({ bytes: post }),
		inputs: {
			u_inputTex: layer,
			u_thresholdTex: highlights,
			u_blurTex: layerId,
		},
		uniforms: {
			u_unmult: 1,
			u_tint: 0,
			u_srcOpacity: 1,
			u_view: 1,
			u_blendMode: 0,
		},
	});
}
