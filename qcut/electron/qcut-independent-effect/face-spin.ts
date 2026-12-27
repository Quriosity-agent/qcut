import { radialPass } from "./layer-radial.js";
import type { FaceLensOptions } from "./face-lens.js";
import { cameraShutter } from "./layer-camera-shutter.js";
import { layerGraph } from "./layer-composition.js";
import { kineticGlow } from "./layer-kinetic.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { spinMotion } from "./spin-motion.js";

export function spinCamera(
	options: Omit<FaceLensOptions, "profile" | "frameRate">
) {
	const { width, height, shaders } = options;
	const graph = layerGraph({ width, height });
	const motion = spinMotion(options);
	let state: ReturnType<typeof motion>;
	const shutter = cameraShutter({
		graph,
		width,
		height,
		bytes: shaders[0],
		read: () => state.shutter,
		minSamples: 35,
		maxSamples: 35,
		poses: 11,
	});
	const screen = screenParams({ width, height });
	const transform = graph.stage({
		source: fragment({
			bytes: shaders[1],
			replace: {
				u_angle0: "qClock.x",
				u_angle1: "qClock.y",
				u_angle2: "qClock.z",
				u_scale: "qClock.w",
			},
		}),
		inputs: { inputTexture: shutter },
		uniforms: { u_ScreenParams: screen },
		clock: () => state.transform,
	});
	const blurred = radialPass({
		graph,
		width,
		height,
		layer: transform,
		amount: () => state.blur,
		bytes: shaders[2],
		quality: 0.1,
		mode: 3,
		border: 1,
		center: () => state.center,
	});
	kineticGlow({
		graph,
		width,
		height,
		layer: blurred,
		stages: shaders.slice(3),
		highlightScale: 0.125,
		targetScale: 0.25,
		radius: 100,
		threshold: () => 0.15,
		intensity: () => state.brightness,
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds, duration }: { seconds: number; duration: number }) => {
			state = motion({ seconds, duration });
		},
	};
}
