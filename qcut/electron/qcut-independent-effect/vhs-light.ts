import { blurSize } from "./layer-blur.js";
import type { LayerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function vhsLight({
	graph,
	width,
	height,
	layer,
	shaders,
	luminance,
	rotate,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	shaders: readonly Buffer[];
	luminance: number;
	rotate: number;
}) {
	const [
		outline,
		vertex,
		blurX,
		blurY,
		finish,
		highlight,
		motion,
		blend,
		split,
	] = shaders;
	const quarter = blurSize({ width, height, scale: 0.25 });
	const half = blurSize({ width, height, scale: 0.5 });
	const full = screenParams({ width, height });
	const edge = graph.stage({
		...pairedShaders({ fragment: outline, vertex }),
		inputs: { srcTex: layer },
		uniforms: { u_ScreenParams: full },
	});
	const uniforms = {
		inputWidth: width,
		inputHeight: height,
		blurSize: 4,
		blurRadius: 4,
	};
	const row = graph.stage({
		...quarter,
		source: fragment({ bytes: blurX }),
		inputs: { inputImageTexture: edge },
		uniforms,
	});
	const column = graph.stage({
		...quarter,
		source: fragment({ bytes: blurY }),
		inputs: { inputImageTexture: row },
		uniforms: { ...uniforms, intensity: 0 },
	});
	const glow = graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { srcTex: layer, softlightTex: column },
		uniforms: { intensity: luminance },
	});
	const bright = graph.stage({
		...quarter,
		source: fragment({ bytes: highlight }),
		inputs: { u_albedo: glow },
		uniforms: { u_Threshold: 0.8, u_HighlightCutoff: 0.91 },
	});
	const angle = 90 - 180 * rotate;
	const radians = (-angle * Math.PI) / 180;
	const streak = graph.stage({
		...half,
		source: fragment({ bytes: motion }),
		inputs: { u_InputTex: bright },
		uniforms: {
			u_Angle: angle,
			u_ScreenParams: screenParams(half),
			u_Strength: 32,
		},
	});
	return graph.stage({
		...pairedShaders({ fragment: blend, vertex: split }),
		inputs: { u_InputTex: glow, u_HighlightTex: streak },
		uniforms: {
			u_Intensity: 10 * luminance,
			u_Boost: 0,
			u_RGBSplitH: 5 * Math.cos(radians),
			u_RGBSplitV: 5 * Math.sin(radians),
			u_ScreenParams: full,
			u_GlowRadius: 32,
		},
	});
}
