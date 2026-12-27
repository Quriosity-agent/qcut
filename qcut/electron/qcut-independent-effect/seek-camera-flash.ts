import { cameraShutterGraph } from "./camera-shutter-graph.js";
import { cameraBlur } from "./camera-blur.js";
import { gradeLayer } from "./layer-grade.js";
import {
	repeatMotion,
	verticalMotion,
	type FlashControls,
} from "./camera-flash-motion.js";
import {
	layerGraph,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { blurPair, screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_CAMERA_FLASH } from "./seek-camera-flash-presets.js";

export type CameraFlashKind = (typeof SEEK_CAMERA_FLASH)[number]["kind"];
export function isCameraFlash(kind: string): kind is CameraFlashKind {
	return SEEK_CAMERA_FLASH.some((profile) => profile.kind === kind);
}

export function verticalFlashGraph(
	options: FlashControls & { stages: readonly Buffer[] }
) {
	const { width, height, stages } = options;
	if (stages.length !== 15)
		throw new Error("Invalid vertical flash materials.");
	const [
		mirror,
		edge,
		color,
		gaussian,
		blend,
		,
		,
		,
		,
		,
		,
		contrast,
		blur,
		expose,
		crop,
	] = stages;
	const motion = verticalMotion(options);
	const graph = layerGraph({ width, height });
	const size = { width, height: height * 2 };
	const base = moveCamera({
		graph,
		size,
		mirror,
		transform: (f) => motion(f).transform,
	});
	const softened = flashOutline({ graph, size, base, edge, color, gaussian });
	const combined = graph.stage({
		...size,
		inputs: { u_base: base, u_src1: softened },
		uniforms: {},
		source: fragment({ bytes: blend, replace: { u_opacity1: "qClock.x" } }),
		clock: (f) => [motion(f).alpha],
	});
	const glow = splitChannelGlow({
		plan: { graph, ...size },
		layer: combined,
		materials: stages.slice(5, 11),
		size: {
			width: 360,
			height: Math.max(1, Math.floor((360 * size.height) / width)),
		},
		channels: [1, 1, 1],
		color: [0.45, 0.45, 0.45],
		spread: 0.06,
		outputSize: size,
		threshold: (f) => motion(f).threshold,
		brightness: (f) => motion(f).brightness,
	});

	const corrected = graph.stage({
		...size,
		// The color helpers shadow both uniforms with local arguments.
		source: fragment({
			bytes: contrast,
			replace: {
				sParamR: "qClock.z",
				sParamG: "qClock.w",
				sParamB: "qExtra.x",
			},
		})
			.replace("uniform float center;", "float center;")
			.replace("uniform float saturation;", "float saturation;")
			.replace(
				/void main\(\)\s*\{/,
				"void main(){center=qClock.y;saturation=qClock.x;"
			),
		inputs: { inputImageTexture: glow },
		uniforms: { rParamR: 0, rParamG: 0, rParamB: 0 },
		clock: (f) => {
			const value = motion(f).contrast;
			return value >= 0
				? [1 + 0.48 * value, 0.501, 0.24, 0.14, 0.17]
				: [1 + 0.35 * value, 0.441, 0, 0, 0];
		},
	});
	const streak = cameraBlur({
		graph,
		...size,
		input: corrected,
		bytes: blur,
		steps: [1, 1 / 3, 1 / 9, 1 / 27, 1 / 81, 1 / 243],
		offset: (f) => [0, motion(f).blur],
	});
	const lit = graph.stage({
		...size,
		source: fragment({
			bytes: expose,
			replace: { u_Intensity: "qClock.x", u_GrayscaleCorrect: "qClock.y" },
		}),
		inputs: { u_InputTex: streak },
		uniforms: { u_Offset: 0 },
		clock: (f) => [motion(f).exposure, motion(f).gamma],
	});
	graph.stage({
		source: fragment({ bytes: crop }).replace(
			"#define v_uv vUv",
			"#define v_uv vec2(vUv.x,vUv.y*.5+.25)"
		),
		inputs: { u_base: lit },
		uniforms: {},
	});
	compositeLastLayer({ graph });
	return graph;
}
export function openCameraFlash(
	session: LayerSession & { kind: CameraFlashKind }
) {
	const render = {
		"camera-vertical-flash": verticalFlashGraph,
		"camera-repeat-shake": repeatFlashGraph,
		"camera-swing-shutter": cameraShutterGraph,
	}[session.kind];
	const graph = render({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({ ...session, graph });
}

function moveCamera({
	graph,
	size,
	mirror,
	transform,
}: {
	graph: LayerGraph;
	size: { width: number; height: number };
	mirror: Buffer;
	transform: (f: FrameTime) => readonly number[];
}) {
	return graph.stage({
		...size,
		inputs: { u_base: 0 },
		uniforms: {},
		source: fragment({ bytes: mirror }).replace(
			"#define v_uv vUv",
			"#define v_uv (vUv*qClock.xy+qClock.zw)"
		),
		clock: transform,
	});
}

function flashOutline({
	graph,
	size,
	base,
	edge,
	color,
	gaussian,
	tint,
}: {
	graph: LayerGraph;
	size: { width: number; height: number };
	base: number;
	edge: Buffer;
	color: Buffer;
	gaussian: Buffer;
	tint?: number[];
}) {
	const outline = graph.stage({
		...size,
		inputs: { inputImageTexture: base },
		uniforms: {
			u_ScreenParams: screenParams(size),
			brightness: 1,
			grayColor: 0,
			upperLimit: 1,
			lowerLimit: tint ? 0.63 : 0,
		},
		source: fragment({ bytes: edge }),
	});
	const key = graph.stage({
		...size,
		inputs: { u_base: outline },
		uniforms: {
			u_color: tint ?? [0.42, 0, 0],
			u_min: tint ? 0.11 : 0.95,
			u_max: 1,
		},
		source: fragment({ bytes: color }),
	});
	return blurPair({
		graph,
		...size,
		blur: gaussian,
		input: key,
		scale: 1,
		step: tint ? 5 : 1,
		count: tint ? 5 : 15,
	});
}

export function shakeTint({
	red,
	green,
	blue,
	shift,
}: {
	red: number;
	green: number;
	blue: number;
	shift: number;
}) {
	// The controller uses lightness twice in the chroma term, including at zero shift.
	const luminance = (red + blue) / 2;
	const chroma = (1 - Math.abs(2 * luminance - 1)) ** 2;
	const sector = 6 * shift + (green - blue) / (red - blue);
	const middle = chroma * (1 - Math.abs((sector % 2) - 1));
	const colors = [
		[chroma, middle, 0],
		[middle, chroma, 0],
		[0, chroma, middle],
		[0, middle, chroma],
		[middle, 0, chroma],
		[chroma, 0, middle],
	];
	return colors[Math.min(5, Math.floor(sector))].map(
		(value) => value + luminance - chroma / 2
	);
}

export function repeatFlashGraph(
	options: FlashControls & { stages: readonly Buffer[] }
) {
	const { width, height, stages } = options;
	if (stages.length !== 16) throw new Error("Invalid repeat flash materials.");
	const motion = repeatMotion(options);
	const shift = options.values[1] ?? 0;
	const graph = layerGraph({ width, height });
	const size = { width, height };
	const [mirror, , , , , , , , , , edge, color, gaussian, blend, blur, expose] =
		stages;
	const base = moveCamera({
		graph,
		size,
		mirror,
		transform: (f) => motion(f).transform,
	});
	const glow = {
		plan: { graph, width, height },
		materials: stages.slice(1, 7),
		size: {
			width: 360,
			height: Math.max(1, Math.floor((360 * height) / width)),
		},
	};
	const under = splitChannelGlow({
		...glow,
		layer: base,
		brightness: () => 3,
		threshold: 0.55,
		spread: 0.04,
		color: shakeTint({ red: 1, green: 0, blue: 0, shift }),
	});
	const grade = gradeLayer({
		graph,
		width,
		height,
		layer: under,
		materials: stages.slice(7, 10),
		lut: -5,
		lutSize: { width: 289, height: 17 },
		curves: [-1, -2, -3, -4],
		parameters: { intensityBrightness: -1, intensityLightSensation: -0.74 },
		strength: 1,
	});
	const outline = flashOutline({
		graph,
		size,
		base,
		edge,
		color,
		gaussian,
		tint: shakeTint({ red: 0.38, green: 0, blue: 0, shift }),
	});
	const blended = graph.stage({
		inputs: { u_base: base, u_src1: grade, u_src2: outline },
		uniforms: {},
		source: fragment({
			bytes: blend,
			replace: { u_opacity1: "qClock.x", u_opacity2: "qClock.y" },
		}),
		clock: (f) => motion(f).opacities,
	});
	const swept = cameraBlur({
		graph,
		width,
		height,
		input: blended,
		bytes: blur,
		steps: [1, 0.5, 0.25, 0.125],
		offset: (f) => motion(f).offset,
	});
	const over = splitChannelGlow({
		...glow,
		layer: swept,
		brightness: (f) => motion(f).brightness,
		threshold: 0.11,
		spread: 0.03,
		color: shakeTint({ red: 1, green: 0.79, blue: 0.38, shift }),
	});
	graph.stage({
		inputs: { u_InputTex: over },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1 },
		source: fragment({ bytes: expose, replace: { u_Intensity: "qClock.x" } }),
		clock: (f) => [motion(f).exposure],
	});
	compositeLastLayer({ graph });
	return graph;
}
