import {
	camcorderDetail,
	camcorderDiffusion,
	camcorderEdge,
} from "./camcorder-detail.js";
import { ccdHighlights } from "./ccd-highlight.js";
import {
	layerShader,
	layerGraph,
	type LayerGraph,
} from "./layer-composition.js";
import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment, materialStages, openGraphSession } from "./seek-graph.js";
import { SEEK_LOW_CCD_PRESETS } from "./seek-low-ccd-presets.js";
import { selectStrip } from "./seek-stream.js";
import { compositeLastLayer } from "./source-composite.js";

interface Size {
	width: number;
	height: number;
}
interface Plan {
	graph: LayerGraph;
	shaders: Buffer[];
}
export function ccdBorder({ width, height }: Size) {
	const strips = SEEK_LOW_CCD_PRESETS[0].streams[1].strips;
	const frame = selectStrip({ strips, width, height, nearest: true });
	const ratio = width / height / (frame.width / frame.height);
	const x = 0.499 * Math.min(1, 1 / ratio);
	const y = 0.499 * Math.min(1, ratio);
	return {
		u_src_border: [0.499, 0.499, 0.499, 0.499],
		u_dst_border: [x, y, x, y],
	};
}

function ccdSignal({
	graph,
	shaders,
	layer,
	grid,
	amount,
}: { layer: number; grid: Size; amount: number } & Plan) {
	if (amount < 0.01) return layer;
	const uniforms = { imageWidth: grid.width, imageHeight: grid.height };
	const lines = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { inputImageTexture: layer },
		uniforms: {
			...uniforms,
			interlaced: 0,
			interlacedLine: 2,
			interlacedLight: 0,
		},
	});
	// The camera's zero chroma-level divisor yields black at full texture.
	// Resolve that endpoint explicitly before converting luminance to bytes.
	const shift = graph.stage({
		source: layerShader({
			body: `
uniform sampler2D frame;
uniform float amount;
void main() {
 vec4 base=texture(frame,vUv);
 pixel=mix(base,vec4(0.,0.,0.,base.a),amount);
}`,
		}),
		inputs: { frame: lines },
		uniforms: { amount },
	});
	return graph.stage({
		source: fragment({ bytes: shaders[6] }).replace(
			"#if INVERTLIGHT == 1",
			"#if 0"
		),
		inputs: { inputImageTexture: shift },
		uniforms: {
			...uniforms,
			lightNoise: Math.floor(67 * amount),
			darkNoise: 0,
		},
	});
}

