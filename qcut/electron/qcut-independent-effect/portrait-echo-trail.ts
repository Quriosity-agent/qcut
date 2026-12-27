import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { withFeedback } from "./portrait-feedback.js";
import { heldTrail, trailSize } from "./portrait-held-trail.js";
import {
	echoTrailMotion,
	echoTrailSettings,
	type EchoTrailOptions,
} from "./portrait-echo-trail-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Options extends EchoTrailOptions {
	shaders: readonly Buffer[];
}

const radialFields = { circle_center: "qClock.xy", inputTime: "qClock.z" };
function radialPass({
	graph,
	bytes,
	at,
	input,
	width,
	height,
	blur,
	foreground,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	at: ReturnType<typeof echoTrailMotion>;
	input: number;
	width: number;
	height: number;
	blur: number;
	foreground: boolean;
}) {
	return graph.stage({
		width,
		height,
		source: fragment({
			bytes,
			replace: {
				...radialFields,
				...(foreground
					? { circle_radius: "qExtra.xy" }
					: { center_info: "qExtra.xy" }),
			},
		}),
		inputs: { inputTex: input },
		uniforms: {
			u_ScreenParams: [width, height],
			blurInfo: [1 - 0.03 * blur, -0.1 * blur],
			noiseIntensity: 0.05 * blur,
		},
		clock: (frame) => {
			const motion = at(frame);
			const falloff = foreground ? [motion.radius, 0.8] : motion.falloff;
			return [...motion.center, motion.phase, 0, ...falloff];
		},
	});
}

export function portraitEchoTrailGraph({
	width,
	height,
	layout,
	values,
	readFace,
	shaders,
}: Options) {
	const settings = echoTrailSettings({ layout, values });
	const {
		radial,
		intensity,
		blur,
		blurStep,
		period,
		range,
		shadowScale,
		blurInfo,
	} = settings;
	if (
		shaders.length !== (radial ? 11 : 9) ||
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0)
	)
		throw new Error("Invalid shadow material or dimensions.");
	const graph = layerGraph({ width, height });
	const at = echoTrailMotion({ width, height, readFace, period, range });
	const [matte, move, copy] = shaders;
	const scaled = ({ factor }: { factor: number }) => ({
		width: Math.max(1, Math.trunc(width * factor)),
		height: Math.max(1, Math.trunc(height * factor)),
	});
	const cut = scaled({ factor: radial ? 0.3 : 0.4 });
	const masked = graph.stage({
		...cut,
		source: fragment({ bytes: matte }),
		inputs: { inputTex: 0, mattingTex: -1 },
		uniforms: {},
	});
	const shadow = radial
		? radialPass({
				graph,
				at,
				...cut,
				bytes: shaders[9],
				input: masked,
				blur: 1,
				foreground: true,
			})
		: masked;
	const movedSize = radial ? cut : { width, height };
	const shifted = graph.stage({
		...movedSize,
		source: fragment({ bytes: move, replace: { movement_point: "qClock.xy" } }),
		inputs: { inputTex: shadow },
		uniforms: { u_ScreenParams: [movedSize.width, movedSize.height] },
		clock: (frame) => at(frame).position,
	});
	const background = radial
		? radialPass({
				graph,
				at,
				width,
				height,
				bytes: shaders[10],
				input: 0,
				blur,
				foreground: false,
			})
		: 0;
	const colors = graph.stage({
		...trailSize,
		source: fragment({ bytes: copy }),
		inputs: { inputImageTexture: shifted },
		uniforms: {},
	});
	const current = radial ? 0.075 : 0.06;
	const { blurred, history } = heldTrail({
		graph,
		colors,
		capture: scaled({ factor: 0.2 }),
		materials: shaders.slice(3, 7),
		current,
		weights: Array.from({ length: 9 }, () => current),
		blurStep,
	});
	const common = {
		strength1: 0.1,
		u_Border: radial ? 0.2 : 0.3,
		strength: radial ? intensity * 0.5 : 0.2,
	};
	const movement = graph.stage({
		inputs: { tuoweiTexture: blurred },
		source: fragment({
			bytes: shaders[7],
			replace: radial
				? {}
				: { ...radialFields, circle_radius: "vec2(qClock.w,0.8)" },
		}),
		uniforms: radial
			? common
			: {
					...common,
					u_ScreenParams: screenParams({ width, height }),
					alpha: intensity,
					tmpScale: 1 - 0.05 * blur,
					noiseIntensity: 0.05 * blur,
					blurInfo,
				},
		clock: (frame) => {
			const motion = at(frame);
			return [...motion.center, motion.phase, Math.max(0.5, motion.radius)];
		},
	});
	graph.stage({
		source: fragment({ bytes: shaders[8], replace: { showAnim: "qClock.x" } }),
		inputs: {
			shadowMovementTex: movement,
			mattingTex: -1,
			oriTex: 0,
			oriRadialBlurTex: background,
		},
		uniforms: radial ? { shadow_scale: shadowScale } : {},
		clock: (frame) => [at(frame).show],
	});
	return withFeedback({ graph, history });
}
