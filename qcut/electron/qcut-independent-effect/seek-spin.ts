import { glareSpinGraph } from "./seek-glare-spin.js";
import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { SEEK_SPIN_PRESETS } from "./seek-spin-presets.js";
import { compositeLastLayer } from "./source-composite.js";

export type SpinKind = (typeof SEEK_SPIN_PRESETS)[number]["kind"];
export function isSpin(kind: string): kind is SpinKind {
	return SEEK_SPIN_PRESETS.some((p) => p.kind === kind);
}

export function spinControls({ values }: Pick<LayerSession, "values">) {
	const [intensity = 1, size, centerX = 0.5, centerY = 0.5, light, filter] =
		values;
	// Before the first slider event the scene supplies its own values.
	const outer =
		size === undefined ? 0.35 : Math.max(0, (1 - size / 0.65) * 1.5);
	const inner = size === 0 ? outer : Math.max(0, outer - 0.4);
	return {
		intensity,
		zone: { centerX, centerY, sizeIns_1: inner, sizeIns_2: outer },
		brightness: light === undefined ? 0.9 : light * 3,
		opacity: filter === undefined ? 0.35 : filter * 0.875,
	};
}

export function spinGraph({
	width,
	height,
	values,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "data">) {
	const { intensity, zone, brightness, opacity } = spinControls({ values });
	const graph = layerGraph({ width, height });
	const [
		initial,
		bokeh,
		radial,
		soften,
		sharpen,
		offset,
		lens,
		grade,
		...glow
	] = materialStages({ data });
	const focus = { ...zone, u_ScreenParams: screenParams({ width, height }) };
	// The size endpoints collapse the feather. GLSL smoothstep has no defined value at equal edges.
	function focusSource({ bytes }: { bytes: Buffer }) {
		const source = fragment({ bytes });
		return zone.sizeIns_1 === zone.sizeIns_2
			? source.replace(
					/smoothstep\(sizeIns_1,sizeIns_2,dis\)/g,
					"float(dis > sizeIns_1)"
				)
			: source;
	}
	let layer = 0;
	// The intervening two separable passes have a fixed zero radius and zero mix.
	for (const [bytes, timeIntensity, blurIntensity] of [
		[initial, 1, 0.8],
		[bokeh, intensity, 1.8],
		[bokeh, intensity, 1],
	] as const) {
		if (timeIntensity < 0.01) continue;
		layer = graph.stage({
			source: focusSource({ bytes }),
			inputs: { u_albedo: layer },
			uniforms: { ...focus, timeIntensity, blurIntensity, lightIns: 1 },
		});
	}
	const spun = graph.stage({
		source: focusSource({ bytes: radial }),
		inputs: { u_InputTex: layer },
		uniforms: { ...focus, u_Quality: 50, u_Amount: 12.5 * intensity },
	});
	const refracted = graph.stage({
		source: focusSource({ bytes: lens }),
		inputs: { u_InputTex: spun },
		uniforms: {
			...focus,
			u_Center: [0.5, 0.5],
			u_Radius: 111,
			u_Convergence: 12,
		},
	});
	const smooth = graph.stage({
		source: fragment({ bytes: soften }),
		inputs: { inputImageTexture: refracted },
		uniforms: { inputWidth: width, inputHeight: height },
	});
	const detail = graph.stage({
		source: focusSource({ bytes: sharpen }),
		inputs: { inputImageTexture1: refracted, inputImageTexture2: smooth },
		uniforms: { ...focus, strength: 0.1, inputScale: 1 },
	});
	const shifted = graph.stage({
		source: focusSource({ bytes: offset }),
		inputs: { inputImageTexture: detail },
		uniforms: { ...focus, offset_x: 0.016, offset_y: 0.016 },
	});
	const filtered = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: shifted, inputImageTexture2: -1 },
		uniforms: { uniAlpha: opacity, flipY: 0 },
	});
	const w = Math.min(360, width);
	splitChannelGlow({
		plan: { width, height, graph },
		layer: filtered,
		materials: glow,
		brightness: () => brightness,
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		threshold: 0.5,
		spread: 0.02,
		color: [182 / 255, 1 / 255, 1 / 255],
		mirror: true,
	});
	compositeLastLayer({ graph });
	return graph;
}

export function openSpin({
	kind,
	...session
}: LayerSession & { kind: SpinKind }) {
	if (!isSpin(kind)) throw new Error("Unsupported spin material.");
	return openLayerSession({
		...session,
		graph: kind === "glare-spin" ? glareSpinGraph(session) : spinGraph(session),
	});
}