function ccdSensor({
	graph,
	shaders,
	width,
	height,
	texture,
	filter,
}: Plan & Size & { texture?: number; filter?: number }) {
	const unit = Math.min(width, height) / 720;
	const w = width / unit,
		h = height / unit;
	const grid = { width: Math.trunc(w), height: Math.trunc(h) };
	const portrait = { width: 720, height: 1280 };
	const target = { width: 348, height: 619 };
	const [blur, finish, screen, warm] = shaders;
	const softened = camcorderDetail({
		graph,
		layer: 0,
		blur,
		finish,
		target,
		grid,
		detailGrid: portrait,
		finishGrid: portrait,
		sharpness: 1.5,
		inputs: { srcTexture: 0 },
		uniforms: { uniAlpha: 1 - (texture ?? 0) },
	});
	const dithered = graph.stage({
		...target,
		source: fragment({ bytes: screen }),
		inputs: { inputImageTexture: softened, _MainTex: -1 },
		uniforms: {
			alphaFactor: (texture ?? 0) * 1.3,
			baseTexWidth: 720,
			baseTexHeight: 720,
			fullBlendTexSize: [360, 360],
			direction: [0, 0],
		},
	});
	const graded = graph.stage({
		...pairedShaders({ fragment: warm, vertex: shaders[5] }),
		inputs: { inputImageTexture: dithered, inputImageTexture2: -2 },
		uniforms: { uniAlpha: filter ?? 0 },
	});
	const signal = ccdSignal({
		graph,
		shaders,
		layer: graded,
		grid,
		amount: texture ?? 1,
	});
	const strength = texture ?? 0.6;
	const detail = camcorderDetail({
		graph,
		layer: signal,
		blur,
		finish: shaders[7],
		target: { width: Math.trunc(w * 0.5), height: Math.trunc(h * 0.5) },
		grid,
		detailGrid: { width: 570, height: 1013 },
		radii: [2, 5, 2, 5],
		sharpness: 1.5,
		inputs: { inputImageTextureSrc: signal },
		uniforms: { Alpha: strength },
	});
	const aspect = 500 / 281;
	const long = Math.max(w, h),
		short = Math.min(w, h);
	const vignette = graph.stage({
		...pairedShaders({ fragment: shaders[8], vertex: shaders[9] }),
		inputs: { u_base: detail, u_src1: -4 },
		uniforms: {
			alphaFactor: strength,
			u_screen_size: [w, h],
			u_size1: [Math.max(short * aspect, long), Math.max(short, long / aspect)],
			u_angle1: w < h ? 90 : 0,
		},
	});
	const image = graph.stage({
		source: fragment({ bytes: shaders[10] }),
		inputs: { inputImageTexture: vignette },
		uniforms: {
			texelWidthOffset: 1 / 720,
			texelHeightOffset: 1 / 1280,
			strength: 1.74,
		},
	});
	return graph.stage({
		source: fragment({ bytes: shaders[11] }),
		inputs: { inputImageTexture: image, inputImageTexture2: -3 },
		uniforms: { uniAlpha: filter === undefined ? 1 : filter * 0.5 },
	});
}

function ccdDiffusion({ graph, shaders, layer }: Plan & { layer: number }) {
	const [edge, blur, merge, finish, edgeVertex, blurVertex] = shaders.slice(12);
	const edgeTex = camcorderEdge({
		graph,
		layer,
		edge,
		blur,
		edgeVertex,
		blurVertex,
	});
	const edgedTex = graph.stage({
		source: fragment({ bytes: merge }),
		inputs: { baseTex: layer, edgeTex },
		uniforms: { edgeInt: 1.5, cutoff: 0.8, bloomInt: 4 },
	});
	const bluredTex = camcorderDiffusion({
		graph,
		layer: edgedTex,
		blur,
		blurVertex,
		radius: 3,
	});
	return graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { baseTex: layer, edgedTex, bluredTex },
		uniforms: { softenInt: 0.6, sharpenInt: 1, geInt: 1, u_alpha: 0.4 },
	});
}

export function lowCcdGraph({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & { shaders: Buffer[] }) {
	if (shaders.length !== 28) throw new Error("Incomplete CCD material.");
	const [texture, luminance = 0.55, size = 0.05, filter, opacity = 1] = values;
	const graph = layerGraph({ width, height });
	const original = ccdSensor({
		graph,
		width,
		height,
		shaders,
		texture,
		filter,
	});
	const layer = ccdDiffusion({ graph, shaders, layer: original });
	const rays = ccdHighlights({
		graph,
		width,
		height,
		layer,
		original,
		shaders: shaders.slice(18, 27),
		luminance,
		size,
	});
	graph.stage({
		source: fragment({ bytes: shaders[27] }),
		inputs: { u_base: rays, u_src1: -5 },
		uniforms: { u_opacity1: opacity, ...ccdBorder({ width, height }) },
	});
	compositeLastLayer({ graph });
	return graph;
}

export function openLowCcd({ ...session }: LayerSession) {
	const graph = lowCcdGraph({ ...session, shaders: materialStages(session) });
	return openGraphSession({
		...session,
		nearestAspect: true,
		premultiply: { name: "*", rounding: "byte" },
		passes: graph.passes.map(({ clockSlot: _, ...pass }) => pass),
		clock: () => [],
	});
}
