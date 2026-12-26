import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

export function blossomLens({
	width,
	height,
	blur,
}: {
	width: number;
	height: number;
	blur: number;
}) {
	const inputWidth = width < height ? 720 : (width / height) * 720;
	// The portrait script overwrites the reference width before scaling height.
	const inputHeight = width < height ? height : 720;
	return {
		resolution: [inputWidth / 2, inputHeight / 2],
		radii: {
			inputWidth: Math.trunc(inputWidth),
			inputHeight,
			blurSize: 0.6 * blur,
		},
		mysize: blur > 0.5 ? blur * 120 + 1 : 60,
		radius: Math.min(blur, 0.5),
	};
}

export function blossomMaterial({
	graph,
	width,
	height,
	coverage,
	controls,
	shaders,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	coverage: number;
	controls: number[];
	shaders: Buffer[];
}) {
	if (shaders.length !== 8 || controls.length !== 5)
		throw new Error("Incomplete blossom material.");
	const [, grade, horizontal, vertical, spiral, aperture, composite, place] =
		shaders;
	const [light, blur, filter, , size] = controls;
	const half = { width: Math.ceil(width / 2), height: Math.ceil(height / 2) };
	const lens = blossomLens({ width, height, blur });
	const matte = -9;
	const surface = graph.stage({
		...half,
		source: fragment({ bytes: grade })
			.replace("#version 300 es", "")
			.replace("in vec2 uv0;", "#define uv0 vUv")
			.replace("out vec4 fragColor;", "#define fragColor pixel"),
		inputs: {
			lipsMaskTexture: coverage,
			inputImageTexture: 0,
			filterBg: -4,
			filterLips: -5,
		},
		uniforms: { uniAlpha: filter },
	});
	const first = graph.stage({
		...half,
		source: fragment({ bytes: horizontal }),
		inputs: { inputImageTexture: surface },
		uniforms: lens.radii,
	});
	const background = graph.stage({
		...half,
		source: fragment({ bytes: vertical }),
		inputs: { inputImageTexture: first, oriTex: surface, mattingTex: matte },
		uniforms: lens.radii,
	});
	const bokeh = graph.stage({
		...half,
		...pairedShaders({ fragment: spiral, vertex: aperture }),
		inputs: { inputImageTexture: background, mattingTex: matte },
		uniforms: {
			iResolution: lens.resolution,
			mysize: lens.mysize,
			blurSize: lens.radius,
			ins: 0.07,
			BRIGHT_SPOT_TRESHOLD: 0,
		},
	});
	const edge = Math.max(width, height);
	const side = [edge, edge];
	graph.stage({
		...pairedShaders({ fragment: composite, vertex: place }),
		inputs: { u_base: bokeh, u_mask: matte, u_bg1: -6, u_fg1: -7, u_fg2: -8 },
		uniforms: {
			u_screen_size: [width, height],
			u_bg1_size: side,
			u_fg1_size: side,
			u_fg2_size: side,
			u_bg1_scale: 1 + size,
			u_fg1_scale: 1 + size,
			u_bg1_opacity: 1,
			u_fg1_opacity: 1,
			u_fg2_opacity: light,
		},
	});
}
