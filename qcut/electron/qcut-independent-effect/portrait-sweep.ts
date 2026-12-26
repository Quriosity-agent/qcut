import { bodyFrameTime } from "./body-anchor-motion.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_SWEEPS } from "./portrait-sweep-presets.js";

type Sweep = (typeof PORTRAIT_SWEEPS)[number];

export function sweepMotion({
	profile,
	frameRate,
	values,
}: {
	profile: Sweep;
	frameRate: number;
	values: readonly (number | undefined)[];
}) {
	const speed = 0.5 + 2 * (values[0] ?? profile.defaultValue);
	const range = 0.5 + 2 * (values[1] ?? profile.secondaryDefault);
	const hue = values[2] ?? profile.extraControls[0].defaultValue;
	const amplitude = profile.reverse ? -0.2 : 0.3;
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: the controller uses this rounded multiplier before uploading the trail offset.
	const trailArc = 3.1415926;
	let phase = 0;
	return {
		range,
		hue,
		update({ seconds }: { seconds: number }) {
			phase = (bodyFrameTime({ seconds, frameRate }) * speed) % 1.2;
		},
		angle: () => [
			((profile.reverse ? Math.min(phase, 0.6) : phase) / 0.6) * 1.5708,
		],
		trail: () => [
			amplitude * Math.sin((Math.max(0, phase - 0.6) / 1.2) * trailArc),
			0,
		],
	};
}

export function portraitSweepGraph({
	profile,
	width,
	height,
	values,
	frameRate,
	shaders,
}: {
	profile: Sweep;
	width: number;
	height: number;
	frameRate: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	const motion = sweepMotion({ profile, frameRate, values });
	const graph = layerGraph({ width, height });
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const params = [quarter.width, quarter.height];
	const mask = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { inputTexture: -1 },
		uniforms: {},
	});
	let blur = mask;
	for (const index of [1, 2]) {
		blur = graph.stage({
			...quarter,
			source: fragment({ bytes: shaders[index] }),
			inputs: { inputImageTexture: blur },
			uniforms: { u_ScreenParams: params, blurSize: 0.5, stron: motion.range },
		});
	}
	const edge = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_oriTex: mask, u_bluredTex: blur },
		uniforms: {},
	});
	let light = edge;
	for (const direction of [
		[0, 1],
		[1, 0],
	]) {
		light = graph.stage({
			...quarter,
			source: fragment({ bytes: shaders[4] }),
			inputs: { u_InputTex: light },
			uniforms: {
				u_ScreenParams: params,
				u_Direction: direction,
				u_BlurSize: 0.6,
				stron: motion.range,
				u_DelayFactor: 0.9,
			},
		});
	}
	const glow = graph.stage({
		source: fragment({ bytes: shaders[5], replace: { u_Angle: "qClock.x" } }),
		inputs: { u_MaskTex: mask, u_OriTex: edge, u_BlurTex: light, _MainTex: 0 },
		uniforms: {
			u_MattingIntensity: 0,
			u_H: profile.reverse ? 0.75 : 0.5139,
			u_ScreenParams: [width, height],
			fullBlendTexSize: [720, 1280],
			u_Intensity: 2,
			alphaFactor: 0,
			u_Color: profile.reverse ? [0.864, 0, 0.95, 1] : [0, 0.7, 1, 1],
			u_UpOrDown: Number(profile.reverse),
			u_Center: profile.reverse ? [1, 0] : [0, 1],
			u_Angle1: 0,
			u_Smooth: 0.02,
			u_PowOfOri: 1,
			u_PowOfBloom: 1.3,
			stron: motion.hue,
		},
		clock: motion.angle,
	});
	graph.stage({
		source: fragment({
			bytes: shaders[6],
			replace: { u_Direction: "qClock.xy" },
		}),
		inputs: { u_InputTex: 0, u_MattingTex: -1, u_EdgeBloom: glow },
		uniforms: { u_EdgeAlpha: 1, u_TrailAlpha: 0 },
		clock: motion.trail,
	});
	return { ...graph, indices: () => [], update: motion.update };
}
