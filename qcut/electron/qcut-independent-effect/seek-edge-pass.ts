import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

// The weight sum uses the unscaled exponential. Rounding the sample weight
// first shifts a few edge pixels by one byte before sharpening and FXAA.
export function gaussianEdgeSource({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes });
	if (!source.includes("normpdf")) return source;
	const weight =
		/weight\s*=\s*normpdf\(float\(i\)\s*\/\s*s\s*\*\s*15\.0,\s*sigma\);/;
	const add = /sum_weight\s*\+=\s*weight\s*\*\s*2\.0;/;
	if (
		!/float\s+sigma\s*=\s*4\.0;/.test(source) ||
		!weight.test(source) ||
		!add.test(source)
	)
		throw new Error("Unexpected edge blur kernel.");
	return source
		.replace(
			weight,
			`
 float distanceRatio=float(i)/s;
 float gaussianWeight=exp((distanceRatio*(-7.5))*(distanceRatio*15.)*.0625);
 weight=gaussianWeight*.099735;`
		)
		.replace(add, "sum_weight=fma(gaussianWeight,.19947,sum_weight);");
}
// The second convolution blends before RGBA8 quantization. Its red halo can carry light at zero alpha.
function screenBlur({ source }: { source: string }) {
	const entry = /void\s+main\s*\(\s*\)/;
	if (!entry.test(source)) throw new Error("Missing glow blur entry point.");
	return (
		source.replace(entry, "void blurLight()") +
		`
uniform sampler2D baseFrame;
void main(){
 blurLight();
 pixel+=texture(baseFrame,vUv)*(1.-pixel);
}`
	);
}

export function blurPair({
	graph,
	width,
	height,
	blur,
	input,
	scale,
	count,
	step = 1,
	screenOver,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	blur: Buffer;
	input: number;
	scale: number;
	count: number;
	step?: number;
	screenOver?: number;
}) {
	let texture = input;
	const source = gaussianEdgeSource({ bytes: blur });
	for (const angle of [0, 90]) {
		const ratio = angle === 0 && scale !== 1 ? 0.5 : scale;
		const size = {
			width: Math.max(1, Math.floor(width * ratio)),
			height: Math.max(1, Math.floor(height * ratio)),
		};
		const base = angle === 90 ? screenOver : undefined;
		texture = graph.stage({
			...size,
			source: base === undefined ? source : screenBlur({ source }),
			inputs: {
				u_InputTex: texture,
				...(base === undefined ? {} : { baseFrame: base }),
			},
			uniforms: {
				u_Angle: angle,
				u_Steps: step,
				GLOWSAMPLE: count,
				u_ScreenParams: screenParams(size),
			},
		});
	}
	return texture;
}
export function screenParams({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	return [width, height, 1 + 1 / width, 1 + 1 / height];
}
export function sobelSource({ bytes }: { bytes: Buffer }) {
	// Reducing RGB first preserves a grayscale edge at half-byte boundaries.
	return fragment({ bytes })
		.replace(
			/0\.333\s*\*\s*(g[xy])\.r\s*\+\s*0\.333\s*\*\s*\1\.g\s*\+\s*0\.333\s*\*\s*\1\.b/g,
			".333*(($1.r+$1.g)+$1.b)"
		)
		.replace(/\bx\s*\*\s*x\s*\+\s*y\s*\*\s*y\b/g, "fma(x,x,y*y)")
		.replace(/\bgx\s*\*\s*gx\s*\+\s*gy\s*\*\s*gy\b/g, "fma(gx,gx,gy*gy)");
}

// Scale as a rational. 180 * 0.7 rounds just below 126 in JavaScript.
export function reducedEdgeSize({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	return {
		width: Math.max(1, Math.floor((width * 7) / 10)),
		height: Math.max(1, Math.floor((height * 7) / 10)),
	};
}
export function edgeSharpen({
	graph,
	width,
	height,
	materials,
	layer,
	samples,
	edgeSamples = 30,
	faceMask,
	quantity,
	corner,
	fullSizeBlur,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	materials: readonly Buffer[];
	layer: number;
	samples: number;
	edgeSamples?: number;
	faceMask?: number;
	quantity: number | ((frame: FrameTime) => number);
	fullSizeBlur?: Buffer;
	corner?: { image: number; amount: number };
}) {
	const [edge, blur, finish] = materials;
	const mapSize = corner
		? reducedEdgeSize({ width, height })
		: { width, height };
	const edgeMap = graph.stage({
		...mapSize,
		source: sobelSource({ bytes: edge }),
		inputs: { inputImageTexture: layer },
		uniforms: {
			u_ScreenParams: screenParams(mapSize),
			brightness: 1,
			grayColor: 1,
			upperLimit: 0,
			lowerLimit: 0,
		},
	});
	const pair = { graph, width, height, blur };
	const edgeTex = blurPair({
		...pair,
		input: edgeMap,
		scale: fullSizeBlur ? 1 : corner ? 0.5 : 0.3,
		count: edgeSamples,
	});
	const blurTex = blurPair({
		...pair,
		input: layer,
		blur: fullSizeBlur ?? blur,
		scale: fullSizeBlur ? 1 : 0.5,
		count: samples,
	});
	return graph.stage({
		source: fragment({
			bytes: finish,
			replace:
				typeof quantity === "number" ? undefined : { quantity: "qClock.x" },
		}),
		clock: typeof quantity === "number" ? undefined : (f) => [quantity(f)],
		inputs: {
			edgeTex,
			blurTex,
			u_albedo: layer,
			...(faceMask === undefined ? {} : { faceTex: faceMask }),
			...(corner ? { darkCornerTex: corner.image } : {}),
		},
		uniforms: {
			...(typeof quantity === "number" ? { quantity } : {}),
			...(corner ? { darkCornerAlpha: corner.amount } : {}),
		},
	});
}
