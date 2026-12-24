import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

type Exposure = number | ((frame: FrameTime) => number);
interface GlowPlan {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	stages: readonly Buffer[];
	exposure?: Exposure;
	radius?: number;
	quality?: number;
	iterations?: number;
	threshold?: number;
	ratio?: number;
	gamma?: number;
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
	ratio = 1,
	gamma = 2,
}: GlowPlan) {
	if (
		!post ||
		![width, height, radius, threshold, quality, gamma, ratio].every(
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
			radius >= 0 &&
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
			u_thresholdSmooth: 0,
			u_greyScale: 0,
			u_gamma: 1,
			u_gammaValue: gamma,
			u_ca: 0,
			u_view: 1,
		},
	});
	const base = Math.max(width, height);
	const factor = radius / 100;
	const stride = factor / (base * 1.5 * Math.max(1, 0.5 + factor / 2));
	// The shared downsample targets retain the scale of the final pass.
	const size = {
		width: Math.max(1, Math.floor((width * quality) / 2)),
		height: Math.max(1, Math.floor((height * quality) / 2)),
	};
	const scaleSource = fragment({ bytes: down });
	const blurSource = fragment({ bytes: blur });
	const mixSource = fragment({ bytes: merge, replace: { u_mult: "qClock.x" } });
	let layerId = highlights;
	// The composite always reads the odd target, even when the iteration count is even.
	const fibonacci = [1, 1, 2, 3, 5, 8, 13];
	const finalPass = iterations % 2 === 0 ? iterations - 1 : iterations;
	for (let pass = 1; pass <= finalPass; pass++) {
		let reduced = graph.stage({
			...size,
			source: scaleSource,
			inputs: { u_inputTex: layerId },
			uniforms: {},
		});
		const steps = Math.min(
			factor * fibonacci[pass - 1],
			pass * Math.min(factor, 6)
		);
		for (const angle of [0, 90]) {
			reduced = graph.stage({
				...size,
				source: blurSource,
				inputs: { u_inputTex: reduced },
				uniforms: {
					u_steps: steps * (angle ? 2 - ratio : ratio),
					u_stepsInt: 1.25,
					u_stride: stride * pass,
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
