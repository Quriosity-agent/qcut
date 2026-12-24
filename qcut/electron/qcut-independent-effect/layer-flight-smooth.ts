import { layerSpeed, type LayerSession } from "./layer-session.js";
import type { EffectSession } from "./session.js";
import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { flightCamera } from "./layer-flight-camera.js";
import type { FlightPlan } from "./layer-flight.js";
import type { FrameTime } from "./layer-composition.js";

export function smoothFlight({
	graph,
	width,
	height,
	animation,
	values,
	stages: [move, light, x, y, warp, vertex, plane],
}: FlightPlan) {
	const [speed, strength, luminance = 0.5, blur = 0.5, distortion = 0.5] =
		values;
	const angle = strength === undefined ? 1 : strength * 1.2;
	const zoom = strength === undefined ? 1 : strength * 1.5;
	const track = layerAnimation({ animation });
	const plan = { graph, width, height };
	const rotations = ["", "ae_pre_"].map((prefix) => {
		const gain = prefix ? 1 : angle;
		const axes = ["x", "y", "z"].map((axis) =>
			track({
				name:
					"LumiMotionBlur3D_131-effect0#" +
					prefix +
					"rotation_" +
					axis +
					"#number",
			})
		);
		return (f: FrameTime) => [...axes.map((a) => a(f) * gain), 1];
	});
	const positions = ["", "ae_pre_"].map((prefix) => {
		const gain = prefix ? 1 : zoom;
		const [px, py, sx, sy] = [
			"position_x",
			"position_y",
			"scale_x",
			"scale_y",
		].map((key) =>
			track({
				name: "LumiMotionBlur3D_148-effect0#" + prefix + key + "#number",
			})
		);
		return (f: FrameTime) => [
			0.5 + (px(f) / 1080 - 0.5) * gain,
			0.5 + (py(f) / 1920 - 0.5) * gain,
			1 + (sx(f) - 1) * gain,
			1 + (sy(f) - 1) * gain,
		];
	});
	const tilted = flightCamera({
		...plan,
		layer: 0,
		bytes: move,
		shutter: 0,
		clock: (f) => rotations.flatMap((p) => p(f)),
	});
	const translated = flightCamera({
		...plan,
		layer: tilted,
		bytes: move,
		translate: true,
		shutter: 0.05 * (strength ?? 1),
		clock: (f) => positions.flatMap((p) => p(f)),
	});
	const exposure = track({ name: "LumiExposure_133-effect0#exposure#number" });
	const radius = track({
		name: "LumiGaussianBlur_133-effect1#intensity#number",
	});
	const bend = track({ name: "LumiWarp_134-effect0#bend#number" });
	const exposed = flightExposure({
		graph,
		layer: translated,
		bytes: light,
		exposure: (f) => 2 * luminance * exposure(f),
	});
	const layer = gaussianPass({
		...plan,
		layer: exposed,
		x,
		y,
		strength: (f) => 2 * blur * radius(f),
		maximum: 340 * blur,
	});
	graph.stage({
		...pairedShaders({
			fragment: warp,
			vertex,
			mesh: true,
			replace: { u_bend: "qClock.x" },
		}),
		geometry: planeGeometry({ bytes: plane }),
		inputs: { u_inputTex: layer },
		uniforms: {
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			u_axisVert: 0,
			u_axisFrag: 0,
			u_warpStyleFrag: 11,
			u_warpStyleVert: 11,
		},
		clock: (f) => [0.02 * distortion * bend(f)],
	});
	return { speed, duration: Number.MAX_VALUE };
}

// The camera settles near 1.97s. Its source remains composited until 11.9s,
// then even translucent input passes through without another source-over.
export function smoothFlightSession({
	renderer,
	session: {
		width,
		height,
		signal,
		values: [speed],
	},
}: {
	renderer: EffectSession;
	session: Pick<LayerSession, "width" | "height" | "signal" | "values">;
}): EffectSession {
	const rate = layerSpeed({ speed });
	let closed = false;
	return {
		async draw({ input, seconds, duration }) {
			signal.throwIfAborted();
			const elapsed = (Math.round(seconds * 1e6) / 1e6) * rate;
			if (!closed && input.byteLength === width * height * 4 && elapsed > 11.9)
				return input;
			return renderer.draw({ input, seconds, duration });
		},
		close() {
			closed = true;
			return renderer.close();
		},
	};
}
