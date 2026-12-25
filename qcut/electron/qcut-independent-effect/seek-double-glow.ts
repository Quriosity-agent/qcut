import { layerGraph, layerShader } from "./layer-composition.js";
import { gaussianPass, directionPass } from "./layer-blur.js";
import { fragment, materialStages } from "./seek-graph.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { screenParams } from "./seek-edge-pass.js";

export function doubleGlowGraph({
	width,
	height,
	values,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "data">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 14)
		throw new Error("Incomplete double glow materials.");
	const [highlight, x, y, isolate, streak, chroma, directional, blend] =
		stages.slice(6);
	const [
		range,
		ghost = 0.5,
		distance = 1,
		blur = 1,
		luminance = 1,
		color = 1,
		filter = 1,
	] = values;
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const glowWidth = Math.min(width, 240);
	const base = splitChannelGlow({
		plan: { graph, width, height },
		layer: 0,
		materials: stages.slice(0, 6),
		size: {
			width: glowWidth,
			height: Math.max(1, Math.floor((height * glowWidth) / width)),
		},
		threshold: 0.5,
		// The stored float width sets the dither step. Rounding after scaling changes its hash.
		spread: Math.fround(0.1),
		channels: [1, 1.2, 1.4, 1],
		dither: 1,
		mirror: true,
		brightness: () => luminance * 1.5,
		color: [0.895007014, 0.819462895, 0.0562424995],
	});
	graph.passes[base - 1].uniforms.u_colorIntensity = color;
	const hot = graph.stage({
		source: fragment({ bytes: highlight }),
		inputs: { inputTexture: base },
		uniforms: { u_threshold: range === undefined ? 0.9 : 1 - 0.3 * range },
	});
	function halfTarget({ layer }: { layer: number }) {
		Object.assign(graph.passes[layer - 1], half);
		return layer;
	}
	function soften({ layer, strength }: { layer: number; strength: number }) {
		return halfTarget({
			layer: gaussianPass({
				graph,
				layer,
				...half,
				x,
				y,
				strength,
				maximum: strength,
			}),
		});
	}
	const small = screenParams(half);
	const screen = screenParams({ width, height });
	const isolated = graph.stage({
		...half,
		source: fragment({ bytes: isolate }),
		inputs: {
			inputTexture: soften({ layer: base, strength: 40 }),
			highlightTexture: hot,
		},
		uniforms: { u_gap: 0.05, u_ScreenParams: small },
	});
	function rays() {
		const strength = 10 * blur;
		// The bypass samples the same target it clears, leaving a transparent streak layer.
		if (strength <= 0.01)
			return graph.stage({
				...half,
				source: layerShader({ body: "void main(){pixel=vec4(0.);}" }),
				inputs: {},
				uniforms: {},
			});
		const layer = graph.stage({
			...half,
			source: fragment({ bytes: streak }),
			inputs: { inputTexture: hot },
			uniforms: {
				u_sigma: 1.3,
				u_angleHorz: -3.4,
				u_angleVert: 115,
				u_ScreenParams: small,
			},
		});
		return soften({ layer, strength });
	}
	function aberration({
		angle,
		direction,
	}: {
		angle: number;
		direction: number;
	}) {
		const layer = graph.stage({
			source: fragment({ bytes: chroma }),
			inputs: { inputTexture: isolated },
			uniforms: {
				u_ScreenParams: screen,
				u_angle: angle,
				u_distance: distance * 50,
			},
		});
		return halfTarget({
			layer: directionPass({
				graph,
				...half,
				amount: 20,
				bytes: directional,
				layer,
				angle: direction,
			}),
		});
	}
	const halo = rays();
	const vertical = aberration({ angle: 115, direction: 155 });
	const horizontal = aberration({ angle: -3.4, direction: 93.4 });
	graph.stage({
		source: fragment({ bytes: blend }),
		inputs: {
			oriTexture: base,
			chromaTexture: vertical,
			chroma1Texture: horizontal,
			kiraTexture: halo,
			filterTexture: -1,
		},
		uniforms: {
			u_ScreenParams: screen,
			u_ghosting: ghost * 10,
			filterIntensity: filter,
		},
	});
	compositeLastLayer({ graph });
	return graph;
}

export function openDoubleGlow(session: LayerSession) {
	return openLayerSession({ ...session, graph: doubleGlowGraph(session) });
}
