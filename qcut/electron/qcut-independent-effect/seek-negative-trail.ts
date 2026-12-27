import { firstTemporalDraw } from "./dv-passes.js";
import { hostTimestamp, seekSeconds } from "./effect-clock.js";
import type { LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";

export function negativeClock({ speed = 0.2 }: { speed?: number }) {
	const first = firstTemporalDraw();
	return ({
		seconds,
		historyChange,
	}: {
		seconds: number;
		historyChange?: number;
	}) => {
		const t = hostTimestamp({ seconds }) % 300;
		const phase = t % 4.4;
		const progress = Math.min(1, Math.max(0, (phase % 2.2) - 1.2));
		return [
			seekSeconds({ seconds }),
			first({ historyChange }),
			t * speed,
			0.5 * (phase < 2.2 ? progress : 1 - progress),
		];
	};
}

export function negativePasses({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
}): Stage[] {
	if (shaders.length !== 7)
		throw new Error("Missing negative trail materials.");
	const [clear, noise, distort, reset, copy, contrast, grade] = shaders;
	const [, filter = 1, intensity, range = 0.774] = values;
	const alpha = intensity === undefined ? 0.936 : 0.7 + intensity * 0.25;
	const source = ({ bytes }: { bytes: Buffer }) =>
		fragment({ bytes, replace: { flag: "qClock.y", iTime: "qClock.x" } });
	const feedback = { cache: 2, age: 1 };
	return [
		{
			source: source({ bytes: clear }),
			history: { inputImageTexture: { cache: 0, age: 1 } },
			inputs: {},
			uniforms: {},
		},
		{
			source: source({ bytes: noise }),
			inputs: { inputImageTexture: 1 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: distort }).replace(
				/texture2D\(mattingImg,[^;]*\)\.r/,
				"0."
			),
			inputs: { oriImageTexture: 0, uvImageTexture: 2 },
			history: { inputImageTexture: { cache: 1, age: 1 } },
			uniforms: {},
		},
		{
			source: source({ bytes: reset }),
			inputs: { inputImageTexture: 3 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: copy }),
			inputs: { inputImageTexture: 4, oriImageTexture: 0 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: contrast }).replace(
				"texture2D(inputImageTexture1,uv0)",
				"(qClock.y>.5?vec4(0.):texture(inputImageTexture1,uv0))"
			),
			inputs: { inputImageTexture: 0 },
			history: { inputImageTexture1: feedback },
			uniforms: { u_alpha: alpha },
		},
		{
			source: fragment({
				bytes: grade,
				replace: {
					u_first: "qClock.y",
					u_colorChange: "qClock.z",
					u_srcColorAlpha: "qClock.w",
				},
			}),
			inputs: { inputImageTexture2: 0, inputImageTexture1: 5, _MainTex: -1 },
			history: { inputImageTexture: feedback },
			uniforms: {
				u_ScreenParams: screenParams({ width, height }),
				u_lightness: 0.95,
				u_lightnessMin: 0.7,
				u_lightnessRange: 0.485,
				u_alpha: alpha,
				u_alpha1: range,
				u_alpha2: 0.95,
				u_colorDiv: 0.785,
				u_filter: filter,
			},
		},
	];
}
export function openNegativeTrail(session: LayerSession) {
	const { frameRate, values } = session;
	const passes = negativePasses({
		...session,
		shaders: materialStages(session),
	});
	return openGraphSession({
		...session,
		passes,
		history: {
			frameRate,
			captures: [2, 4, 6].map((source) => ({ source, depth: 1, stride: 1 })),
		},
		clock: negativeClock({ speed: values[0] }),
	});
}
