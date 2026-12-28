import { layerGraph, type FrameTime } from "./layer-composition.js";
import { lightingGlow, lightingKeys } from "./lighting-glow.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function lightningClock({
	speed,
	frameRate,
}: {
	speed: number;
	frameRate: number;
}) {
	if (!Number.isFinite(frameRate) || frameRate <= 0)
		throw new RangeError("Invalid lightning frame rate.");
	const rate = 0.5 + 1.5 * Math.fround(speed);
	const start = 14 / 30 / rate;
	return ({ seconds, duration }: Pick<FrameTime, "seconds" | "duration">) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid lightning time.");
		const time = Math.round(seconds * 1e6) / 1e6;
		const period = 3 / rate;
		const secondsInCycle = time % period;
		// Negative seeks do not prime the video decoder. Reconstruct the first visible tick of this cycle.
		const reveal = Math.floor(time / period) * period + start;
		const first = Math.ceil(reveal * frameRate) / frameRate;
		const skippedStart = first - reveal >= 1 / 30;
		const fade = Math.max(
			0,
			Math.min(1, 2 * (Math.max(3, duration) - seconds))
		);
		const sourceTime = Math.max(0, Math.min(1, secondsInCycle - start));
		return {
			secondsInCycle,
			start,
			fade,
			time: (secondsInCycle * rate * 89) / 3,
			index: Math.max(0, Math.floor(sourceTime * 30) - Number(skippedStart)),
		};
	};
}

export function portraitLightningGraph({
	width,
	height,
	frameRate,
	script,
	shaders,
	values,
}: {
	width: number;
	height: number;
	frameRate: number;
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	if (shaders.length !== 13) throw new Error("Incomplete lightning material.");
	const [motion, exposure, optical, radial, tone] = shaders;
	const [
		speed = 0.33,
		distortion = 0,
		luminance = 1,
		intensity = 1,
		color = 0,
		background = 1,
	] = values;
	const graph = layerGraph({ width, height });
	const screen = screenParams({ width, height });
	const at = lightningClock({ speed, frameRate });
	const key = lightingKeys({ script });
	const x = key({ name: "ADBE_Position_0_0" });
	const y = key({ name: "ADBE_Position_0_0", axis: 1 });
	const scaleX = key({ name: "ADBE_Scale_0_1" });
	const scaleY = key({ name: "ADBE_Scale_0_1", axis: 1 });
	const level = key({ name: "ADBE_IE_db589a16da76979db22003c_0003_0_0" });
	const lens = key({ name: "ADBE_Optics_Compensation_0001_0_1" });
	const alpha = key({ name: "ADBE_IE_f678cce090123d2f0e93b84_0004_0_0" });
	const light = key({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf_0001_0_0" });
	const cutoff = key({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf_0003_0_1" });
	const opacity = key({ name: "ADBE_Opacity_0_2" });
	const amount = key({ name: "ADBE_IE_a5be906a74ef7c9be2a4ec6_0004_0_0" });
	const gain = 1 + distortion;
	let state = at({ seconds: 0, duration: 3 });
	const moved = graph.stage({
		source: fragment({
			bytes: motion,
			replace: {
				moveScaleX: "qClock.x",
				moveScaleY: "qClock.y",
				movePositionX: "qClock.z",
				movePositionY: "qClock.w",
				danchu: "qExtra.x",
			},
		}),
		inputs: { inputTexture: 0 },
		uniforms: {},
		clock: (f) => {
			state = at(f);
			const factor = gain * state.fade;
			return [
				1 + (scaleX(state) / 100 - 1) * factor,
				1 + (scaleY(state) / 100 - 1) * factor,
				(x(state) / 1080 - 0.5) * intensity,
				(y(state) / 1920 - 0.5) * intensity,
				state.fade,
			];
		},
	});
	const exposed = graph.stage({
		source: fragment({
			bytes: exposure,
			replace: {
				u_redExposure: "qClock.x",
				u_greenExposure: "qClock.x",
				u_blueExposure: "qClock.x",
			},
		}),
		inputs: { u_inputTexture: moved },
		uniforms: {
			u_gamma: 2.2,
			u_noUseLinearLight: 0,
			u_redOffset: 0,
			u_greenOffset: 0,
			u_blueOffset: 0,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
		},
		clock: () => [level(state) * state.fade],
	});
	const warped = graph.stage({
		source: fragment({
			bytes: optical,
			replace: { u_Strength: "qClock.x", danchu: "qClock.y" },
		}),
		inputs: { inputTex: exposed },
		uniforms: {
			w: width,
			h: height,
			wh: [width, height],
			u_ScreenParams: screen,
		},
		clock: () => [lens(state) * gain, state.fade],
	});
	const zoom = graph.stage({
		source: fragment({ bytes: radial, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_inputTexture: warped },
		uniforms: {
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_blurType: 0,
			u_center: [0.5, 0.5],
			u_quality: 10,
			u_sampleScale: 15,
			u_sampleBias: 20,
			u_weightDecay: 1,
			u_normalizationSample: 50,
			u_dither: 0,
			u_borderType: 0,
			u_blurAlpha: 1,
		},
		clock: () => [
			Math.min(250, Math.max(-250, amount(state) * gain * state.fade)) / 200,
		],
	});
	const graded = graph.stage({
		source: fragment({
			bytes: tone,
			replace: { u_oriAlpha: "qClock.x", danchu: "qClock.y" },
		}),
		inputs: { u_InputTexture: zoom },
		uniforms: {
			u_shadowColor: [0, 0, 0, 1],
			u_highlightColor: [1, 1, 1, 1],
			u_middleColor: [148 / 255, 193 / 255, 251 / 255, 1],
			colorIns: color,
		},
		clock: () => [alpha(state) / 100, state.fade],
	});
	const glow = lightingGlow({
		width,
		height,
		graph,
		layer: graded,
		materials: shaders.slice(5, 11),
		color,
		brightness: () => light(state) * luminance * state.fade,
		threshold: () => cutoff(state) * state.fade,
	});
	const mixed = graph.stage({
		source: fragment({
			bytes: shaders[11],
			replace: { brightnessOpacity: "qClock.x" },
		}),
		inputs: { inputTexture: graded, glowTexture: glow },
		uniforms: {},
		clock: () => [(opacity(state) / 100) * state.fade],
	});
	graph.stage({
		source: fragment({
			bytes: shaders[12],
			replace: {
				currentTime: "qClock.x",
				videoStartTime: "qClock.y",
				danchu: "qClock.z",
			},
		}),
		inputs: { originalTex: 0, inputTexture: mixed, _MainTex: -1 },
		uniforms: {
			u_ScreenParams: screen,
			mp4OpacityIns: background,
			colorIns: color,
		},
		clock: () => [state.secondsInCycle, state.start, state.fade],
	});
	return {
		...graph,
		indices: (stamp: Pick<FrameTime, "seconds" | "duration">) => ({
			clips: [at(stamp).index],
			streams: [],
		}),
	};
}
