import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages, type Stage } from "./seek-graph.js";
import { ease } from "./seek-keyframes.js";
import { lightingSobel, rankSource } from "./lighting-sobel.js";
import { compositeLastLayer } from "./source-composite.js";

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

type Settings = Pick<LayerSession, "width" | "height" | "values" | "data">;
export function pixelSortGraph(settings: Settings) {
	const { width, height, values } = settings;
	const [, , noise = 0] = values;
	const stages = materialStages(settings);
	if (stages.length !== 16) throw new Error("Invalid pixel sort material.");
	const [rotate, mask, rank, sort, scale, blur, cross, grey, glow] =
		stages.slice(7);
	const graph = layerGraph({ width, height });
	const clock = sortClock(settings);
	const scaled = ({ ratio }: { ratio: number }) => ({
		width: Math.max(1, Math.floor(width * ratio)),
		height: Math.max(1, Math.floor(height * ratio)),
	});
	const half = scaled({ ratio: 0.5 });
	const pass = ({
		bytes,
		replace,
		...props
	}: Omit<Stage, "source"> & {
		bytes: Buffer;
		replace?: Record<string, string>;
	}) => graph.stage({ source: fragment({ bytes, replace }), ...props, clock });
	const image = lightingSobel({
		width,
		height,
		graph,
		materials: stages,
		clock,
		firstAngle: -10,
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
