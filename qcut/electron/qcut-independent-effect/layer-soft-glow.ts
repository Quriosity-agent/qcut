import { blurKernel, referenceSize, resampleBlur } from "./layer-blur.js";
import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface GlowOptions {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	materials: readonly Buffer[];
	threshold: number | ((f: FrameTime) => number);
	thresholdType?: number;
	smooth?: number;
	grayscale?: number;
	thresholdHigh?: number;
	exposure: number | ((f: FrameTime) => number);
	quality: number;
	amount: number;
	color?: [number, number, number];
}

export function softGlow({
	graph,
	layer,
	width,
	height,
	materials,
	threshold,
	thresholdHigh = 1,
	thresholdType = 0,
	smooth = 0,
	grayscale = 0,
	exposure,
	quality,
	amount,
	color = [1, 1, 1],
}: GlowOptions) {
	const [key, x, y, blend] = materials;
	const { scale, samples } = blurKernel({ amount, quality, direction: true });
	const radius = (referenceSize({ width, height }) * amount) / 1000;
	const intensity = Math.min(1, amount / 20) ** 2;
	const light =
		typeof exposure === "function"
			? (f: FrameTime) => [exposure(f) * intensity]
			: undefined;
	const replace = light ? { u_exposure: "qClock.x" } : undefined;
	const gain: Record<string, number> =
		typeof exposure === "number" ? { u_exposure: exposure * intensity } : {};
	const dynamic = typeof threshold === "function";
	const render = () => {
		const highlights = graph.stage({
			source: fragment({
				bytes: key,
				replace: dynamic ? { u_thresholdLow: "qClock.x" } : undefined,
			}),
			clock: dynamic ? (f) => [threshold(f)] : undefined,
			inputs: { u_inputTexture: layer },
			uniforms: {
				...(dynamic ? {} : { u_thresholdLow: threshold }),
				u_thresholdHigh: thresholdHigh,
				u_thresholdSmooth: smooth,
				u_grayScale: grayscale,
				u_thresholdType: thresholdType,
			},
		});
		const { size, reduced } = resampleBlur({
			graph,
			layer: highlights,
			width,
			height,
			scale,
		});
		let image = reduced;
		for (const axis of ["X", "Y"]) {
			const distance = radius / (axis === "X" ? width : height);
			image = graph.stage({
				...size,
				source: fragment({
					bytes: axis === "X" ? x : y,
					replace: axis === "Y" ? replace : undefined,
				}),
				clock: axis === "Y" ? light : undefined,
				inputs: { u_inputTexture: image },
				uniforms: {
					["u_sample" + axis]: samples,
					["u_sigma" + axis]: distance / 2.5,
					["u_step" + axis]: distance / Math.max(samples, 0.00001),
					...(axis === "Y" ? gain : {}),
				},
			});
		}
		return image;
	};
	const image = light
		? graph.during({ visible: (f) => light(f)[0] > Math.fround(1e-5), render })
		: render();
	return graph.stage({
		source: fragment({ bytes: blend, replace }),
		clock: light,
		inputs: { u_inputTexture: layer, u_glowTexture: image },
		uniforms: { ...gain, u_glowColor: color, u_displayGlow: 0 },
	});
}
