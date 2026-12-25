import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { readSeekTracks } from "./seek-keyframes.js";
import { streamIndex } from "./seek-stream.js";
import type { PORTRAIT_VIDEOS } from "./portrait-video-presets.js";

type Profile = (typeof PORTRAIT_VIDEOS)[number];

interface Options {
	profile: Profile;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}

const introFrames = 104;
const featherIntro = introFrames / 30;

function featherTime({ script }: { script: Buffer }) {
	// Feather remaps include the authored interpolation ID and flags after each key.
	const text = script
		.toString("utf8")
		.replace(/,\s*\{6417,\s*\},\s*\{0,\s*\},/g, ",");
	const keys = readSeekTracks({ text, counts: [22] });

	return ({ time }: { time: number }) =>
		time > featherIntro
			? time - featherIntro
			: keys({ progress: time / featherIntro })[0];
}

export function portraitVideoGraph({
	profile,
	width,
	height,
	frameRate,
	values,
	shaders,
	script,
}: Options) {
	if (
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length ||
		values.some(
			(n) => n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1)
		)
	)
		throw new RangeError("Invalid portrait video inputs.");
	const graph = layerGraph({ width, height });
	const defaults = [
		profile.defaultValue,
		profile.secondaryDefault,
		...profile.extraControls.map((c) => c.defaultValue),
	];
	const [size, rate, strength, light, glow, filter] = defaults.map((v, i) =>
		Math.fround(values[i] ?? v)
	);
	const speed = Math.fround(0.5 + 1.5 * rate);
	const { layout } = profile;
	const remap = layout === "feathers" ? featherTime({ script }) : undefined;
	function indices({ seconds }: { seconds: number }) {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid portrait video time.");
		const elapsed = Math.round(seconds * 1e6) / 1e6;
		const time = elapsed * speed;
		const stamp = remap?.({ time }) ?? time;
		const clips = profile.clips.map(({ fps, frames, packed }) => {
			// Packed alpha uses a float frame cursor. The separate glow retains sub-frame precision.
			const tick =
				remap && time > featherIntro ? time * fps - introFrames : stamp * fps;
			const frame = Math.floor(remap && packed ? Math.fround(tick) : tick);
			if (layout === "doves")
				return Math.max(0, Math.min(frame, frames - 1) - 1);
			const target = frame % frames;
			// The 60 fps back plate retains the initial delay across wraps.
			if (!target || frame < frames || fps !== 30)
				return Math.max(0, target - 1);
			// A seek landing on the first video frame primes the decoder for this lap.
			// Reconstruct that boundary from the project clock so reverse seeks agree.
			const intro = remap ? featherIntro : 0;
			const start = (frame - target) / fps;
			const first = Math.ceil(((start + intro) * frameRate) / speed);
			const elapsedAtFirst =
				(Math.round((first / frameRate) * 1e6) / 1e6) * speed;
			const primed = (elapsedAtFirst - intro - start) * fps < 1;
			return target - Number(!primed);
		});
		const streams = profile.streams.map(({ fps, strips }) =>
			streamIndex({ seconds: elapsed, speed, fps, frames: strips[0].frames })
		);
		return { clips, streams };
	}
	const add = ({
		index,
		inputs,
		uniforms,
		scale = 1 + size * 0.5,
	}: {
		index: number;
		inputs: Record<string, number>;
		uniforms: Record<string, number>;
		scale?: number;
	}) => {
		const extent = Math.max(width, height) * scale;
		const uv =
			layout === "feathers" && index !== 2
				? `((vUv-vec2(.8,0.))*vec2(${width / extent},${-height / extent})+vec2(.8,1.))`
				: `((vUv-.5)*vec2(${width / extent},${-height / extent})+.5)`;
		const source = fragment({
			bytes: shaders[index],
			replace: { filterInsProgress: "qClock.x" },
		}).replace(/#define sucaiUV vUv/g, `#define sucaiUV ${uv}`);
		// The isolated feather plate is blended onto transparent black with source alpha.
		const sourceAlpha = layout === "feathers" && index === 0;
		return graph.stage({
			inputs,
			uniforms: { sucaiIns: 1, ...uniforms },
			source: sourceAlpha
				? source.replace(/void\s+main\s*\(/, "void layerMain(") +
					"\nvoid main(){ layerMain(); pixel*=pixel.a; }"
				: source,
			clock: ({ seconds, duration }) => [
				layout === "doves"
					? 1
					: Math.max(
							0,
							Math.min(
								1,
								(Math.max(3, duration) - seconds) /
									(layout === "feathers" ? 0.3 : 0.5)
							)
						),
			],
		});
	};
	const mask = { mattingTex: -1, inputImageTexture: 0 };
	const base = { ...mask, filterTex: -2 };
	switch (layout) {
		case "doves": {
			const back = add({
				index: 1,
				inputs: { ...base, _MainTex2: -3 },
				uniforms: { filterIns: strength },
			});
			add({
				index: 0,
				inputs: { inputImageTexture: back, _MainTex2: -4 },
				uniforms: {},
			});
			break;
		}
		case "packets": {
			const back = add({
				index: 0,
				inputs: { ...base, _MainTex: -3, _MainTex2: -5 },
				uniforms: { filterIns: strength },
			});
			add({
				index: 1,
				inputs: { inputImageTexture: back, _MainTex: -4, _MainTex2: -6 },
				uniforms: {},
			});
			break;
		}
		case "butterflies": {
			const back = add({
				index: 0,
				inputs: { ...mask, collinetexture: -2, _MainTex: -4 },
				uniforms: { colline: 1, seqcolline: 0, colline1: 0 },
			});
			add({
				index: 1,
				inputs: { inputImageTexture: back, _MainTex: -3, _MainTex2: -5 },
				uniforms: { lightm: strength },
			});
			break;
		}
		case "feathers": {
			const feathers = add({
				index: 0,
				inputs: { _MainTex: -3 },
				uniforms: {},
				scale: 1,
			});
			const back = add({
				index: 2,
				inputs: { ...base, inputtex: feathers, _MainTex2: -4 },
				uniforms: {
					filterIns: filter,
					sucaiIns: strength,
					lightIns: 1 + 0.2 * light,
				},
			});
			add({
				index: 1,
				inputs: { inputImageTexture: back, _MainTex2: -5 },
				uniforms: { sucaiIns: glow },
				scale: 1,
			});
			break;
		}
	}
	return { ...graph, indices };
}
