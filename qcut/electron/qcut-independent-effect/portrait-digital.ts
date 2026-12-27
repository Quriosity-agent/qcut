import { cameraEdgeGlow } from "./camera-edge-glow.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { camcorderNoise } from "./seek-camcorder.js";
import { fragment } from "./seek-graph.js";

interface DigitalCamera {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

export function digitalCameraSettings({
	width,
	height,
	values,
}: Omit<DigitalCamera, "shaders">) {
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		!values.every(
			(v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 1)
		)
	)
		throw new RangeError("Invalid digital camera parameters.");
	const [strength = 1, filter, blur = 0, luminance, sharpen = 0] = values;
	const short = Math.min(width, height);
	const detailScale = short / 720;
	const glowScale = Math.max(width, height) / 1080;
	const design = { width: width / glowScale, height: height / glowScale };
	return {
		detail: {
			inputWidth: Math.trunc(width / detailScale),
			inputHeight: Math.trunc(height / detailScale),
		},
		inputScale: Math.max(detailScale, 1 / detailScale),
		sharpness: sharpen * (width < height ? 6.25 : 3.75),
		softness: strength * 0.1,
		intensity: strength * 0.3,
		filter: filter === undefined ? 1 : filter * 1.7,
		preview: {
			width: Math.trunc((width / short) * 800),
			height: Math.trunc((height / short) * 800),
		},
		blur: blur * 0.75,
		stepX: detailScale / width,
		stepY: detailScale / height,
		light: luminance === undefined ? 1 : luminance * 0.5,
		design,
		blurSize: {
			width: Math.max(1, Math.trunc(design.width * 0.35)),
			height: Math.max(1, Math.trunc(design.height * 0.35)),
		},
	};
}

interface Plan {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	settings: ReturnType<typeof digitalCameraSettings>;
}

function softenDetail({ graph, shaders, settings }: Plan) {
	const [highlight, gaussian, detail, horizontal, vertical, blend] = shaders;
	const fixed = { width: 720, height: 1280 };
	const high = graph.stage({
		...fixed,
		source: fragment({ bytes: highlight }),
		inputs: { inputImageTexture: 0 },
		uniforms: {},
	});
	const low = graph.stage({
		...fixed,
		source: fragment({ bytes: gaussian }),
		inputs: { inputImageTexture: high },
		uniforms: settings.detail,
	});
	const sharp = graph.stage({
		source: fragment({ bytes: detail }),
		inputs: {
			inputImageTexture1: high,
			inputImageTexture2: low,
			inputImageTexture3: 0,
		},
		uniforms: { strength: settings.sharpness, inputScale: settings.inputScale },
	});
	let smooth = sharp;
	for (const bytes of [horizontal, vertical]) {
		smooth = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: smooth },
			uniforms: { ...settings.detail, blurSize: settings.softness },
		});
	}
	return graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { inputImageTexture: sharp, blurImageTexture: smooth },
		uniforms: { intensity: settings.intensity },
	});
}

function gradePreview({
	graph,
	shaders,
	settings,
	input,
	width,
	height,
}: Plan & { input: number; width: number; height: number }) {
	const [grade, resize, copy, grain, soft] = shaders.slice(6, 11);
	// The skin channel is a transparent 1x1 placeholder. The foreground matte is bound only at the last pass.
	const source = fragment({ bytes: grade }).replace("msk1.a", "0.0");
	const graded = graph.stage({
		source,
		inputs: { inputTexture: input, filterBgTexture: -2 },
		uniforms: { skinMaskAlpha: settings.filter },
	});
	const preview = graph.stage({
		...settings.preview,
		source: fragment({ bytes: resize }),
		inputs: { inputImageTexture: graded },
		uniforms: {},
	});
	const scaled = graph.stage({
		source: fragment({ bytes: copy }),
		inputs: { inputImageTexture: preview },
		uniforms: {},
	});
	let layer = camcorderNoise({
		graph,
		width,
		height,
		layer: scaled,
		bytes: grain,
		grain: 0.3,
		scale: 6.94,
		texture: -3,
	});
	for (const axis of [0, 1]) {
		layer = graph.stage({
			source: fragment({ bytes: soft }),
			inputs: { u_src: layer },
			uniforms: {
				u_intensity: settings.blur,
				u_step_x: axis === 0 ? settings.stepX : 0,
				u_step_y: axis === 1 ? settings.stepY : 0,
			},
		});
	}
	return layer;
}

export function digitalCameraGraph({
	width,
	height,
	values,
	shaders,
}: DigitalCamera) {
	if (shaders.length !== 18)
		throw new Error("Incomplete digital camera material.");
	const settings = digitalCameraSettings({ width, height, values });
	const graph = layerGraph({ width, height });
	const plan = { graph, shaders, settings };
	const detail = softenDetail(plan);
	const input = gradePreview({ ...plan, width, height, input: detail });
	const lit = cameraEdgeGlow({
		graph,
		input,
		shaders: shaders.slice(11, 17),
		design: settings.design,
		blurSize: settings.blurSize,
		intensity: () => settings.light,
	});
	graph.stage({
		source: fragment({ bytes: shaders[17] }),
		inputs: { u_InputTex: input, u_OutputTex: lit, u_MaskTex: -1 },
		uniforms: {},
	});
	return graph;
}
