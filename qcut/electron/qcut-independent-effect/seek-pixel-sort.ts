import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages, type Stage } from "./seek-graph.js";
import { ease } from "./seek-keyframes.js";
import { compositeLastLayer, topDownQuad } from "./source-composite.js";

function featherEnd({ frame }: { frame: number }) {
	if (frame < 13) return 0;
	if (frame > 76) return 0.03;
	if (frame > 13 && frame < 27) return (0.12 * (frame - 13)) / 14;
	return 0.12 * (1 - (frame - 13) / 49);
}

export function sortClock({ values }: Pick<LayerSession, "values">) {
	const [amount = 0.94, light = 1] = values;
	return ({ seconds, duration }: FrameTime) => {
		// The threshold can equal a pixel luminance within one ULP. Both
		// endpoints of the source time range use integer microseconds.
		const progress =
			Math.round(seconds * 1e6) / Math.max(3e6, Math.round(duration * 1e6));
		const tail =
			1 -
			ease({
				segment: { x1: 0, y1: 0, x2: 0.58, y2: 1 },
				progress: Math.min(1, 1.5 * progress),
			});
		return [
			light * Math.min(1, (1 - progress) / 0.7),
			1 - amount * (1 - progress),
			featherEnd({ frame: progress * 90 }),
			0.16 * tail,
			0.4 * tail * light,
		];
	};
}

function edgeSource({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replace(/varying\s+vec2 blurCoordinates\[9\];/, "uniform vec4 screen;")
		.replace(/blurCoordinates\[(\d)\]/g, (_, index: string) => {
			const k = Number(index);
			return `(vUv+8.*(screen.zw-1.)*vec2(${(k % 3) - 1},${Math.floor(k / 3) - 1}))`;
		});
}

// Rounding by one color level can exchange the ranks of distant pixels.
function rankSource({
	source,
	expressions,
}: {
	source: string;
	expressions: [string, string][];
}) {
	let updated = source;
	for (const [expected, replacement] of expressions) {
		if (!updated.includes(expected))
			throw new Error("Unexpected pixel sort shader expression.");
		updated = updated.replace(expected, replacement);
	}
	return updated;
}

type Settings = Pick<LayerSession, "width" | "height" | "values" | "data">;
export function pixelSortGraph(settings: Settings) {
	const { width, height, values } = settings;
	const [, , noise = 0] = values;
	const stages = materialStages(settings);
	if (stages.length !== 16) throw new Error("Invalid pixel sort material.");
	const [
		high,
		beam,
		add,
		edges,
		xx,
		yy,
		merge,
		rotate,
		mask,
		rank,
		sort,
		scale,
		blur,
		cross,
		grey,
		glow,
	] = stages;
	const graph = layerGraph({ width, height });
	const clock = sortClock(settings);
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
			angleVal: -10,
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
		uniforms: { screen: screenParams(settings) },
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
	const image = graph.stage({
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
	const field = { width: 256, height };
	const raw = pass({
		bytes: rotate,
		inputs: { inputImageTexture: image },
		uniforms: { rotate: 0 },
		...field,
	});
	// Round the bias against the full hash before removing its integer
	// part. Applying it after fract changes which pixels begin a run.
	const choice = graph.stage({
		source: rankSource({
			source: fragment({ bytes: mask, replace: { threshold: "qClock.y" } }),
			expressions: [
				[
					"return fract((p2.x+p2.y)*p2.y);",
					"float h=(p2.x+p2.y)*p2.y; return (h+.001)-floor(h);",
				],
				["hash21(uv0)+0.001", "hash21(uv0)"],
			],
		}),
		clock,
		inputs: { inputImageTexture: raw },
		uniforms: { randomly: noise, sortType: 0 },
		...field,
	});
	const info = pass({
		bytes: rank,
		inputs: { maskTexture: choice },
		uniforms: {},
		...field,
	});
	// This variant interpolates ranks between adjacent rows in a fixed-size output.
	const sorted = pass({
		bytes: sort,
		inputs: { infoTexture: info, inputImageTexture: raw },
		uniforms: { reverseSort: 0 },
		width: 256,
		height: 1280,
	});
	let layer = pass({
		bytes: scale,
		inputs: {
			inputImageTexture: image,
			scaleTexture: sorted,
			maskTexture: choice,
			infoTexture: info,
		},
		uniforms: { rotate: 0, featherStart: 0 },
		replace: { featherEnd: "qClock.z" },
	});
	const focused = fragment({ bytes: blur }).replace(
		"angle, blurSize, screenSize",
		"angle, qClock.w, screenSize"
	);
	for (const angle of [0, 90])
		layer = graph.stage({
			source: focused,
			inputs: { inputTex: layer },
			uniforms: { u_ScreenParams: [width, height], angle },
			clock,
		});
	const background = pass({
		bytes: cross,
		inputs: { mainTex: layer },
		uniforms: { u_ScreenParams: screenParams(settings), radius: [0, 0] },
	});
	layer = pass({
		bytes: grey,
		inputs: { mainTex: background },
		uniforms: { threshould: 0.439 },
	});
	for (const angle of [0, 90, 0, 90])
		layer = pass({
			bytes: blur,
			inputs: { inputTex: layer },
			uniforms: {
				u_ScreenParams: [half.width, half.height],
				angle,
				blurSize: 2,
			},
			...half,
		});
	pass({
		bytes: glow,
		inputs: { inputTex: background, blurTex: layer },
		uniforms: {},
		replace: { glow_intensity: "qExtra.x" },
	});
	compositeLastLayer({ graph });
	return graph;
}

export function openPixelSort(session: LayerSession) {
	return openLayerSession({ ...session, graph: pixelSortGraph(session) });
}
