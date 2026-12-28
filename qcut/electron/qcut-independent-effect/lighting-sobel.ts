import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, type Stage } from "./seek-graph.js";
import { topDownQuad } from "./source-composite.js";
function edgeSource({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replace(/varying\s+vec2 blurCoordinates\[9\];/, "uniform vec4 screen;")
		.replace(/blurCoordinates\[(\d)\]/g, (_, index: string) => {
			const k = Number(index);
			return `(vUv+8.*(screen.zw-1.)*vec2(${(k % 3) - 1},${Math.floor(k / 3) - 1}))`;
		});
}

// Rounding by one color level can exchange the ranks of distant pixels.
export function rankSource({
	source,
	expressions,
}: {
	source: string;
	expressions: [string, string][];
}) {
	let updated = source;
	for (const [expected, replacement] of expressions) {
		if (!updated.includes(expected))
			throw new Error("Unexpected ray shader expression.");
		updated = updated.replace(expected, replacement);
	}
	return updated;
}

export function lightingSobel({
	width,
	height,
	graph,
	materials,
	clock,
	firstAngle,
}: {
	width: number;
	height: number;
	graph: LayerGraph;
	materials: readonly Buffer[];
	clock: (frame: FrameTime) => number[];
	firstAngle: number;
}) {
	const [high, beam, add, edges, xx, yy, merge] = materials;
	const scaled = ({ ratio }: { ratio: number }) => ({
		width: Math.max(1, Math.floor(width * ratio)),
		height: Math.max(1, Math.floor(height * ratio)),
	});
	const half = scaled({ ratio: 0.5 }),
		quarter = scaled({ ratio: 0.25 });
	const dims = { inputWidth: width, inputHeight: height };
	const white = { ...dims, R: 1, G: 1, B: 1 };
	const pass = ({
		bytes,
		replace,
		...props
	}: Omit<Stage, "source"> & {
		bytes: Buffer;
		replace?: Record<string, string>;
	}) => graph.stage({ source: fragment({ bytes, replace }), ...props, clock });
	const bright = pass({
		bytes: high,
		inputs: { u_albedo: 0 },
		uniforms: { threshold1: 0.603, threshold2: 1 },
		...quarter,
	});
	const rays = rankSource({
		source: fragment({ bytes: beam }),
		expressions: [
			[
				"ddir = angle * density / samples;",
				"ddir = vec2(-angleVal,-3.)*(min(screen.x,screen.y)*(.5/angleVal))/screen*density/samples;",
			],
		],
	});
	const first = graph.stage({
		source: rays,
		clock,
		inputs: { u_albedo: bright },
		uniforms: {
			...white,
			density: 0.5,
			samples: 2,
			angleVal: firstAngle,
			decay: 0.65,
			ins: 64,
		},
		...half,
	});
	// This pass targets a top-down surface. Its jitter depends on the interpolated UV.
	const second = graph.stage({
		source: rays,
		clock,
		inputs: { u_albedo: first },
		uniforms: {
			...white,
			density: 0.1,
			samples: 1,
			angleVal: 4.419,
			decay: 0.95,
			ins: 48,
		},
		vertex: topDownQuad,
	});
	const star = graph.stage({
		source: fragment({ bytes: add }).replace(
			"inputImageTexture, uv",
			"inputImageTexture, vec2(uv.x,1.-uv.y)"
		),
		inputs: { inputImageTexture: second, inputImageTexture1: bright },
		uniforms: {},
		...half,
	});
	const sobel = graph.stage({
		// Keep the nonzero Sobel terms in native evaluation order. A
		// one-code difference here can swap distant pixels downstream.
		source: rankSource({
			source: edgeSource({ bytes: edges }),
			expressions: [
				[
					"SobelX = ApplyTemplate(SobelTemplateX, src);",
					"SobelX=-src[0]+src[2]-2.*src[3]+2.*src[5]-src[6]+src[8];",
				],
				[
					"SobelY = ApplyTemplate(SobelTemplateY, src);",
					"SobelY=-src[0]-2.*src[1]-src[2]+src[6]+2.*src[7]+src[8];",
				],
			],
		}),
		inputs: { srcTex: 0 },
		uniforms: { screen: screenParams({ width, height }) },
	});
	const prep = pass({
		bytes: xx,
		inputs: { inputImageTexture: sobel },
		uniforms: { ...dims, blurSize: 4, blurRadius: 4 },
	});
	const soft = pass({
		bytes: yy,
		inputs: { inputImageTexture: prep },
		uniforms: { ...dims, blurSize: 4, blurRadius: 4, intensity: 0 },
		...quarter,
	});
	const strip = pass({
		bytes: xx,
		inputs: { inputImageTexture: star },
		uniforms: { ...dims, blurSize: 5, blurRadius: 4 },
		...quarter,
	});
	const smooth = pass({
		bytes: yy,
		inputs: { inputImageTexture: strip },
		uniforms: { ...dims, blurSize: 5, blurRadius: 4, intensity: 1 },
	});
	// The glow renderer reuses the Sobel target and retains its RGB under translucent pixels.
	const merged = rankSource({
		source: fragment({ bytes: merge, replace: { intensity: "qClock.x" } }),
		expressions: [
			["1.0-((1.0-base)*(1.0-blend))", "fma(base-1.,1.-blend,1.)"],
			[
				"1. - (1. - srcColor) * (1. - combColor)",
				"fma(srcColor-1.,1.-combColor,vec4(1.))",
			],
		],
	})
		.replace("void main()", "uniform sampler2D retained;\nvoid main()")
		.replace(
			"gl_FragColor.a = srcColor.a;",
			"pixel.rgb=mix(texture(retained,uv).rgb,pixel.rgb,srcColor.a);pixel.a=srcColor.a;"
		);
	return graph.stage({
		source: merged,
		inputs: {
			srcTex: 0,
			combTex: star,
			blurTex: smooth,
			softlightTex: soft,
			retained: sobel,
		},
		uniforms: { combIntensity: 0.55, blurIntensity: 1 },
		clock,
	});
}
