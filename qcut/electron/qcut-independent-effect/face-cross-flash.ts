import { lightingRayAxis } from "./lighting-rays.js";
import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { layerChannels } from "./layer-animation.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { lightingGlow } from "./lighting-glow.js";
import { screenParams, sobelSource } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { ease } from "./seek-keyframes.js";
import { roundLattice } from "./seek-turbulence.js";

interface CrossFlash {
	scripts: readonly Buffer[];
	shaders: readonly Buffer[];
	controls: readonly number[];
	graph: LayerGraph;
	width: number;
	height: number;
	coverage: number;
}
function tracks({ script }: { script: Buffer }) {
	const text = script
		.toString("utf8")
		.replace("data.ae_attribute", "local ae_attribute");
	return table(readAnimationLiteral({ text, name: "ae_attribute" }));
}
export function crossFlashClock({
	scripts,
	controls,
}: Pick<CrossFlash, "scripts" | "controls">) {
	if (scripts.length !== 4 || controls.length !== 4)
		throw new Error("Incomplete flash controls.");
	const [, range, luminance, size] = controls;
	const motion = tracks({ script: scripts[0] });
	const keys = layerChannels({ tracks: motion, fullRangeOnMiss: true });
	const x = keys({ name: "ADBE_Position" });
	const y = keys({ name: "ADBE_Position", axis: 1 });
	const glow = keys({ name: "ADBE_Glow_Brightness" });
	const blur = keys({ name: "ADBE_Motion_Blur_Amount" });
	const sparkle = layerChannels({ tracks: tracks({ script: scripts[1] }) })({
		name: "ADBE_Glow_Brightness",
	});
	const angles = list(motion.ADBE_Motion_Blur_Angle).map((raw) => {
		const [, range, endpoints] = list(raw);
		return {
			end: numbers(range)[1],
			angle: 90 - numbers(list(endpoints)[0])[0],
		};
	});
	const gain = range * 3.4;
	return ({ seconds, duration }: Pick<FrameTime, "seconds" | "duration">) => {
		const t = Math.round(seconds * 1e6) / 1e6;
		const phase = (t % 3) / 3;
		const stamp = { time: phase * 90 };
		const progress = Math.min(t / Math.max(2.8, duration), 1);
		const amount = Math.max(0, blur(stamp) * gain);
		const spread =
			size *
			2.27 *
			(1 -
				ease({ progress, segment: { x1: 0, y1: 0.87, x2: 0.43, y2: 0.79 } }) /
					2);
		return {
			time: t,
			angle: angles.find(({ end }) => stamp.time < end)?.angle ?? 90,
			radius: Math.floor(Math.min(16, amount)),
			extra: amount > 16 ? Math.floor(amount / 8) : 0,
			x: (gain * (x(stamp) - 360)) / 720,
			y: (gain * (640 - y(stamp))) / 1280,
			brightness: glow(stamp) * luminance * 1.8,
			highlight: sparkle({ time: 1 + 89 * phase }) / 10,
			opacity: 1 - progress,
			spread,
		};
	};
}
interface LightPass
	extends Pick<
		CrossFlash,
		"graph" | "width" | "height" | "shaders" | "controls"
	> {
	frame: () => ReturnType<ReturnType<typeof crossFlashClock>>;
	layer: number;
}
function crossRays({
	width,
	height,
	graph,
	shaders,
	controls,
	frame,
	layer,
}: LightPass) {
	const size = (factor: number) => ({
		width: Math.max(1, Math.floor(width * factor)),
		height: Math.max(1, Math.floor(height * factor)),
	});
	const half = size(0.5);
	const light = graph.stage({
		...half,
		source: roundLattice({
			source: fragment({
				bytes: shaders[12],
				replace: {
					u_Evolution: "qClock.x",
					iTime: "qClock.y",
					treshold1: "qClock.z",
					treshold2: "qClock.w",
					u_Brightness: "qExtra.x",
				},
			}),
		}),
		inputs: { inputImageTexture: layer, colTex: -5, colTex1: -6 },
		uniforms: {
			u_Cycle: 0,
			u_ScreenParams: screenParams(half),
			blurIns: 4,
			mixColIns: 0,
			u_Offset: [0, 0],
			u_Scale: [0.75, 0.75],
			u_Rotate: 0,
			u_Complexity: 2,
			u_SubImpact: 0.6,
			u_SubScale: 0.56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Contrast: 10,
		},
		clock: () => {
			const { time, highlight } = frame();
			return [
				time,
				time / 6,
				0.95 - highlight * 0.25,
				highlight,
				0.15 * highlight,
			];
		},
	});
	const source = fragment({
		bytes: shaders[15],
		replace: { progressIns: "qClock.x" },
	});
	let result = layer;
	for (const bytes of [shaders[13], shaders[14]]) {
		const inputs = {
			oriInputTex: result,
			bgFilter: -7,
			skinFilter: -8,
			skinMask: -9,
			...lightingRayAxis({
				width,
				height,
				graph,
				bytes,
				flare: light,
				prefix: "",
				spread: () => frame().spread,
			}),
		};
		result = graph.stage({
			source,
			inputs,
			uniforms: { filterIns: 0, u_blurAdjust: controls[3] * 2.27 },
			clock: () => [frame().opacity],
		});
	}
	return result;
}
export function faceCrossFlash({
	scripts,
	controls,
	shaders,
	graph,
	width,
	height,
	coverage,
}: CrossFlash) {
	if (shaders.length !== 16)
		throw new Error("Incomplete cross flash material.");
	const at = crossFlashClock({ scripts, controls });
	let state = at({ seconds: 0, duration: 3 });
	const screen = screenParams({ width, height });
	const edge = graph.stage({
		source: sobelSource({ bytes: shaders[1] }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			brightness: 1,
			grayColor: 1,
			upperLimit: 0,
			lowerLimit: 0,
		},
		clock: (f) => {
			state = at(f);
			return [];
		},
	});
	const blur = fragment({
		bytes: shaders[2],
		replace: {
			u_Angle: "qClock.x",
			u_Strength: "qClock.y",
			u_Steps: "qClock.z",
		},
	});
	function pass({
		input,
		angle,
		radius,
		reduced = false,
	}: {
		input: number;
		angle: number;
		radius: number;
		reduced?: boolean;
	}) {
		const grid = reduced
			? {
					width: Math.max(1, Math.floor(width * 0.3)),
					height: Math.max(1, Math.floor(height * 0.3)),
				}
			: { width, height };
		return graph.stage({
			...grid,
			source: blur,
			inputs: { u_InputTex: input },
			uniforms: { u_ScreenParams: screenParams(grid) },
			clock: () => [angle, radius, 1],
		});
	}
	const edgeTex = pass({
		input: pass({ input: edge, angle: 0, radius: 30 }),
		angle: 90,
		radius: 30,
		reduced: true,
	});
	const blurTex = pass({
		input: pass({ input: 0, angle: 0, radius: Math.floor(80 * controls[0]) }),
		angle: 90,
		radius: 20,
	});
	const detail = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_albedo: 0, blurTex, edgeTex, u_FaceMaskTex: coverage },
		uniforms: { quantity: 6 * controls[0] },
	});
	let motion = graph.stage({
		source: fragment({
			bytes: shaders[4],
			replace: { u_Position: "qClock.xy" },
		}),
		inputs: { u_InputTex: detail },
		uniforms: {},
		clock: () => [state.x, state.y],
	});
	for (const second of [false, true]) {
		motion = graph.stage({
			source: blur,
			inputs: { u_InputTex: motion },
			uniforms: { u_ScreenParams: screen },
			clock: () =>
				second
					? [state.angle, state.extra, state.extra ? 8 : 0]
					: [state.angle, state.radius, 1],
		});
	}
	const filtered = graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: { u_InputTex: motion, u_FilterTex: -4 },
		uniforms: { u_Alpha: 1 },
	});
	const layer = lightingGlow({
		width,
		height,
		graph,
		layer: filtered,
		materials: shaders.slice(6, 12),
		brightness: () => state.brightness,
		threshold: 0.5,
		spread: 0.1,
	});
	return crossRays({
		graph,
		layer,
		width,
		height,
		controls,
		shaders,
		frame: () => state,
	});
}
