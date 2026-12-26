import type { PORTRAIT_LIGHTS } from "./portrait-light-presets.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { sequenceFrameIndex } from "./sequence.js";
interface Inputs {
	profile: (typeof PORTRAIT_LIGHTS)[number];
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}
export function portraitLightGraph({
	width,
	height,
	profile,
	values,
	shaders,
}: Inputs) {
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1)) ||
		shaders.length !== profile.shaders.length
	)
		throw new RangeError("Invalid portrait light inputs.");
	const graph = layerGraph({ width, height });
	const [soft = profile.defaultValue, intensity = profile.secondaryDefault] =
		values;
	const size = {
		width: Math.max(1, Math.floor(width * 0.15)),
		height: Math.max(1, Math.floor(height * 0.15)),
	};
	const screen = { inputWidth: width, inputHeight: height };
	const contour = graph.stage({
		...size,
		source: fragment({ bytes: shaders[0] }),
		inputs: { maskTex: -1 },
		uniforms: {
			...screen,
			treshold2: -4,
			intensity2: 2,
			lightColor: [1, 0.99, 0.81],
			range: 4.8 * soft,
		},
	});
	const horizontal = fragment({ bytes: shaders[1] });
	const vertical = ({ bytes }: { bytes: Buffer }) => {
		const coord = width > height ? "vUv" : "vUv.yx";
		const span = (9 * Math.max(width, height)) / (16 * Math.min(width, height));
		return fragment({ bytes })
			.replace(
				"#define v_ScreenSize vUv",
				`#define v_ScreenSize vec2(${width}.,${height}.)`
			)
			.replace(
				"#define particleUV vUv",
				`#define particleUV ((${coord}-.5)*vec2(${span},1.)+.5)`
			);
	};
	function spread({
		layer,
		blurSize,
		u_delay,
	}: {
		layer: number;
		blurSize: number;
		u_delay: number;
	}) {
		return graph.stage({
			...size,
			source: horizontal,
			inputs: { inputImageTexture: layer },
			uniforms: { ...screen, blurSize, u_delay },
		});
	}
	const softX = spread({ layer: contour, blurSize: 4, u_delay: 0.8 });
	const softY = graph.stage({
		...size,
		source: vertical({ bytes: shaders[2] }),
		inputs: { inputImageTexture: softX, inputImageTexture1: contour },
		uniforms: { blurSize: 4, u_delay: 0.8, intensityBlur: 0.025 },
	});
	const broad = spread({ layer: softY, blurSize: 8, u_delay: 0.9 });
	const light = graph.stage({
		source: vertical({ bytes: shaders[3] }),
		inputs: {
			inputImageTexture: broad,
			inputImageTexture2: softY,
			inputImageTexture1: 0,
			_MainTex: -2,
		},
		uniforms: {
			blurSize: 8,
			u_delay: 0.9,
			intensityBlur: 2.1,
			intensityBlur1: 1.9,
			intensityPar: 2,
			treshold1: 3,
			treshold2: 2.3,
			intensity0: 1.8,
			intensity1: 2,
			malpha: intensity,
		},
	});
	graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { u_InputTex: 0, u_OutputTex: light },
		uniforms: {},
	});
	const [
		{
			fps,
			strips: [{ frames }],
		},
	] = profile.streams;
	return {
		...graph,
		indices: ({ seconds }: { seconds: number }) => ({
			clips: [],
			streams: [sequenceFrameIndex({ profile: { frames, fps }, seconds })],
		}),
	};
}
