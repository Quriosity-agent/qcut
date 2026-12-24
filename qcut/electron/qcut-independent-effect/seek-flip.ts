import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams, edgeSharpen } from "./seek-edge-pass.js";
import { materialStages, fragment } from "./seek-graph.js";
import { SEEK_FLIP_PRESETS } from "./seek-flip-presets.js";
export type FlipKind = (typeof SEEK_FLIP_PRESETS)[number]["kind"];
export function isFlip(kind: string): kind is FlipKind {
	return SEEK_FLIP_PRESETS.some((p) => p.kind === kind);
}
export function flipClock({
	width,
	height,
	values,
	animation,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	animation?: Buffer | null;
}) {
	const [, size = 0.4, amount = 0.6, blur = 0.6, sharp = 0.7, light = 1] =
		values;
	const scale = 1080 / Math.min(width, height);
	const screen = [width * scale, height * scale];
	const track = layerAnimation({ animation, trackTable: "AE" });
	const x = track({ name: "position" }),
		y = track({ name: "position", axis: 1 }),
		angle = track({ name: "rotate" }),
		zoom = track({ name: "scale" });
	const intensity = track({ name: "exposure_intensity" }),
		offset = track({ name: "exposure_offset" });
	const diamond = track({ name: "blur_intensity" }),
		radial = track({ name: "radial_blur" }),
		sharpen = track({ name: "unsharp" });
	const power = amount / 0.6;
	let last: FrameTime | undefined;
	function sample({ time }: FrameTime) {
		const key = { time: time * 30 };
		return {
			motion: [
				screen[0] / 2 + (x(key) - 540) * power,
				screen[1] / 2 - (y(key) - 960) * power,
				1 + (zoom(key) * 0.01 - 1) * power,
				-angle(key) * power,
			],
			exposure: [intensity(key) * light, offset(key) * light],
			aperture: (diamond(key) / 19) * size * 3,
			radial: (radial(key) * blur) / 0.6,
			quantity: (((sharpen(key) / 500) * sharp) / 0.7) * 3,
		};
	}
	let cached: ReturnType<typeof sample>;
	return {
		screen,
		at: (frame: FrameTime) => {
			if (frame !== last) {
				cached = sample(frame);
				last = frame;
			}
			return cached;
		},
	};
}
// At exact loop boundaries the untouched Lua speed still selects the last pose.
export function flipTiming({ speed = 0.3333333333 }: { speed?: number }) {
	return { speed };
}
export function openFlip(session: LayerSession & { kind: FlipKind }) {
	const graph = layerGraph(session);
	const [
		camera,
		exposure,
		diamond,
		soften,
		zoom,
		edge,
		blur1,
		blur2,
		finish,
		vertex,
	] = materialStages(session);
	const { screen, at } = flipClock({
		...session,
		animation: session.data.animation,
	});
	const size = screenParams(session);
	const { source, vertex: motion } = pairedShaders({
		fragment: camera,
		vertex,
		replace: {
			u_position: "qClock.xy",
			u_scale: "qClock.z",
			u_angle: "qClock.w",
		},
	});
	const projected = graph.stage({
		source: source.replaceAll("gl_FragColor", "pixel"),
		// Interpolate from the Metal raster origin before mirroring the edge.
		vertex: motion.replace(
			"gl_Position = a_position;",
			"gl_Position = a_position;gl_Position.y=-gl_Position.y;"
		),
		inputs: { u_base: 0 },
		uniforms: { u_screen_size: screen },
		clock: (f) => at(f).motion,
	});
	let layer = graph.stage({
		vertex: topDownQuad,
		source: fragment({
			bytes: exposure,
			replace: { u_Intensity: "qClock.x", u_Offset: "qClock.y" },
		}),
		inputs: { u_InputTex: projected },
		uniforms: { u_GrayscaleCorrect: 1, use_linear_light: 0, u_Alpha: 1 },
		clock: (f) => at(f).exposure,
	});
	for (const angle of [-45, 45, 0, 90]) {
		const diagonal = Math.abs(angle) === 45;
		layer = graph.stage({
			source: fragment({
				bytes: diagonal ? diamond : soften,
				replace: { u_SizeScale: "qClock.x" },
			}),
			inputs: diagonal ? { u_Albedo: layer } : { u_InputTex: layer },
			uniforms: {
				u_Angle: angle,
				u_ScreenParams: size,
				...(diagonal
					? { u_Size: 0.4172, u_Bright: 3.4 }
					: { u_Strength: 0.1043 }),
			},
			clock: (f) => [at(f).aperture],
		});
	}
	const focused = graph.stage({
		source: fragment({ bytes: zoom, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: layer },
		uniforms: {
			u_ScreenParams: size,
			u_Quality: 50,
			u_Center: [0.5, 0.5],
			u_Alpha: 1,
		},
		clock: (f) => [at(f).radial],
	});
	const sharpened = edgeSharpen({
		...session,
		graph,
		layer: focused,
		materials: [edge, blur1, finish],
		samples: 36,
		quantity: (f) => at(f).quantity,
		fullSizeBlur: blur2,
	});
	graph.stage(sourceOverStage({ layer: sharpened }));
	return openLayerSession({
		...session,
		graph,
		timing: flipTiming({ speed: session.values[0] }),
	});
}
