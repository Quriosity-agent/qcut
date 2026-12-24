import { fragment } from "./seek-graph.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";

export function cascadeGlow({
	graph,
	width,
	height,
	layer,
	material: [key, blur, blend],
	radius,
	gamma,
	threshold,
	smooth,
	exposure,
	intensity,
	fade,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	material: readonly Buffer[];
	radius: number;
	gamma: number;
	threshold: number;
	smooth: number;
	exposure: (frame: FrameTime) => number;
	intensity: (frame: FrameTime) => number;
	fade?: (frame: FrameTime) => number;
}) {
	if (!key || !blur || !blend || !(radius > 0 && radius <= 256 && gamma > 0))
		throw new Error("Invalid glow cascade.");
	const size = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const shared = {
		u_gamma: 1,
		u_gammaValue: gamma,
		u_viewMode: 1,
		u_blendMode: 1,
	};
	const highlights = graph.stage({
		...size,
		source: fragment({ bytes: key }),
		inputs: { u_inputTex: layer },
		uniforms: {
			...shared,
			u_threshold: threshold,
			u_thresholdSmooth: smooth,
			u_exposure: 0,
		},
	});
	const inputs: Record<string, number> = {
		u_inputTex: layer,
		u_thresholdTex: highlights,
	};
	let current = highlights;
	const source = fragment({ bytes: blur }).replace(
		"uniform int u_GLOWSAMPLE;",
		"\n#define u_GLOWSAMPLE int(qClock.x)\n"
	);
	if (!source.includes("#define u_GLOWSAMPLE"))
		throw new Error("Missing cascade sample count.");
	// Each of the eight separable passes feeds the next and the final screen composite.
	for (let k = 0; k < 8; k++) {
		const spread = (radius * 2 ** k) / 128;
		const stride = Math.max(1, spread / 4);
		for (const angle of [0, 90]) {
			current = graph.stage({
				...size,
				source,
				inputs: { u_inputTex: current },
				uniforms: {
					u_ScreenParams: [
						size.width,
						size.height,
						1 + 1 / size.width,
						1 + 1 / size.height,
					],
					u_angle: angle,
					u_downSample: stride,
					u_gammaValue: gamma,
				},
				clock: (f) => [Math.floor(spread / stride) * (fade?.(f) ?? 1)],
			});
		}
		inputs["u_glowBlurTex" + (k + 1)] = current;
	}
	return graph.stage({
		source: fragment({
			bytes: blend,
			replace: { u_exposure: "qClock.x", u_glowIntensity: "qClock.y" },
		}),
		inputs,
		uniforms: { ...shared, u_toggle: 1, u_unmult: 1, u_srcOpacity: 1 },
		clock: (f) => [exposure(f), intensity(f)],
	});
}
