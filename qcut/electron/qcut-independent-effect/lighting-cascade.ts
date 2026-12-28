import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function lightingCascade({
	graph,
	width,
	height,
	layer,
	blur,
	resolve,
	threshold,
	intensity,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	blur: Buffer;
	resolve: Buffer;
	threshold?: Buffer;
	intensity: number;
}) {
	const size = ({ divisor }: { divisor: number }) => ({
		width: Math.max(1, Math.floor(width / divisor)),
		height: Math.max(1, Math.floor(height / divisor)),
	});
	const half = size({ divisor: 2 });
	const quarter = size({ divisor: 4 });
	let current = threshold
		? graph.stage({
				...half,
				source: fragment({ bytes: threshold }),
				inputs: { u_InputTex: layer },
				uniforms: {
					u_threshold: 0,
					u_thresholdSmooth: 0,
					u_tintColor: [1, 1, 1, 1],
					u_exposure: 1,
				},
			})
		: layer;
	const inputs: Record<string, number> = { u_InputTex: layer };
	const source = fragment({ bytes: blur });
	let horizontal = layer;
	for (let octave = 0; octave < 8; octave++) {
		const canvas = threshold && octave >= 3 ? quarter : half;
		const spread = ((threshold ? 50 : 100) * 2 ** octave) / 128;
		const samples = Math.min(4, spread);
		const stride = Math.max(1, spread / 4);
		// The mask branch schedules the seventh horizontal pass early. Its target is
		// overwritten by pass six before either vertical pass samples it.
		const shared = !threshold && octave === 6;
		if (shared) current = horizontal;
		for (const angle of shared ? [90] : [0, 90]) {
			current = graph.stage({
				...canvas,
				source,
				inputs: { u_InputTex: current },
				uniforms: {
					u_ScreenParams: screenParams(canvas),
					u_Angle: angle,
					u_Strength: samples,
					u_DownSample: angle === 90 && !threshold ? stride * 0.25 : stride,
					...(threshold
						? { u_gamma: 1 }
						: { u_GLOWSAMPLE: Math.floor(samples) }),
				},
			});
			if (angle === 0) horizontal = current;
		}
		inputs["u_GlowBlurTex" + (octave + 1)] = current;
	}
	return graph.stage({
		source: fragment({ bytes: resolve }),
		inputs,
		uniforms: {
			u_GlowIntensity: intensity,
			...(threshold ? { u_gamma: 1, u_blendType: 0 } : {}),
		},
	});
}
