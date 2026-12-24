import { fragment, historyStep, type Stage } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import type { PulseSeekMaterial } from "./layer-pulse-seek.js";

export function shutdownPhase({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	const rate = speed === undefined ? 1 : 0.5 + 1.5 * speed;
	return Math.floor((Math.round(seconds * 1e6) / 1e6) * 30 * rate) % 36;
}
export function analogShutdown({
	width,
	height,
	frameRate,
	values,
	shaders: [shift, distort, film, line],
}: PulseSeekMaterial) {
	const [speed, horizontal, vertical] = values;
	const step = historyStep({ frameRate });
	const chroma = (value?: number) => (value === undefined ? 1 : 12 * value - 6);
	const base = {
		baseTexWidth: width,
		baseTexHeight: height,
		blendMode: 0,
		alphaFactor: 1,
	};
	const passes: Stage[] = [
		{
			source: fragment({
				bytes: shift,
				replace: { u_texeloffset: "qExtra.x" },
			}),
			inputs: { inputImageTexture: 0 },
			uniforms: {
				u_iwidthoffset: chroma(horizontal) / width,
				u_iheightoffset: chroma(vertical) / height,
			},
		},
		{
			source: fragment({
				bytes: distort,
				replace: {
					u_xscale: "qClock.x",
					u_yscale: "qClock.y",
					u_time: "qClock.z",
				},
			}).replace("uniform int u_black;", "#define u_black int(qClock.w)"),
			inputs: { inputImageTexture: 1 },
			uniforms: { u_freq: 10000.5 },
		},
		{
			source: fragment({ bytes: film }),
			inputs: { inputImageTexture: 2, blendTexture: -1 },
			uniforms: { ...base, fullBlendTexSize: [500, 899] },
		},
		{
			sourceAlpha: true,
			source: fragment({ bytes: line }),
			inputs: { inputImageTexture: 3, _MainTex: -2 },
			uniforms: { ...base, fullBlendTexSize: [500, 889] },
		},
		sourceOverStage({ layer: 4 }),
	];
	let seed = 1;
	// Darwin Lua consumes two draws on each active update, even if the 30 Hz tick repeats.
	const draw = ({ count }: { count: number }) => {
		seed = (16807 * seed) % 2147483647;
		return Math.floor((seed / 2147483647) * count);
	};
	let last: number[] = [];
	const clock = (stamp: { seconds: number; duration: number }) => {
		const move = step(stamp);
		if (move === 1) return last;
		if (!move) {
			seed = 1;
			last = [0.1, 0.1, 0.1, 1, 0, 0, 0, 0];
		}
		const phase = shutdownPhase({ seconds: stamp.seconds, speed });
		last =
			phase < 6
				? [
						(draw({ count: 10 }) + 1) / 100,
						(draw({ count: 301 }) + 100) / 6000,
						phase / 1000,
						0,
						phase >= 4 ? 180 : 0,
						0,
						0,
						0,
					]
				: [last[0], last[1], last[2], 1, 0, 0, 0, 0];
		return last;
	};
	const indices = ({ seconds }: { seconds: number }) => {
		const phase = shutdownPhase({ seconds, speed });
		return [phase < 6 ? 9 : Math.min(9, phase - 3)];
	};
	return {
		passes,
		clock,
		premultiply: { name: "clipname2_000.png", rounding: "floor" as const },
		clockVectors: 2 as const,
		indices,
	};
}
