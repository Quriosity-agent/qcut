import { layerAnimation } from "./layer-animation.js";
import {
	type FrameTime,
	layerGraph,
	type LayerGraph,
} from "./layer-composition.js";
import { closestLayout } from "./layer-keys.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { LAYER_DISTORTION_PRESETS } from "./layer-distortion-presets.js";

export type DistortionKind = (typeof LAYER_DISTORTION_PRESETS)[number]["kind"];
export function isDistortion(kind: string): kind is DistortionKind {
	return LAYER_DISTORTION_PRESETS.some((p) => p.kind === kind);
}

interface Canvas {
	graph: LayerGraph;
	session: LayerSession;
}
const glassLayouts = [
	{ aspect: 9 / 16, poses: [{ scale: 1.03, y: 0.50277777777778 }] },
	{ aspect: 0.75, poses: [{ scale: 1.03, y: 0.50185185185185 }] },
	{ aspect: 1, poses: [{}] },
	{ aspect: 4 / 3, poses: [{ scale: 1.03 }] },
	{ aspect: 16 / 9, poses: [{ scale: 1.025, y: 0.50164744645799 }] },
] as const;

function reflection({ graph, session, dialog }: Canvas & { dialog: boolean }) {
	const {
		width,
		height,
		data,
		values: [, luminance = 0.5],
	} = session;
	const [bytes] = materialStages(session);
	const mask = graph.place({ layer: -1, fit: "fill", edge: "tile" });
	const source = fragment({
		bytes,
		replace: {
			u_horizontalIntensity: "qClock.x",
			u_verticalIntensity: "qClock.y",
		},
	});
	function warp({ horizontal }: { horizontal: (frame: FrameTime) => number }) {
		return graph.stage({
			source,
			inputs: {
				u_InputTexture: 0,
				u_horizontalImage: mask,
				u_verticalImage: mask,
			},
			uniforms: {
				u_ScreenParams: [width, height, 1 / width, 1 / height],
				u_edgeType: Number(dialog),
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalType: 0,
				u_verticalType: 0,
			},
			clock: (frame) => [horizontal(frame), dialog ? 0.05 : 0],
		});
	}
	if (dialog) {
		const image = warp({ horizontal: () => 0.05 });
		const background = graph.place({
			layer: image,
			pose: { x: 490 / 1080, y: 491 / 1080 },
			edge: "mirror",
		});
		graph.blend({ background, foreground: mask, mode: "screen" });
		return;
	}
	const track = layerAnimation(data);
	const left = track({
		name: "LumiDisplacementMap_273-effect0#horizontalIntensity#number",
	});
	const right = track({
		name: "LumiDisplacementMap_274-effect0#horizontalIntensity#number",
	});
	const fade = track({ name: "LumiLayer_274-trs-blend#opacity#number" });
	const background = graph.blend({
		background: graph.blend({
			background: 0,
			foreground: warp({ horizontal: left }),
		}),
		foreground: warp({ horizontal: right }),
		opacity: (f) => fade(f) * 0.01,
	});
	const [pose] = closestLayout({
		layouts: glassLayouts,
		aspect: width / height,
	});
	const foreground = graph.place({
		layer: -2,
		edge: "tile",
		fit: "fill",
		pose: { ...pose, opacity: luminance * 2 },
	});
	graph.blend({ background, foreground, mode: "add" });
}

function prism({ graph, session }: Canvas) {
	const { width, height } = session;
	const [bytes] = materialStages(session);
	const scale = closestLayout({
		aspect: width / height,
		layouts: [
			{ aspect: 9 / 16, poses: [{ scale: 0.55 }] },
			{ aspect: 0.75, poses: [{ scale: 0.77 }] },
			{ aspect: 1, poses: [{}] },
		],
	})[0];
	const plane = graph.place({ layer: -1, fit: "fill", pose: scale });
	const input = graph.place({ layer: plane, pose: { scale: 1.01 } });
	const transform = layerAnimation(session.data)({
		name: "LumiBCC_Prism_1343-effect0#globalTransform#number",
	});
	const foreground = graph.stage({
		source: fragment({ bytes, replace: { u_globalTransform: "qClock.x" } }),
		inputs: { u_inputTexture: input },
		uniforms: {
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			u_center: [0.5, 0.5],
			u_scaleStart: 1.02,
			u_scaleEnd: 0.98,
			u_angleStart: 0,
			u_angleEnd: 0,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_weight: 1,
			u_fallOff: 0,
			u_smoothness: 1,
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
		},
		clock: (f) => [transform(f) * 0.01],
	});
	graph.blend({ background: 0, foreground, mode: "screen" });
}

const midtones = [
	[0.545098066, 0.545098066, 0.545098066, 1],
	[0.643137276, 0.823529482, 0.921568692, 1],
	[0.823529482, 0.690196097, 0.850980461, 1],
	[0.945098102, 0.94901967, 0.909803987, 1],
];
function paint({ graph, session }: Canvas) {
	const [bytes] = materialStages(session);
	const source = fragment({ bytes });
	function tint({ tone }: { tone: number[] }) {
		return graph.stage({
			source,
			inputs: { u_InputTexture: 0 },
			uniforms: {
				u_shadowColor: [0, 0, 0, 1],
				u_middleColor: tone,
				u_highlightColor: [1, 1, 1, 1],
				u_oriAlpha: 0,
			},
		});
	}
	const intensity = Math.min(1, (session.values[1] ?? 0.5) * 2);
	let background = tint({ tone: midtones[0] });
	for (const index of midtones.keys()) {
		const plane = graph.place({ layer: -1 - index, fit: "fill" });
		const layer = graph.place({ layer: plane, pose: { scale: 1.01 } });
		const restore = index === midtones.length - 1;
		background = graph.blend({
			background,
			foreground: restore ? 0 : tint({ tone: midtones[index + 1] }),
			opacity: restore ? 1 : intensity,
			mask: { layer, mode: "luma-inverted" },
		});
	}
}

export function openDistortion({
	kind,
	...session
}: LayerSession & { kind: DistortionKind }) {
	const {
		width,
		height,
		profile,
		values: [speed],
	} = session;
	const graph = layerGraph({ width, height });
	let clips = profile.clips ?? [];
	switch (kind) {
		case "error-dialog":
		case "glass-reflection":
			reflection({ graph, session, dialog: kind === "error-dialog" });
			break;
		case "prism-countdown":
			prism({ graph, session });
			break;
		case "paint-tint": {
			clips = width / height < 7 / 6 ? clips.slice(0, 4) : clips.slice(4);
			paint({ graph, session });
			break;
		}
	}
	return openLayerSession({
		...session,
		graph,
		clips,
		timing: {
			speed,
			primeOnce: kind === "glass-reflection" || kind === "paint-tint",
		},
	});
}
