import { roundLattice } from "./seek-turbulence.js";
import { layerGraph } from "./layer-composition.js";
import { seekSeconds } from "./effect-clock.js";
import { fragment, type Stage } from "./seek-graph.js";

function voltageFragment({
	bytes,
	replace,
}: {
	bytes: Buffer;
	replace?: Record<string, string>;
}) {
	return fragment({ bytes, replace })
		.replace(/#version\s+300\s+es/, "")
		.replace(/\bin\s+vec2\s+(uv0?)\s*;/g, "\n#define $1 vUv\n")
		.replace(
			/\bout\s+vec4\s+(glFragColor|fragColor)\s*;/g,
			"\n#define $1 pixel\n"
		);
}

function sampleGlow({
	source,
	sampler,
}: {
	source: string;
	sampler: "inputImageTexture" | "texScanLineGlow";
}) {
	return source
		.replace("in vec2 vUv;", "in vec2 vUv;\nuniform sampler2D qTail;")
		.replace(
			new RegExp(
				"\\btexture(?:2D)?\\(\\s*" + sampler + "\\s*,\\s*(\\w+)\\s*\\)",
				"g"
			),
			"(texture(" + sampler + ",$1)+texture(qTail,$1)/255.)"
		);
}

export function voltageGraph({
	width,
	height,
	values,
	shaders,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 10)
		throw new Error("Invalid portrait voltage material.");
	const [
		rotate = 0,
		colorOffset = 0.6,
		glowInt = 0.6,
		distortion = 0.6,
		speed = 0.33,
		thickness = 0.5,
	] = values;
	const [
		noise,
		threshold,
		resize,
		blur,
		scan,
		edge,
		split,
		density,
		radiance,
		finish,
	] = shaders;
	const graph = layerGraph({ width, height });
	// Only the noise quad binds its texture attribute in clip space.
	const texGlowNoise = graph.stage({
		source: roundLattice({ source: fragment({ bytes: noise }) }).replace(
			"#define uv0 vUv",
			"#define uv0 (2.*vUv-1.)"
		),
		inputs: {},
		uniforms: {
			u_ScreenParams: [width, height, 0, 0],
			u_Complexity: 4,
			u_Evolution: 0,
			u_Cycle: 0,
			u_Brightness: 0,
			u_Contrast: -0.6,
			u_Range: 0.1,
			u_Scale: [0.5, 0.5],
			u_Offset: [0, 0],
			u_Rotate: 0,
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_type: 0,
			u_fix_type: 0,
		},
	});
	const small = {
		width: Math.max(1, Math.floor(width / 5)),
		height: Math.max(1, Math.floor(height / 5)),
	};
	const dx = 1 / small.width;
	const dy = 1 / small.height;
	const downsample = ({ inputTexture }: { inputTexture: number }) =>
		graph.stage({
			...small,
			source: fragment({ bytes: resize }),
			inputs: { inputTexture },
			uniforms: { singleStepOffsetW: dx, singleStepOffsetH: dy },
		});
	const matte = graph.stage({
		...small,
		source: voltageFragment({ bytes: threshold }),
		inputs: { inputTexture: -1 },
		uniforms: { thresh: 0.1 },
	});
	const sigma = (Math.min(small.width, small.height) * glowInt) / 360;
	let texMask = downsample({ inputTexture: matte });
	for (const [texWOffset, texHOffset] of [
		[dx, 0],
		[0, dy],
	]) {
		texMask = graph.stage({
			...small,
			source: fragment({ bytes: blur }),
			inputs: { inputTexture: texMask },
			uniforms: { sigma, texWOffset, texHOffset },
		});
	}
	const limits = { srcMaxX: width - 1, srcMaxY: height - 1 };
	const angle = rotate * Math.PI * 2;
	const texScanDist = graph.stage({
		source: voltageFragment({ bytes: scan, replace: { time: "qClock.x" } }),
		inputs: {},
		uniforms: {
			...limits,
			cosVal: Math.cos(angle),
			sinVal: Math.sin(angle),
			period: 3 - (2.5 * (speed - 0.33)) / 0.67,
		},
		clock: (stamp) => [seekSeconds(stamp)],
	});
	const texScanLine = graph.stage({
		source: voltageFragment({ bytes: edge }),
		inputs: { texScanDist },
		uniforms: { maxX: width - 1, maxY: height - 1, thickness },
	});
	const texScanLineFlag = graph.stage({
		source: voltageFragment({ bytes: split }),
		inputs: { texScanLine, texMask },
		uniforms: { ...limits, complexity: distortion * 0.13 },
	});
	const line = downsample({ inputTexture: texScanLineFlag });

	// Truncate to the ten-bit mantissa of the light surface, then store its high byte
	// and residual separately so linear sampling preserves faint glow across four passes.
	const splitPrecision = ({
		source,
		inputs,
		uniforms,
	}: Pick<Stage, "source" | "inputs" | "uniforms">) => {
		const body = source.replace("void main", "void sampleLight");
		const part = ({ output }: { output: string }) =>
			graph.stage({
				...small,
				source: `${body}
void main(){
 sampleLight();
 vec4 light=uintBitsToFloat(floatBitsToUint(pixel) & uvec4(0xffffe000u));
 vec4 codes=clamp(light,0.,1.)*255.;
 pixel=${output};
}`,
				inputs,
				uniforms,
			});
		return {
			base: part({ output: "floor(codes)/255." }),
			tail: part({ output: "fract(codes)" }),
		};
	};
	let glow = splitPrecision({
		source: voltageFragment({ bytes: density }),
		inputs: { texScanLine: line },
		uniforms: { scrWidth: small.width, scrHeight: small.height },
	});
	for (const blurV of [0, 1, 0, 1]) {
		glow = splitPrecision({
			source: sampleGlow({
				source: fragment({ bytes: radiance }),
				sampler: "inputImageTexture",
			}),
			inputs: { inputImageTexture: glow.base, qTail: glow.tail },
			uniforms: {
				u_ScreenParams: [small.width, small.height],
				blurV,
				blur1Size: 70 / 1080,
				blur2Size: 30 / 1080,
				blur3Size: 20 / 1080,
				blur4Size: 15 / 1080,
			},
		});
	}
	graph.stage({
		source: sampleGlow({
			source: voltageFragment({ bytes: finish }),
			sampler: "texScanLineGlow",
		}),
		inputs: {
			texSrc: 0,
			texScanLineFlag,
			texScanLineGlow: glow.base,
			qTail: glow.tail,
			texColorMap: -3,
			texFilter: -2,
			texGlowNoise,
		},
		uniforms: { colorOffset, glowInt },
	});
	return graph;
}
