import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { animated } from "./seek-imaging-stages.js";
import { esFragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_HEARTBEAT_PRESETS } from "./seek-heartbeat-presets.js";
export type HeartbeatKind = (typeof SEEK_HEARTBEAT_PRESETS)[number]["kind"];
export function isHeartbeat(kind: string): kind is HeartbeatKind {
	return SEEK_HEARTBEAT_PRESETS.some((p) => p.kind === kind);
}
export function heartbeatControls({
	values,
}: {
	values: LayerSession["values"];
}) {
	const [speed, power, background, light, shape, x] = values;
	return {
		rate:
			speed === undefined || speed === 0.33
				? 1 / 3
				: speed < 0.33
					? (speed / 0.33) * 0.165 + 0.165
					: ((speed - 0.33) / 0.67) * 0.33 + 0.33,
		power: power === undefined ? 1 : (power * 5) / 3,
		light: light === undefined ? 1 : (light * 5) / 3,
		shape: shape === undefined ? 1 : (shape * 10) / 7,
		background: background === undefined ? 1 : background * 2,
		x: x === undefined ? 1 : x <= 0.4 ? x * 2.5 : x * 5.5,
	};
}
export function heartbeatClock({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	const ctrl = heartbeatControls({ values }),
		track = animated({ animation });
	const outer = "ADBE_Position_5_8",
		inner = "ADBE_Position_4_5";
	const x = track({ name: outer }),
		y = track({ name: outer, axis: 1 }),
		zoom = track({ name: "ADBE_Scale_5_9" }),
		angle = track({ name: "ADBE_Rotate_Z_5_10" }),
		alpha = track({ name: "ADBE_Opacity_5_11" });
	const cx = track({ name: inner }),
		cy = track({ name: inner, axis: 1 }),
		factor = track({ name: "ADBE_Scale_4_6" }),
		spin = track({ name: "ADBE_Rotate_Z_0_2" });
	const blur = track({ name: "ADBE_IE_f27e10b94d011bf31c57ec1-0002_5_7" }),
		noise = track({ name: "ADBE_IE_92959d1fb849aa97f8ff858-0001_3_4" }),
		exposure = track({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_2_3" });
	const amount = track({ name: "ADBE_IE_a5be906a74ef7c9be2a4ec6-0004_1_2" });
	const red = track({ name: "ADBE_IE_2528058df9f12b8e1d3123e-0002_0_0" }),
		blue = track({ name: "ADBE_IE_2528058df9f12b8e1d3123e-0003_0_1" });
	return ({ seconds }: Pick<FrameTime, "seconds">) => {
		const t = {
			frame: (((Math.round(seconds * 1e6) / 1e6) * ctrl.rate) % 1) * 90,
		};
		const dy = cy(t) - 960,
			mag = ctrl.power;
		return {
			blur: [Math.max(0, Math.floor(blur(t)))],
			background: [
				x(t),
				y(t),
				zoom(t) / 100,
				angle(t),
				(alpha(t) / 100) * ctrl.background,
			],
			pose: [
				dy === 0 ? 0 : (cx(t) / 1080 - 0.5) * mag,
				(dy / 1920) * mag,
				1 + (factor(t) / 100 - 1) * mag,
				spin(t) * mag,
			],
			noise: [(noise(t) / 100 + 1) * ctrl.shape - 1, exposure(t) * ctrl.light],
			radial: [amount(t) * mag],
			fringe: [(red(t) * 0.004 - 0.2) * ctrl.x, (blue(t) * 0.004 - 0.2) * 0.5],
		};
	};
}
export function openHeartbeat(session: LayerSession & { kind: HeartbeatKind }) {
	const graph = layerGraph(session),
		[blur, base, move, warp, zoom, color] = materialStages(session),
		read = heartbeatClock({ ...session.data, values: session.values });
	let current: { frame: FrameTime; state: ReturnType<typeof read> } | undefined;
	function clock(key: keyof ReturnType<typeof read>) {
		return (f: FrameTime) => {
			if (current?.frame !== f) current = { frame: f, state: read(f) };
			return current.state[key];
		};
	}
	const u_ScreenParams = screenParams(session);
	const overlay = clock("background");
	const diffuse = graph.during({
		visible: (f) => overlay(f)[4] !== 0,
		render: () => {
			let layer = 0;
			for (const u_Angle of [0, 90]) {
				layer = graph.stage({
					source: esFragment({
						bytes: blur,
						replace: { u_Sample: "qClock.x" },
					}),
					inputs: { u_InputTex: layer },
					uniforms: { u_ScreenParams, u_Steps: 1, u_Angle },
					clock: clock("blur"),
				});
			}
			return layer;
		},
	});
	const back = graph.stage({
		source: esFragment({
			bytes: base,
			replace: {
				moveSize1: "qClock.xy",
				size1: "qClock.zz",
				angle1: "qClock.w",
				opacity1: "qExtra.x",
			},
		}),
		inputs: { u_InputTex: 0, transformTex: diffuse },
		uniforms: { screenSize: [1080, 1920] },
		clock: overlay,
	});
	const pose = graph.stage({
		source: esFragment({
			bytes: move,
			replace: {
				moveSize2: "qClock.xy",
				size2: "qClock.zz",
				angle2: "qClock.w",
			},
		}),
		inputs: { u_InputTex: back },
		uniforms: { screenSize: [1080, 1920] },
		clock: clock("pose"),
	});
	const shape = graph.stage({
		source: roundLattice({
			source: esFragment({
				bytes: warp,
				replace: { u_Contrast: "qClock.x", u_Intensity: "qClock.y" },
			}),
		}),
		inputs: { inputImageTexture: pose },
		uniforms: {
			u_ScreenParams,
			...turbulenceUniforms({ scale: 10, tile: 3 }),
			u_Evolution: 0,
			u_Offset_E: 0,
		},
		clock: clock("noise"),
	});
	const image = graph.stage({
		source: esFragment({ bytes: zoom, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: shape },
		uniforms: {
			u_ScreenParams,
			u_Alpha: 1,
			u_Quality: 10,
			u_Center: [0.5, 0.5],
		},
		clock: clock("radial"),
	});
	graph.stage({
		source: esFragment({
			bytes: color,
			replace: { offset_x: "qClock.x", offset_y: "qClock.y" },
		}),
		inputs: { inputImageTexture: image },
		uniforms: {},
		clock: clock("fringe"),
	});
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
