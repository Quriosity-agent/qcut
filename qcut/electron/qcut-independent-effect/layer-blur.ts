import { fragment } from "./seek-graph.js";
import {
	layerShader,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";

interface Size {
	width: number;
	height: number;
}
interface BlurPlan extends Size {
	graph: LayerGraph;
	layer: number;
	quality?: number;
}
type Strength = number | ((frame: FrameTime) => number);
const gaussian = [
	[30, 0.5, 2, 0.78],
	[100, 0.5, 10, 0.66],
	[200, 0.25, 50, 0.7],
	[1000, 0.125, 80, 0.8],
] as const;
const directional = [
	[10, 0.8, 0, 1],
	[50, 0.7, 2, 0.78],
	[200, 0.5, 10, 0.66],
	[500, 0.25, 60, 0.7],
	[1000, 0.125, 100, 0.8],
] as const;

export function blurKernel({
	amount,
	quality = 0.5,
	direction = false,
}: {
	amount: number;
	quality?: number;
	direction?: boolean;
}) {
	const rows = direction ? directional : gaussian;
	const strength = Math.min(1000, Math.max(0, amount));
	const row = rows.find(([limit]) => strength <= limit);
	if (!row) throw new RangeError("Invalid blur strength.");
	const [, scale, bias, weight] = row;
	const count = (strength * scale + bias) * weight;
	const gain = quality < 0.5 ? 10 ** (2 * quality - 1) : 4 * quality - 1;
	return {
		scale,
		samples: (count < 2 ? Math.floor(count + 0.5) : count) * gain,
	};
}

const resampleSource = layerShader({
	body: "uniform sampler2D original; void main(){pixel=texture(original,vUv);}",
});
export function blurSize({ width, height, scale }: Size & { scale: number }) {
	return {
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	};
}
export function resampleBlur({
	graph,
	layer,
	width,
	height,
	scale,
	frameScale,
}: BlurPlan & { scale: number; frameScale?: (frame: FrameTime) => number }) {
	const size = blurSize({ width, height, scale });
	const reduced = graph.stage({
		...size,
		clockSize: !!frameScale,
		clock: frameScale
			? (frame) => {
					const target = blurSize({ width, height, scale: frameScale(frame) });
					return [0, 0, 0, 0, 0, 0, target.width, target.height];
				}
			: undefined,
		source: resampleSource,
		inputs: { original: layer },
		uniforms: {},
	});
	return { size, reduced };
}
export function referenceSize({ width, height }: Size) {
	return Math.max(Math.min(width, height), Math.max(width, height) * 0.5);
}
function screen({ width, height }: Size) {
	return [width, height, 1 + 1 / width, 1 + 1 / height];
}
export function directionPass({
	amount,
	angle,
	exposure = 1,
	bytes,
	...plan
}: BlurPlan & {
	amount: Strength;
	angle: number;
	exposure?: number;
	bytes: Buffer;
}) {
	const { width, height, quality, graph, layer } = plan;
	const theta = ((-angle - 90) * Math.PI) / 180,
		base = referenceSize(plan);
	function settings(strength: number) {
		const { scale, samples } = blurKernel({
			amount: strength,
			quality,
			direction: true,
		});
		const step = strength / 1000 / Math.max(samples, 0.00001);
		return {
			scale,
			u_stepX: (step * Math.cos(theta) * base) / width,
			u_stepY: (step * Math.sin(theta) * base) / height,
			u_sample: samples,
			u_sigma: strength / 3000,
		};
	}
	const uniforms = {
		u_ScreenParams: screen(plan),
		u_spaceDither: 0,
		u_borderType: 0,
		u_directionNum: 1,
		u_exposure: exposure,
	};
	if (typeof amount === "number") {
		const { scale, ...params } = settings(amount);
		const { reduced } = resampleBlur({ ...plan, scale });
		return graph.stage({
			source: fragment({ bytes }),
			inputs: { u_inputTexture: reduced },
			uniforms: { ...uniforms, ...params },
		});
	}
	const { reduced } = resampleBlur({
		...plan,
		scale: directional[0][1],
		frameScale: (f) => settings(amount(f)).scale,
	});
	return graph.stage({
		source: fragment({
			bytes,
			replace: {
				u_stepX: "qClock.x",
				u_stepY: "qClock.y",
				u_sample: "qClock.z",
				u_sigma: "qClock.w",
			},
		}),
		inputs: { u_inputTexture: reduced },
		uniforms,
		clock: (f) => {
			const { u_stepX, u_stepY, u_sample, u_sigma } = settings(amount(f));
			return [u_stepX, u_stepY, u_sample, u_sigma];
		},
	});
}

function radiusAt({
	frame,
	strength,
}: {
	frame: FrameTime;
	strength: Strength;
}) {
	const value = typeof strength === "number" ? strength : strength(frame);
	return value <= 0.01 ? 0 : value;
}

export function gaussianPass({
	strength,
	maximum,
	x,
	y,
	...plan
}: BlurPlan & {
	strength: Strength;
	maximum: number;
	x: Buffer;
	y: Buffer;
}) {
	const { width, height, layer, graph, quality } = plan;
	if (maximum <= 0.01) return layer;
	const base = referenceSize(plan);
	// Tracks crossing a scale boundary share one pair of targets. Charge their
	// largest supported size up front, then shrink only on kernel boundaries.
	const variable = maximum > 100 && typeof strength !== "number";
	const scale =
		typeof strength === "number"
			? blurKernel({ amount: strength, quality }).scale
			: 0.5;
	const { size, reduced } = resampleBlur({
		...plan,
		scale,
		frameScale: variable
			? (frame) =>
					blurKernel({ amount: radiusAt({ frame, strength }), quality }).scale
			: undefined,
	});
	let input = reduced;
	for (const horizontal of [true, false]) {
		const axis = horizontal ? "X" : "Y";
		const source = fragment({
			bytes: horizontal ? x : y,
			replace: {
				...(variable
					? { u_ScreenParams: "vec4(qExtra.zw,1.+1./qExtra.zw)" }
					: {}),
				["u_sample" + axis]: "qClock.x",
				["u_sigma" + axis]: "qClock.y",
				u_stepX: "qClock.z",
				u_stepY: "qClock.w",
			},
		});
		input = graph.stage({
			...size,
			clockSize: variable,
			source,
			inputs: { u_inputTexture: input },
			uniforms: {
				...(variable ? {} : { u_ScreenParams: screen(size) }),
				u_spaceDither: 0,
				u_borderType: 0,
				u_blurAlpha: 1,
				u_gamma: 2.2,
				u_inverseGammaCorrection: 1,
			},
			clock: (frame) => {
				const amount = radiusAt({ frame, strength });
				const kernel = blurKernel({ amount, quality });
				const radius = (amount * base) / 1000;
				const distance = radius / Math.max(kernel.samples, 0.00001);
				const target = blurSize({ width, height, scale: kernel.scale });
				return [
					kernel.samples,
					radius / (horizontal ? width : height) / 2.5,
					distance / width,
					distance / height,
					...(variable ? [0, 0, target.width, target.height] : []),
				];
			},
		});
	}
	return graph.stage({
		inputs: { original: layer, blurred: input },
		uniforms: {},
		clock: (frame) => [radiusAt({ frame, strength })],
		source: layerShader({
			body: `uniform sampler2D original,blurred;
 void main(){
    if(qClock.x<=0.)pixel=texture(original,vUv);
    else pixel=texture(blurred,vUv);
 }`,
		}),
	});
}
