import { layerAnimation } from "./layer-animation.js";
import { cameraPlane } from "./layer-camera-plane.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { fragment } from "./seek-graph.js";

export function retimeMotion({
	animation,
	values,
	aspect,
}: {
	animation: Buffer;
	values: readonly (number | undefined)[];
	aspect: number;
}) {
	const [, , strength, exposure = 1, glow, range = 0.7, speed] = values;
	const rate = layerSpeed({ speed });
	const gain = strength === undefined ? 1 : 1.2 * strength;
	const luminance = glow === undefined ? 1 : 2 * glow;
	const read = layerAnimation({ animation });
	const scaleTrack = read({ name: "AE_Transform_28-trs#p0_scale#vector" });
	const brightness = read({ name: "S_Glow_50-effect0#brightness#number" });
	const ev = read({ name: "Exposure_Root_74-effect0#exposure#number" });
	const roll = 0.15337;
	const angle = (roll * Math.PI) / 180;
	const c = Math.cos(angle),
		s = Math.sin(angle);
	// The child origin moves with the parent zoom in the output canvas basis.
	const x = 53.2257 / 1080,
		y = 41.6276 / 1920;
	const dx = x * c - (y * s) / aspect,
		dy = x * s * aspect + y * c;
	const tick = ({ seconds }: FrameTime) => ({
		time: layerElapsed({ seconds, speed: rate }) % 5,
	});
	return {
		threshold: 1 - range,
		view: (frame: FrameTime) => {
			const scale = 1 + (scaleTrack(tick(frame)) / 100 - 1) * gain;
			return {
				scale,
				roll,
				pitch: 0,
				yaw: 0,
				dx: 2 * (485.61 / 1080 - 0.5 + scale * dx),
				dy: 2 * (0.5 - 917.567 / 1920 - scale * dy),
			};
		},
		brightness: (frame: FrameTime) => brightness(tick(frame)) * luminance,
		exposure: (frame: FrameTime) => ev(tick(frame)) * exposure,
	};
}

export function retimeStages({
	graph,
	width,
	height,
	layer,
	values,
	animation,
	shaders,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	values: readonly (number | undefined)[];
	animation: Buffer;
	shaders: readonly Buffer[];
}) {
	const motion = retimeMotion({ animation, values, aspect: width / height });
	const zoom = cameraPlane({
		graph,
		width,
		height,
		layer,
		bytes: shaders[0],
		mirrorEdge: false,
		view: motion.view,
	});
	const w = Math.min(width, 360);
	const light = splitChannelGlow({
		plan: { graph, width, height },
		layer: zoom,
		materials: shaders.slice(1, 7),
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		brightness: motion.brightness,
		threshold: motion.threshold,
		maskColor: [0.113725, 0.113547, 0.113547],
		maskMix: () => 0.1,
		glowUnderSource: 0.2,
		spread: 0.04,
		mirror: true,
		channels: [1, 1.2, 1.4, 1],
	});
	const flashed = graph.stage({
		source: fragment({
			bytes: shaders[7],
			replace: { u_Intensity: "qClock.x" },
		}),
		inputs: { u_InputTex: light },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: (frame) => [motion.exposure(frame)],
	});
	// At exposed edges the glow has fractional coverage in both composition passes.
	const exposed = graph.blend({ foreground: flashed, background: light });
	graph.blend({ foreground: exposed, background: 0 });
}
