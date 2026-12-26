import { auraSimulation } from "./aura-graph.js";
import { withFeedback } from "./portrait-feedback.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_PLUMES } from "./portrait-plume-presets.js";

type Plume = (typeof PORTRAIT_PLUMES)[number];

export function plumeControls({
	profile,
	values,
}: {
	profile: Plume;
	values: readonly (number | undefined)[];
}) {
	if (profile.layout === "edge")
		return { motion: 0.555, glow: 1, strength: 3.2, opacity: -2.29 };
	const intensity = values[0] ?? profile.defaultValue;
	const color = values[1] ?? profile.secondaryDefault;
	if (![intensity, color].every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
		throw new RangeError("Invalid plume intensity.");
	return {
		motion: 0.155 * (0.1 + 0.9 * intensity),
		glow: 0.1 + 0.9 * color,
		strength: 0.9,
		opacity: 1,
	};
}
export function plumeGraph({
	profile,
	width,
	height,
	shaders,
	values,
}: {
	profile: Plume;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	const { motion, glow, strength, opacity } = plumeControls({
		profile,
		values,
	});
	const { graph, solver, signals } = auraSimulation({
		width,
		height,
		shaders,
		range: 0,
		solverSize: { width, height },
		motionUniforms: { fire_stren: motion },
		warmup: profile.layout === "edge" ? "deferred" : "current",
	});
	const composite = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { inputImageTexture: 0, solverTex: solver, bgMask: -1 },
		uniforms: { colorIntensity: glow },
	});
	const color = graph.stage({
		source: fragment({ bytes: shaders[3], replace: { uTime: "qClock.x" } }),
		inputs: {
			inputImageTexture: 0,
			inputImageTexture2: -3,
			compTex: composite,
		},
		uniforms: { strength, opacity },
		clock: ({ seconds }) => [Math.round(seconds * 1e6) / 1e6],
	});
	const copy = {
		source: fragment({ bytes: shaders[4] }),
		inputs: { inputImageTexture: color },
		uniforms: {},
	};
	const feedback = graph.stage({ ...copy, width: 360, height: 640 });
	graph.stage(copy);
	const history = [feedback, ...signals].map((source) => ({
		source,
		depth: 1,
		stride: 1,
	}));
	return withFeedback({ graph, history });
}
