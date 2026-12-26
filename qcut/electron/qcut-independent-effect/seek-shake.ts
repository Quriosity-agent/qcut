import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { shakeCamera } from "./shake-camera.js";

export function openShake(session: LayerSession) {
	const { animation } = session.data;
	if (!animation) throw new Error("Missing camera motion data.");
	const graph = layerGraph(session);
	const [camera, glow, blur, exposure] = materialStages(session);
	const { screen, matrices, count, tone } = shakeCamera({
		...session,
		animation,
	});
	let previous: { frame: FrameTime; values: number[] } | undefined;
	function clock(frame: FrameTime) {
		if (previous?.frame !== frame) previous = { frame, values: tone(frame) };
		return previous.values;
	}
	let input = graph.stage({
		source: fragment({ bytes: camera }),
		inputs: { u_sprite: 0 },
		uniforms: { u_screen_size: screen, u_sprite_size: screen },
		samples: [{ name: "u_matrices", width: 3, count, sample: matrices }],
	});
	const u_ScreenParams = screenParams(session);
	for (const u_Angle of [45, -45]) {
		input = graph.stage({
			source: fragment({
				bytes: glow,
				replace: {
					u_Size: "qClock.x",
					u_SizeScale: "qClock.y",
					u_Bright: "qClock.z",
				},
			}),
			inputs: { u_Albedo: input },
			uniforms: { u_ScreenParams, u_Angle },
			clock,
		});
	}
	for (const u_Angle of [0, 90]) {
		input = graph.stage({
			source: fragment({
				bytes: blur,
				replace: { u_Strength: "qClock.x * 0.5", u_SizeScale: "qClock.y" },
			}),
			inputs: { u_InputTex: input },
			uniforms: { u_ScreenParams, u_Angle },
			clock,
		});
	}
	graph.stage({
		source: fragment({ bytes: exposure, replace: { u_Intensity: "qClock.w" } }),
		inputs: { u_InputTex: input },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1 },
		clock,
	});
	return openLayerSession({ ...session, graph });
}
