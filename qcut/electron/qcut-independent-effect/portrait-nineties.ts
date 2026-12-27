import { camcorderDetail, camcorderTarget } from "./camcorder-detail.js";
import { layerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Settings {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}

export function ninetiesControls({
	width,
	height,
	values,
}: Omit<Settings, "shaders">) {
	const [sharpen, blur, horizontal, vertical, filter = 1] = values;
	const scale = 720 / Math.min(width, height);
	return {
		filter,
		detail: { sharpness: 1.5 * (sharpen ?? 0), blurStrength: blur ?? 0 },
		soft: (blur ?? 1) * 0.2,
		grid: {
			inputWidth: Math.trunc(width * scale),
			inputHeight: Math.trunc(height * scale),
		},
		sharpen: 3 * (sharpen ?? 1),
		shifts: {
			xOffset: horizontal === undefined ? 14.8 : 20 * (horizontal - 0.5),
			yOffset: vertical === undefined ? -3.4 : 20 * (vertical - 0.5),
		},
	};
}

export function ninetiesGraph({ width, height, shaders, values }: Settings) {
	if (shaders.length !== 11) throw new Error("Incomplete 90s camera material.");
	const graph = layerGraph({ width, height });
	const controls = ninetiesControls({ width, height, values });
	const [
		grade,
		blur,
		finish,
		xBlur,
		yBlur,
		chromatic,
		low,
		sharp,
		sparkle,
		overlay,
		noise,
	] = shaders;
	const u_ScreenParams = screenParams({ width, height });
	const graded = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputTexture: 0, filterBgTexture: -2 },
		uniforms: { intensity: controls.filter },
	});
	const texture = camcorderDetail({
		graph,
		layer: graded,
		blur,
		finish,
		...controls.detail,
		target: camcorderTarget({ width, height }),
		inputs: { oriTex: graded },
		uniforms: { low_intensity: 1 },
	});
	const rows = fragment({ bytes: xBlur }),
		columns = fragment({ bytes: yBlur });
	function diffuse({ layer, blurSize }: { layer: number; blurSize: number }) {
		for (const source of [rows, columns]) {
			layer = graph.stage({
				source,
				inputs: { inputImageTexture: layer },
				uniforms: { ...controls.grid, blurSize },
			});
		}
		return layer;
	}
	const base = diffuse({ layer: texture, blurSize: controls.soft });
	const signal = diffuse({ layer: base, blurSize: controls.soft * 2 });
	const offset = graph.stage({
		source: fragment({ bytes: chromatic }),
		inputs: { u_albedo: signal, skinSegTexture: -1 },
		uniforms: {
			u_ScreenParams,
			whiteH: 14.7,
			whiteS: -2.7,
			whiteB: 0.3,
			...controls.shifts,
		},
	});
	const detail = graph.stage({
		source: fragment({ bytes: low }),
		inputs: { inputImageTexture: offset },
		uniforms: controls.grid,
	});
	const sharpened = graph.stage({
		source: fragment({ bytes: sharp }),
		inputs: { inputImageTexture1: offset, inputImageTexture2: detail },
		uniforms: { u_ScreenParams, inputScale: 1, strength: controls.sharpen },
	});
	const screen = diffuse({ layer: sharpened, blurSize: controls.soft });
	const sparkleMap = graph.stage({
		// Contrast expansion can make the Sobel cell's luminance negative before gamma.
		source: fragment({ bytes: sparkle }).replace(
			/\bpow\(\s*gray\s*,/g,
			"pow(abs(gray),"
		),
		inputs: { u_albedo: screen, kiraTexture: -3 },
		uniforms: {
			kiraNum: 6,
			w: width,
			h: height,
			threshold: 1.5,
			faceProtect: 0,
		},
	});
	const glints = graph.stage({
		source: fragment({ bytes: overlay }),
		inputs: { u_albedo: screen, kira1Texture: sparkleMap },
		uniforms: {},
	});
	graph.stage({
		source: fragment({ bytes: noise }),
		inputs: { u_albedo: glints, _MainTex: -4 },
		uniforms: { u_ScreenParams },
	});
	compositeLastLayer({ graph });
	return graph;
}
