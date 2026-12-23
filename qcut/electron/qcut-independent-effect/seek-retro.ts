import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
	type GraphSession,
} from "./seek-graph.js";
import type { SEEK_RETRO_PRESETS } from "./seek-retro-presets.js";
import type { SEEK_FILM_PRESETS } from "./seek-film-presets.js";

export type RetroKind =
	| (typeof SEEK_RETRO_PRESETS)[number]["kind"]
	| (typeof SEEK_FILM_PRESETS)[number]["kind"];
interface Controls {
	kind: RetroKind;
	values: readonly (number | undefined)[];
}
export function retroGraph({
	kind,
	width,
	height,
	values,
	fragments,
}: Controls & {
	width: number;
	height: number;
	fragments: Buffer[];
}): Stage[] {
	const [a, b, c, d] = values;
	const passes: Stage[] = [];
	function add({
		inputs = {},
		uniforms = {},
		animated = false,
		countdown = false,
		flip = false,
	}: {
		inputs?: Stage["inputs"];
		uniforms?: Stage["uniforms"];
		animated?: boolean;
		countdown?: boolean;
		flip?: boolean;
	}) {
		const bytes = fragments[passes.length];
		if (!bytes) throw new Error("Missing retro pass.");
		const source = fragment({
			bytes,
			replace: animated
				? { time: "qClock.x" }
				: countdown
					? { blurSize: "qClock.y" }
					: {},
		});
		passes.push({
			source: flip
				? source.replace(
						"texture2D(blendTexture,uv)",
						"texture2D(blendTexture,vec2(uv.x,1.-uv.y))"
					)
				: source,
			inputs: { inputImageTexture: passes.length, ...inputs },
			uniforms,
		});
	}
	const normal = { alphaFactor: 1, blendMode: 0 };
	switch (kind) {
		case "quality-90": {
			const size = { imageWidth: width, imageHeight: height };
			add({
				inputs: { inputImageTexture2: -1 },
				uniforms: { ...size, uniAlpha: a ?? 1 },
			});
			add({
				uniforms: {
					...size,
					amount: 0.5 * (b ?? 0.63) - 0.25,
					passthrough: 0.79,
				},
			});
			add({
				uniforms: {
					horizon: 0.4 * (c ?? 0.58) - 0.2,
					vertical: ((0.4 * (d ?? 0.51) - 0.2) * width) / height,
				},
			});
			break;
		}
		case "tape-grain":
			add({
				animated: true,
				uniforms: {
					linesAmount: 0.2,
					height,
					k1: 2 * (a ?? 0.5),
					k2: 2 * (b ?? 0.5),
				},
			});
			add({ inputs: { _MainTex: -1 }, uniforms: normal });
			break;
		case "surveillance": {
			const aspect = Math.max(0, (height / width - 1) / (16 / 9 - 1));
			const texture = b ?? 1;
			add({
				inputs: { blendTexture: -1 },
				uniforms: { ...normal, alphaFactor: a ?? 1 },
			});
			add({ inputs: { _MainTex: -2 }, uniforms: normal });
			add({ uniforms: { intensity: c ?? 1 } });
			// The scanline pass retains the authored 4096-line reference across resolutions.
			add({
				animated: true,
				uniforms: {
					count: 0.8 + 1.2 * aspect,
					noiseAmount: (1.05 - 0.75 * aspect) * texture,
					linesAmount: (1.02 - 0.72 * aspect) * texture,
					height: 4096,
				},
			});
			break;
		}
		case "paper-frame":
			add({ inputs: { blendTexture: -1 }, uniforms: normal });
			add({
				inputs: { _MainTex: -2 },
				uniforms: { ...normal, blendMode: 1021 },
			});
			add({ inputs: { _MainTex: -3 }, uniforms: normal });
			break;
		case "countdown":
		case "film-countdown": {
			const blur = {
				inputWidth: width,
				inputHeight: height,
			};
			add({ uniforms: blur, countdown: true });
			add({ uniforms: blur, countdown: true });
			add({
				inputs: { _MainTex: -1 },
				uniforms: {
					baseTexWidth: width,
					baseTexHeight: height,
					fullBlendTexSize: kind === "countdown" ? [500, 500] : [720, 960],
					alphaFactor: 1,
				},
			});
			break;
		}
		case "film-border":
		case "film-border-ii": {
			const layer = {
				baseTexWidth: width,
				baseTexHeight: height,
				fullBlendTexSize: [500, 500],
				alphaFactor: 1,
			};
			add({ inputs: { _MainTex: -2 }, uniforms: layer });
			add({ inputs: { _MainTex: -1 }, uniforms: layer });
			add({
				inputs: { blendTexture: -3 },
				uniforms: { ...normal, blendMode: 1000 },
				flip: true,
			});
			break;
		}
	}
	if (passes.length !== fragments.length)
		throw new Error("Unexpected retro stage count.");
	return passes;
}

export function countdownBlur({
	seconds,
	speed,
	amount = 1,
}: {
	seconds: number;
	speed: number;
	amount?: number;
}) {
	return seconds * speed < 3.3 ? 2 * amount : 0;
}

export function openRetro({
	kind,
	values,
	...settings
}: GraphSession & Controls) {
	const { width, height, data } = settings;
	const streamSpeed =
		kind === "film-countdown" && values[1] !== undefined
			? 0.5 + 1.5 * Math.fround(values[1])
			: 1;
	return openGraphSession({
		...settings,
		passes: retroGraph({
			kind,
			values,
			width,
			height,
			fragments: materialStages({ data }),
		}),
		premultiply: "*",
		streamSpeed,
		nearestAspect: kind === "tape-grain",
		clock: ({ seconds }) => {
			const time = Math.round(seconds * 1e6) / 1e6;
			if (kind === "countdown") return [time, Math.max(0, 2 - time)];
			return [
				time,
				kind === "film-countdown"
					? countdownBlur({
							seconds: time,
							speed: streamSpeed,
							amount: values[0],
						})
					: 0,
			];
		},
	});
}
