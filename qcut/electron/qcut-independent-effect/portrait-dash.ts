import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import { type FrameTime, layerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface DashSettings {
	script: Buffer;
	values: readonly (number | undefined)[];
}

export function dashMotion({ script, values }: DashSettings) {
	const [light = 0.6, speed = 0.6, size = 0.5, strength = 0.7] = values;
	// This export repeats the shake track. Keep the last binding, as the package does.
	const text = script.toString("utf8");
	const shakeKey = /\["ADBE_Position_0_0"\]\s*=/;
	const source =
		text.split(shakeKey).length !== 3
			? script
			: Buffer.from(text.replace(shakeKey, '["unusedPosition"]='));
	const channel = layerAnimation({
		animation: source,
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	});
	const path = ({ name, gain = 1 }: { name: string; gain?: number }) => {
		const x = channel({ name }),
			y = channel({ name, axis: 1 });
		return ({ time }: { time: number }) => [
			(x({ time }) / 1080 - 0.5) * gain,
			(0.5 - y({ time }) / 1920) * gain,
		];
	};
	const pan = path({ name: "ADBE_Offset_0001_0_0" });
	const lead = path({ name: "ADBE_Position_3_2" });
	const trail = path({ name: "ADBE_Position_2_1" });
	const shake = path({ name: "ADBE_Position_0_0", gain: strength / 0.7 });
	const exposure = channel({
		name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_2_1",
	});
	const offset = channel({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0002_2_2" });
	const widths = [0, 1].map((i) =>
		channel({ name: "ADBE_Motion_Blur_0002_0_" + i })
	);
	return cameraClock({
		evaluate: ({ seconds }) => {
			const progress = ((seekSeconds({ seconds }) % (63 / 30)) * 30) / 47;
			const stamp = ({ p }: { p: number }) => ({
				time: (p / 0.6) * speed * 45,
			});
			const now = stamp({ p: progress });
			const future = progress + 1 / 30;
			const before = stamp({ p: Math.max(0, progress - 1 / 30) });
			return {
				widths: widths.map((track) => Math.floor(track(now) / 2)),
				trail: [
					...trail(now),
					...trail(stamp({ p: future < 0.31 ? 0 : future })),
					size * 2.26,
				],
				offsets: [...pan(now), ...lead(now)],
				shake: [...shake(now), ...shake(before), 0.178],
				exposure: [(exposure(now) * light) / 0.6, offset(now)],
			};
		},
	});
}

export function dashGraph(
	options: DashSettings & {
		width: number;
		height: number;
		shaders: readonly Buffer[];
	}
) {
	const { width, height, shaders } = options;
	if (shaders.length !== 7) throw new Error("Invalid portrait dash material.");
	const [cut, blur, shutter, down, combine, expose, finish] = shaders;
	const motion = dashMotion(options);
	const graph = layerGraph(options);
	const u_ScreenParams = screenParams(options);
	const subject = graph.stage({
		source: fragment({ bytes: cut }),
		inputs: { bgmask: -1, u_albedo: 0 },
		uniforms: {},
	});
	const [lead, trail] = [0, 1].map((index) =>
		graph.stage({
			source: fragment({ bytes: blur, replace: { u_Sample: "qClock.x" } }),
			inputs: { u_InputTexture: subject },
			uniforms: {
				u_ScreenParams,
				u_Steps: 2,
				u_Angle: 0,
				u_ExpandFlag: 0,
				u_mirrorEdge: 0,
			},
			clock: (f) => [motion(f).widths[index]],
		})
	);
	const smear = ({
		input,
		clock,
		tile,
		min,
		max,
		center,
	}: {
		input: number;
		clock: (f: FrameTime) => number[];
		tile: number;
		min: number;
		max: number;
		center: number;
	}) =>
		graph.stage({
			source: fragment({
				bytes: shutter,
				replace: {
					CurrOffset: "qClock.xy",
					PrevOffset: "qClock.zw",
					vIntensity: "qExtra.x",
				},
			}),
			inputs: { inputImageTexture: input },
			uniforms: {
				u_ScreenParams,
				PrevScale: [1, 1],
				CurrScale: [1, 1],
				uTileMaskRect: [tile, tile],
				minSamples: min,
				maxSamples: max,
				vCenter: center,
			},
			clock,
		});
	const ghost = smear({
		input: trail,
		clock: (f) => motion(f).trail,
		tile: 1,
		min: 2.947,
		max: 4,
		center: 0.005,
	});
	const half = graph.stage({
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
		source: fragment({ bytes: down }),
		inputs: { u_albedo: 0 },
		uniforms: { shake: [0, 0] },
	});
	const composite = graph.stage({
		source: fragment({
			bytes: combine,
			replace: { uvTransform: "qClock.xy", motionTransform: "qClock.zw" },
		}),
		inputs: {
			bgmask: -1,
			u_albedo: 0,
			shake: half,
			motion_blur_ghost: ghost,
			motion_blur: lead,
		},
		uniforms: { u_ScreenParams },
		clock: (f) => motion(f).offsets,
	});
	const shaken = smear({
		input: composite,
		clock: (f) => motion(f).shake,
		tile: 2,
		min: 1.782,
		max: 8.263,
		center: 0.004,
	});
	const adjusted = graph.stage({
		source: fragment({
			bytes: expose,
			replace: { u_Intensity: "qClock.x", u_Offset: "qClock.y" },
		}),
		inputs: { u_InputTex: shaken },
		uniforms: { u_GrayscaleCorrect: 1, use_linear_light: 0 },
		clock: (f) => motion(f).exposure,
	});
	graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { inputTex: adjusted, u_albedo: 0 },
		uniforms: {},
	});
	return graph;
}
