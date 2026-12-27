import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Size {
	width: number;
	height: number;
}

export function eraserResolution({
	width,
	height,
	ratio,
}: Size & { ratio: number }) {
	return {
		width: Math.max(1, Math.floor(width * ratio)),
		height: Math.max(1, Math.floor(height * ratio)),
	};
}

export function eraseForeground({
	graph,
	width,
	height,
	shaders,
	source = 0,
	matte = -1,
	quality,
	stretch,
	softness = 1,
}: Size & {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	source?: number;
	matte?: number;
	quality: number;
	stretch: number;
	softness?: number;
}) {
	const maskSize = eraserResolution({ width, height, ratio: quality });
	const fillSize = eraserResolution({ width, height, ratio: stretch });
	const u_ScreenParams = screenParams(maskSize);
	const sources = shaders.slice(0, 13).map((bytes) => fragment({ bytes }));
	const horizontal = graph.stage({
		...maskSize,
		source: sources[12],
		inputs: { u_mattingTex: matte },
		uniforms: { u_ScreenParams },
	});
	const expanded = graph.stage({
		...maskSize,
		source: sources[2],
		inputs: { _MainTex: horizontal },
		uniforms: { u_ScreenParams, u_opacity: 1 },
	});
	function erode({ layer }: { layer: number }) {
		const row = graph.stage({
			...maskSize,
			source: sources[0],
			inputs: { _MainTex: layer },
			uniforms: {},
		});
		return graph.stage({
			...maskSize,
			source: sources[11],
			inputs: { _MainTex: row },
			uniforms: {},
		});
	}
	const middle = erode({ layer: expanded });
	const inner = erode({ layer: middle });
	const weighted = graph.stage({
		...maskSize,
		source: sources[3],
		inputs: { u_maskTex: expanded, _MainTex: source },
		uniforms: { u_step: 0.004 * softness },
	});
	const backdrop = graph.stage({
		...maskSize,
		source: sources[9],
		inputs: { u_maskTex: expanded, _MainTex: weighted },
		uniforms: {},
	});
	// The edge scans share a full-resolution axis even when the fill is downsampled.
	const rowBounds = graph.stage({
		width: 1,
		height,
		source: sources[6],
		inputs: { _MainTex: expanded },
		uniforms: {},
	});
	const colBounds = graph.stage({
		width,
		height: 1,
		source: sources[5],
		inputs: { _MainTex: expanded },
		uniforms: {},
	});
	const across = graph.stage({
		...fillSize,
		source: sources[10],
		inputs: {
			u_bgMask: expanded,
			u_inputTex: source,
			u_stretchPos1: rowBounds,
			u_stretchPos2: colBounds,
			_MainTex: backdrop,
		},
		uniforms: {},
	});
	const gap = graph.stage({
		width: 1,
		height,
		source: sources[8],
		inputs: { _MainTex: across },
		uniforms: {},
	});
	const filled = graph.stage({
		...fillSize,
		source: sources[1],
		inputs: { _MainTex: across, u_stretchPos: gap, u_cameraTex: source },
		uniforms: {},
	});
	function diffuse({
		layer,
		mask,
		x,
		y,
		final = false,
	}: {
		layer: number;
		mask: number;
		x: number;
		y: number;
		final?: boolean;
	}) {
		const h = graph.stage({
			...maskSize,
			source: sources[7],
			inputs: { _MainTex: layer, u_maskTex: mask },
			uniforms: { u_step: x },
		});
		return graph.stage({
			...(final ? { width, height } : fillSize),
			source: sources[4],
			inputs: { _MainTex: h, u_inputRT: final ? source : layer },
			uniforms: { u_step: y, flag: Number(final) },
		});
	}
	const outer = diffuse({
		layer: filled,
		mask: expanded,
		x: 0.003 * softness,
		y: 0.001 * softness,
	});
	const center = diffuse({
		layer: outer,
		mask: middle,
		x: 0.002 * softness,
		y: 0.002 * softness,
	});
	return diffuse({
		layer: center,
		mask: inner,
		x: 0.006,
		y: 0.004,
		final: true,
	});
}
