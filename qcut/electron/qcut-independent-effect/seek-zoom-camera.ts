import {
	cameraClock,
	cameraFade,
	cameraTracks,
	type FlashControls,
} from "./camera-flash-motion.js";
import { cameraLens } from "./camera-lens.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { kineticGlow } from "./layer-kinetic.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { SEEK_ZOOM_CAMERA } from "./seek-zoom-camera-presets.js";
import { compositeLastLayer } from "./source-composite.js";

export type ZoomCameraKind = (typeof SEEK_ZOOM_CAMERA)[number]["kind"];
export function isZoomCamera(kind: string): kind is ZoomCameraKind {
	return SEEK_ZOOM_CAMERA.some((profile) => profile.kind === kind);
}

export function kineticZoomMotion(options: FlashControls) {
	const { vh, curves } = cameraTracks(options);
	const [intensity = 0.5, luminance = 0.5, blur = 0.5, speed = 0.333333333] =
		options.values;
	const [position, scale, light, focus] = curves({
		name: "AE",
		tracks: ["Position_y", "Scale", "Light", "Blur"],
		iterations: 8,
	});
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const elapsed = seekSeconds({ seconds });
			const time = { seconds: (elapsed * (0.5 + speed * 1.5)) % (86 / 30) };
			const fade = cameraFade({ seconds: elapsed, duration, tail: 0.3 });
			const amount = intensity * 2 * fade;
			const dy = ((position(time)[0] - 540) * amount) / vh;
			const inverse = 1 / (1 + (scale(time)[0] * 0.01 - 1) * amount);
			return {
				transform: [inverse, dy],
				light: light(time)[0] * 2 * luminance * fade,
				aperture: (focus(time)[0] * blur * 2 * fade) / 13,
			};
		},
	});
}

export function kineticZoomGraph(
	options: FlashControls & { stages: readonly Buffer[] }
) {
	const { width, height, stages } = options;
	if (stages.length !== 8) throw new Error("Invalid zoom materials.");
	const motion = kineticZoomMotion(options);
	const graph = layerGraph({ width, height });
	const layer = graph.stage({
		source: fragment({ bytes: stages[0] }).replace(
			"#define v_uv vUv",
			"#define v_uv ((vUv-.5-vec2(0.,qClock.y))*qClock.x+.5)"
		),
		inputs: { u_inputTex: 0 },
		uniforms: {},
		clock: (f) => motion(f).transform,
	});
	const glow = kineticGlow({
		graph,
		layer,
		width,
		height,
		stages: stages.slice(1, 5),
		radius: 10,
		threshold: () => 0.46,
		intensity: (f) => motion(f).light,
	});
	cameraLens({
		graph,
		input: glow,
		lens: stages[5],
		horizontal: stages[6],
		vertical: stages[7],
		screen: screenParams({ width, height }),
		size: 0.624,
		brightness: 3.88,
		strength: 0.208,
		clock: (f) => [motion(f).aperture],
	});
	compositeLastLayer({ graph });
	return graph;
}

export function openZoomCamera(
	session: LayerSession & { kind: ZoomCameraKind }
) {
	const graph = kineticZoomGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({ ...session, graph });
}
