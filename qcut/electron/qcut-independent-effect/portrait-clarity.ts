import { blurSize, referenceSize } from "./layer-blur.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { strongSharpen } from "./layer-strong-sharpen.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Settings {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}

export function clarityControls({ values }: Pick<Settings, "values">) {
	const [
		luminance = 0.5,
		filter = 1,
		sharpen = 1,
		blur = 1,
		range,
		size = 0.5,
		soft,
	] = values;
	return {
		filter,
		taps: 10.2 * sharpen,
		amount: 0.15 * sharpen,
		edge: 7.5 * blur,
		glow: 1.4 * luminance,
		radius: 398 * size,
		threshold: range === undefined ? 0.75 : 0.75 * (0.5 + 0.83 * range),
		spread: Math.sqrt(soft === undefined ? 0.1 : 0.3 * soft),
	};
}

export function clarityStep({
	radius,
	level,
}: {
	radius: number;
	level: number;
}) {
	const distance = radius * 2 ** (level - 7);
	const limit =
		level < 2
			? 1
			: level === 2
				? 2
				: level === 3
					? 4
					: Number.POSITIVE_INFINITY;
	const downsample = Math.min(limit, Math.max(1, distance / 4));
	return { u_Strength: distance / downsample, u_DownSample: downsample };
}

interface Glow extends Omit<Settings, "values"> {
	graph: LayerGraph;
	controls: ReturnType<typeof clarityControls>;
}

function clarityGlow({ width, height, graph, shaders, controls }: Glow) {
	const [highlight, blur, blend] = shaders;
	const half = blurSize({ width, height, scale: 0.5 });
	const quarter = blurSize({ width, height, scale: 0.25 });
	let light = graph.stage({
		...half,
		source: fragment({ bytes: highlight }),
		inputs: { u_InputTex: 0 },
		uniforms: {
			u_threshold: controls.threshold,
			u_thresholdSmooth: controls.spread,
			u_exposure: 1,
			u_tintColor: [1, 1, 1, 1],
		},
	});
	const source = fragment({ bytes: blur });
	const inputs: Record<string, number> = { u_InputTex: 0 };
	for (let level = 0; level < 8; level++) {
		const size = level < 3 ? half : quarter;
		const step = clarityStep({ radius: controls.radius, level });
		for (const angle of [0, 90]) {
			light = graph.stage({
				...size,
				source,
				inputs: { u_InputTex: light },
				uniforms: {
					...step,
					u_gamma: 1,
					u_Angle: angle,
					u_ScreenParams: screenParams(size),
				},
			});
		}
		inputs[`u_GlowBlurTex${level + 1}`] = light;
	}
	return graph.stage({
		source: fragment({ bytes: blend }),
		inputs,
		uniforms: { u_GlowIntensity: controls.glow, u_gamma: 1, u_blendType: 0 },
	});
}

function smoothEdges({
	graph,
	width,
	height,
	controls,
	shaders,
	layer,
}: Glow & { layer: number }) {
	const [x, y] = shaders.slice(4);
	const distance = (2 * referenceSize({ width, height })) / 1000;
	for (const axis of ["X", "Y"]) {
		const step = distance / (axis === "X" ? width : height);
		layer = graph.stage({
			source: fragment({ bytes: axis === "X" ? x : y }),
			inputs: { u_inputTexture: layer },
			uniforms: {
				["u_sample" + axis]: controls.edge,
				["u_sigma" + axis]: (controls.edge * step) / 2.5,
				["u_step" + axis]: step,
				u_sigmaColor: 0.04,
			},
		});
	}
	return layer;
}

export function clarityGraph({ width, height, values, shaders }: Settings) {
	if (shaders.length !== 9) throw new Error("Incomplete clarity material.");
	const graph = layerGraph({ width, height });
	const controls = clarityControls({ values });
	const plan = { graph, width, height, shaders, controls };
	const source = fragment({ bytes: shaders[3] });
	function grade({
		inputImageTexture,
		inputImageTexture2,
		uniAlpha,
	}: {
		inputImageTexture: number;
		inputImageTexture2: number;
		uniAlpha: number;
	}) {
		return graph.stage({
			source,
			inputs: { inputImageTexture, inputImageTexture2 },
			uniforms: { uniAlpha, flipY: 0 },
		});
	}
	const light = clarityGlow(plan);
	const base = grade({
		inputImageTexture: light,
		inputImageTexture2: -2,
		uniAlpha: 1,
	});
	const edges = smoothEdges({ ...plan, layer: base });
	const detail = strongSharpen({
		graph,
		width,
		height,
		layer: edges,
		range: 1,
		taps: controls.taps,
		amount: () => controls.amount,
		materials: shaders.slice(6, 8),
	});
	const inputTexture = grade({
		inputImageTexture: detail,
		inputImageTexture2: -3,
		uniAlpha: controls.filter,
	});
	graph.stage({
		source: fragment({ bytes: shaders[8] }),
		inputs: {
			inputTexture,
			filterBgTexture: -4,
			filterSkinTexture: -5,
			ganTexture: -1,
		},
		uniforms: { intensity: controls.filter },
	});
	compositeLastLayer({ graph });
	return graph;
}
