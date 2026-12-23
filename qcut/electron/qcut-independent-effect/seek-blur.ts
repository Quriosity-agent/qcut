import { readSeekTracks } from "./seek-keyframes.js";
import {
	type Stage,
	type GraphSession,
	materialStages,
	fragment,
	openGraphSession,
} from "./seek-graph.js";
import type { SeekBlurKind } from "./seek-blur-presets.js";

interface Settings {
	kind: SeekBlurKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
export function blurGraph({
	kind,
	width,
	height,
	values,
	fragments,
}: Settings & { fragments: Buffer[] }) {
	const [a, b, c, d, e, f] = values;
	const uniforms: Stage["uniforms"] = {
		inputWidth: width,
		inputHeight: height,
	};
	const passes: Stage[] = [];
	const add = ({
		inputs,
		replace = {},
		size,
		overlay = false,
	}: {
		inputs: Stage["inputs"];
		replace?: Record<string, string>;
		size?: number[];
		overlay?: boolean;
	}) => {
		const bytes = fragments[passes.length];
		if (!bytes) throw new Error("Missing blur pass.");
		passes.push({
			inputs,
			uniforms,
			source: fragment({ bytes, replace, overlay }),
			width: size?.[0],
			height: size?.[1],
		});
	};
	const shortSide = Math.min(width, height);
	const horizontal = { inputImageTexture: 0 };
	const vertical = { inputImageTexture: 1 };
	switch (kind) {
		case "cross-shake": {
			// The filter slider event targets the second blur, leaving the transform LUT disabled.
			Object.assign(uniforms, {
				baseTexWidth: width,
				baseTexHeight: height,
				blurSize: 1,
				filterIns: 0,
			});
			add({
				inputs: { inputImageTexture: 0, pass_filter: -1 },
				replace: { posX: "qClock.x", posY: "qClock.y", rotAngle: "qClock.z" },
			});
			const movement = {
				rotAngle: "-qClock.z",
				blurAngle: "qClock.w",
				blurIns: "qExtra.x",
			};
			add({ inputs: vertical, replace: movement });
			add({
				inputs: { inputImageTexture: 2, ColorTexture: -2 },
				replace: {
					...movement,
					lightIns: "qExtra.y",
					colorintensity: "qExtra.y*.2",
					colorbackground: "qExtra.z",
				},
			});
			break;
		}
		case "blue-line":
			uniforms.blurSize = 2 * (b ?? 1);
			add({ inputs: horizontal });
			add({ inputs: vertical });
			add({
				inputs: { inputImageTexture: 2, inputOrigTexture: 0, LineTexture: -1 },
				replace: { divide: "qClock.x" },
				overlay: true,
			});
			break;
		case "tilt-shift": {
			const size = [
				Math.max(1, Math.floor(width * 0.33)),
				Math.max(1, Math.floor(height * 0.33)),
			];
			const angle = (d ?? 0) * Math.PI;
			Object.assign(uniforms, {
				u_srcSize: [width, height],
				u_cocSize: size,
				u_clearRange: a ?? 0.1,
				u_verticalPos: c ?? 0.5,
				u_direction: [Math.cos(angle), Math.sin(angle)],
				u_colorness: e ?? 0.5,
				u_filterInt: f ?? 0,
				u_maxCoc: ((b ?? 0.7) * shortSide) / 9,
			});
			add({ inputs: { u_src: 0, u_filter: -1 }, size });
			add({ inputs: { u_coc: 1 }, size });
			add({ inputs: { u_src: 0, u_coc: 1, u_blur: 2, u_filter: -1 } });
			break;
		}
		case "midnight":
			Object.assign(uniforms, {
				inputWidth: Math.floor((width * 720) / shortSide),
				inputHeight: Math.floor((height * 720) / shortSide),
				center: [0.5, 0.016],
				center2: [1, 1],
				center3: [0.5, 0.907],
			});
			add({ inputs: horizontal, replace: { blurSize: "qClock.x" } });
			add({
				inputs: {
					...vertical,
					textImageTexture: -1,
					textImageTexture2: -2,
					textImageTexture3: -3,
					textImageTexture4: -4,
					textImageTexture5: 0,
				},
				replace: { blurSize: "qClock.x", timePass: "qClock.y" },
			});
			break;
		case "spin-focus": {
			Object.assign(uniforms, {
				imageWidth: width,
				imageHeight: height,
				blurRadius: 2,
				blurStep1: 0.261,
				circleSize: 2,
				uniAlpha: 0,
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			});
			const replace = { blurSize: ".12*qClock.x" };
			add({ inputs: horizontal, replace });
			add({ inputs: vertical, replace });
			add({ inputs: { inputImageTexture: 2 } });
			// The authored sharpen target stays portrait even on landscape footage.
			add({
				inputs: { inputImageTexture: 3, firstBlurTexture: 2 },
				replace: { sharpness: "qClock.x" },
				size: [429, 762],
			});
			add({
				inputs: { inputImageTexture: 4 },
				replace: { blurSize: "-qClock.x" },
			});
			break;
		}
	}
	if (passes.length !== fragments.length)
		throw new Error("Unexpected blur pass count.");
	return passes;
}

export function blurTiming({
	kind,
	values,
	seconds,
	duration,
}: {
	kind: SeekBlurKind;
	values: Settings["values"];
	seconds: number;
	duration: number;
}) {
	const [a, b] = values;
	switch (kind) {
		case "cross-shake": {
			const rate = 0.5 + 1.5 * (b ?? 0);
			const period = (0.5 + 1.5 * (values[2] ?? 0.33)) / rate;
			const cycles = Math.floor(Math.max(3, duration) / period);
			const done = cycles > 0 && seconds >= cycles * period;
			return [Math.min(1, (seconds % period) * rate), done ? 0 : 1];
		}
		case "blue-line": {
			const sweep = (seconds * (0.5 + 1.5 * (a ?? 0.33))) / 2.5;
			return [Math.min(sweep, 1), Math.max(-0.02, 1 - sweep)];
		}
		case "midnight": {
			const remaining = seconds >= 1 ? 0 : Math.max(1 - seconds, 0.3);
			return [5 * remaining * ((a ?? 0.5) + 0.5), seconds > 1 ? 1 : 0];
		}
		case "spin-focus": {
			const period = Math.max(3, duration);
			const time = Math.min(period, seconds * (0.5 + 1.5 * (b ?? 1 / 3)));
			return [2 * (a ?? 0.5) * (1 - Math.abs((2 * time) / period - 1)), 0];
		}
		case "tilt-shift":
			return [0, 0];
	}
}
export function crossShakeClock({
	animation,
	values,
}: {
	animation: Buffer;
	values: Settings["values"];
}) {
	const text = animation.toString("utf8");
	const counts = [5, 7, 1, 9, 6];
	const scenePi = Number(Math.PI.toFixed(5));
	const trackX = readSeekTracks({ text, counts, vectorAxis: 0 });
	const trackY = readSeekTracks({ text, counts });
	const [color = 1, , , shake = 1, light = 1, drift = 1] = values;
	return ({ progress, active }: { progress: number; active: number }) => {
		if (!active) return [];
		const [angle, radius, exposure, y, rotation] = trackY({ progress });
		const x = trackX({ progress })[3];
		return [
			(x - 540) * drift,
			(y - 540) * drift,
			(rotation / 180) * scenePi,
			(-angle / 180) * scenePi,
			(radius / 60) * shake,
			exposure * light,
			color,
		];
	};
}
export async function openSeekBlur({
	kind,
	values,
	...settings
}: Settings & GraphSession) {
	const { width, height, data } = settings;
	const passes = blurGraph({
		kind,
		width,
		height,
		values,
		fragments: materialStages({ data }),
	});

	if (kind === "cross-shake" && !data.animation)
		throw new Error("Missing shake animation.");
	const shake =
		kind === "cross-shake" && data.animation
			? crossShakeClock({ animation: data.animation, values })
			: null;
	return openGraphSession({
		...settings,
		passes,
		premultiply: kind === "midnight" || kind === "blue-line" ? "*" : undefined,
		extendedClock: Boolean(shake),
		clock: ({ seconds, duration }) => {
			const timing = blurTiming({ kind, values, seconds, duration });
			return shake ? shake({ progress: timing[0], active: timing[1] }) : timing;
		},
	});
}
