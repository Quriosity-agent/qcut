import { readCurveSet } from "./animation-curves.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { type LayerSession, openLayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export function repeatRate({ speed }: { speed?: number }) {
	if (speed === undefined) return 1;
	if (speed === 0) return 0;
	return speed < 1 / 3 ? 0.2 + 2.4 * speed : 0.5 + 1.5 * speed;
}
export function repeatVideoFrame({ elapsed }: { elapsed: number }) {
	const frame = Math.floor(elapsed * 30);
	return frame < 180 ? Math.max(0, frame - 1) : frame % 180;
}
export function openRepeat({ values, ...session }: LayerSession) {
	const { data, width, height } = session;
	const [size = 1, intensity = 1, light = 1, texture = 1, speed] = values;
	const [overlay, x, y, lens, filter] = materialStages({ data });
	if (!data.animation) throw new Error("Missing repeat zoom animation.");
	const [focus, exposure] = readCurveSet({
		text: data.animation.toString(),
		name: "AE",
		tracks: ["BCC6LensBlur-9961714", "ADBE Opacity"],
		iterations: 17,
	});
	const graph = layerGraph({ width, height });
	const cycle = 72 / 23.976;
	const rate = repeatRate({ speed });
	const elapsed = ({ seconds }: FrameTime) =>
		(Math.round(seconds * 1e6) / 1e6) * rate;
	const screen = [width, height].map(
		(s) => (s * 1080) / Math.min(width, height)
	);
	const wide = width / height >= 7 / 6;
	const rotation = wide ? "vec2(p.y,-p.x)" : "p";
	const [w, h] = wide ? [screen[1], screen[0]] : screen;
	let layer = graph.stage({
		source: fragment({
			bytes: overlay,
			replace: { u_opacity1: "qClock.x" },
		}).replace(
			"#define v_uv1 vUv",
			"uniform vec2 display, rectangle;\nvec2 mapped(){vec2 p=(vUv-.5)*display; vec2 pos=" +
				rotation +
				"/rectangle;return vec2(pos.x,-pos.y)+.5;}\n#define v_uv1 mapped()"
		),
		inputs: { u_base: 0, u_src1: -2 },
		uniforms: {
			display: screen,
			rectangle: [Math.max(w, (h * 9) / 16), Math.max(h, (w * 16) / 9)],
		},
		clock: ({ seconds, duration }) => [
			texture *
				Math.max(
					0,
					Math.min(1, (duration - seconds) / Math.min(0.5, duration))
				),
		],
	});
	const clock = (time: FrameTime) => [
		focus({ seconds: elapsed(time) % cycle })[0] / 36,
	];
	// The blur chain ping-pongs between the authored portrait target and the full-size output.
	const intermediate = { width: 720, height: 1280 };
	const replace = { u_SizeScale: "qClock.x" };
	for (const u_Angle of [0, 60, -60])
		layer = graph.stage({
			...(u_Angle === 60 ? {} : intermediate),
			source: fragment({ bytes: lens, replace }),
			inputs: { u_Albedo: layer },
			uniforms: {
				u_Size: size * 1.2,
				u_Bright: intensity * 5,
				u_Angle,
				u_ScreenSize: screen,
			},
			clock,
		});
	for (const [bytes, u_Angle] of [
		[x, 0],
		[y, 90],
	] as const)
		layer = graph.stage({
			...(u_Angle === 90 ? intermediate : {}),
			source: fragment({ bytes, replace }),
			inputs: { u_InputTex: layer },
			uniforms: {
				u_Angle,
				u_Strength: size * 0.4,
				u_ScreenSize: [...screen, 0, 0],
			},
			clock,
		});
	layer = graph.stage({
		source: fragment({ bytes: filter, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_src: layer, u_lut: -1 },
		uniforms: {},
		clock: (time) => [
			(exposure({ seconds: elapsed(time) % cycle })[0] * light) / 100,
		],
	});
	graph.stage(sourceOverStage({ layer }));
	return openLayerSession({
		...session,
		graph,
		video: (time) => [repeatVideoFrame({ elapsed: elapsed(time) })],
	});
}
