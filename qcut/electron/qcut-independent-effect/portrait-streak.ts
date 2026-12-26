import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function streakSamples({ intensity }: { intensity: number }) {
	const range = (0.5001 + 0.0499 * intensity) * 200 - 100;
	const count = Math.ceil(Math.sqrt(range));
	return { count, step: range / count };
}
type Control =
	| { mode: "lateral"; intensity: number }
	| {
			mode: "rotated";
			square: number;
			clock: (stamp: FrameTime) => readonly number[];
	  };

export function portraitStreak({
	graph,
	width,
	angle,
	maskShader,
	firstShader,
	secondShader,
	control,
}: {
	graph: LayerGraph;
	width: number;
	angle: number;
	maskShader: Buffer;
	firstShader: Buffer;
	secondShader: Buffer;
	control: Control;
}) {
	const mask = graph.stage({
		inputs: { inputImageTexture: 0, bgMask: -1 },
		uniforms: {},
		source: fragment({ bytes: maskShader }),
	});
	const base = { baseTexWidth: width, tanAngle: angle };
	const rotated = control.mode === "rotated";
	const clock = rotated ? control.clock : undefined;
	const firstUniforms: Record<string, number> = { ...base };
	const secondUniforms: Record<string, number> = { ...base, y_indez: 4.2 };
	if (rotated) {
		firstUniforms.u_RightBlur = 1;
		secondUniforms.u_RightBlur2 = 1;
	} else {
		const { count, step } = streakSamples(control);
		firstUniforms.GlowRange = count;
		firstUniforms.y_indez = step;
		secondUniforms.GlowRange = Math.ceil(step);
		secondUniforms.alpha = control.intensity;
	}
	function source({
		bytes,
		replace,
	}: {
		bytes: Buffer;
		replace: Record<string, string>;
	}) {
		if (rotated) return fragment({ bytes, replace });
		return fragment({ bytes }).replace(
			/uniform int (u_RightBlur2?);/g,
			"#define $1 1\n"
		);
	}
	const blur = graph.stage({
		inputs: { inputImageTexture: mask },
		uniforms: firstUniforms,
		clock,
		source: source({
			bytes: firstShader,
			replace: { y_indez: "qClock.w", GlowRange: "qClock.z" },
		}),
	});
	// The rotated material uses the original matte as its first sampler.
	return graph.stage({
		...(rotated ? { width: control.square, height: control.square } : {}),
		inputs: {
			inputImageTexture: rotated ? mask : blur,
			oriImageTexture: rotated ? blur : mask,
		},
		uniforms: secondUniforms,
		clock,
		source: source({
			bytes: secondShader,
			replace: { alpha: "qClock.y", GlowRange: "ceil(qClock.w)" },
		}),
	});
}
