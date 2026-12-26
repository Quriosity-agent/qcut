import { twinGraph } from "./portrait-twin.js";
import { radialGraph } from "./portrait-radial.js";
import { readSeekTracks } from "./seek-keyframes.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { createContourReader, type MatteContour } from "./matte-contours.js";
import type { PORTRAIT_CLONES } from "./portrait-clone-presets.js";

export interface CloneOptions {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}
export interface CloneUpdate {
	seconds: number;
	duration: number;
	bytes: Uint8Array;
}

function fanCenter({ width, height }: { width: number; height: number }) {
	let cursor = 0;
	let last = -1;
	const slots: number[][] = [];
	return ({
		subject,
		seconds,
	}: {
		subject?: MatteContour;
		seconds: number;
	}) => {
		if (seconds < last) {
			slots.length = 0;
			cursor = 0;
		}
		last = seconds;
		const center = subject
			? [
					Math.fround((subject.minX + subject.maxX) / (2 * width)),
					Math.fround(1 - (subject.minY + subject.maxY) / (2 * height)),
				]
			: [0.5, 0.5];
		slots[cursor] = center;
		cursor = (cursor + 1) % 10;
		// Weight is attached to the physical buffer slot, even when the write cursor wraps.
		let x = 0,
			y = 0,
			total = 0;
		for (const [i, p] of slots.entries()) {
			const w = Math.exp(-0.5 * (i / slots.length / 0.1) ** 2);
			x += p[0] * w;
			y += p[1] * w;
			total += w;
		}
		return [x / total, y / total];
	};
}
export function fanTime({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	// Slider events keep double precision. Only the authored span vector is float32.
	const scale = 3 * (1.1 - speed);
	const span = Math.fround(0.2),
		middle = Math.fround(0.065);
	const time =
		(Math.round(seconds * 1e6) / 1e6) % (scale * (span * 2 + middle));
	const phase = time / scale;
	const leave = Math.max(0, 1 - (phase - span - middle) / span);
	const progress = phase <= span ? phase / span : Math.min(1, leave);
	const zoom =
		phase <= span ? 0 : phase < span + middle ? (phase - span) / middle : leave;
	return { progress, zoom };
}

function slideGraph({ shaders, width, height, script, values }: CloneOptions) {
	const graph = layerGraph({ width, height });
	const [direction = 0.5, speed = 0.5, blur = 0.5, filter = 1, shake = 0.5] =
		values;
	const sample = readSeekTracks({
		text: script.toString("utf8"),
		counts: [1, 1, 1, 1],
	});
	const span = 0.63333 * (1.5 - Math.fround(speed));
	const w = Math.max(1, Math.floor(width * 0.5)),
		h = Math.max(1, Math.floor(height * 0.5));
	function motion({ seconds }: { seconds: number }) {
		const progress = Math.min(
			1,
			((Math.round(seconds * 1e6) / 1e6) % (span + 0.2)) / span
		);
		const [radius, third, second, first] = sample({ progress });
		return [
			first / 832,
			second / 832,
			third / 832,
			progress,
			Number(progress > 10 / 19 && progress < 0.99),
			Math.trunc(((radius / 6) * Math.max(width, height)) / 1280),
		];
	}
	let current: number[] = [];
	const cut = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_albedo: 0, u_matting: -1 },
		uniforms: {},
	});
	const blurred = graph.stage({
		width: w,
		height: h,
		source: fragment({ bytes: shaders[1] }).replace(
			"uniform int BlurSize;",
			"#define BlurSize int(qExtra.y)"
		),
		inputs: { u_albedo: cut },
		uniforms: {
			u_direction: direction,
			u_BlurStep: 2 * blur,
			u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
		},
		clock: () => current,
	});
	const backdrop = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { u_albedo: 0, u_MaskTex: -1, u_filter: -2 },
		uniforms: { uniAlpha: filter },
	});
	graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: {
				u_move: "qClock.xyz",
				u_process: "qClock.w",
				u_shake: "qExtra.x",
			},
		}),
		inputs: { u_matting: blurred, u_albedo: backdrop },
		uniforms: {
			// biome-ignore lint/suspicious/noApproximativeNumericConstant: The authored offset is rounded to three decimals.
			u_dis: 1.414,
			u_direction: direction,
			u_scale: 0.06 * shake,
		},
		clock: () => current,
	});
	return {
		...graph,
		update: ({ seconds }: CloneUpdate) => {
			current = motion({ seconds });
		},
	};
}
export function portraitCloneGraph({
	profile,
	...options
}: CloneOptions & { profile: (typeof PORTRAIT_CLONES)[number] }) {
	if (profile.layout === "twin") return twinGraph(options);
	if (profile.layout === "radial") return radialGraph(options);
	if (profile.layout === "slide") return slideGraph(options);
	const { width, height, maskWidth, maskHeight, shaders, values } = options;
	const graph = layerGraph({ width, height });
	const [
		vertical = 0.3,
		size = 0.62,
		range = 0.4,
		speed = 0.55,
		horizontal = 0.3,
	] = values;
	const read = createContourReader({ width: maskWidth, height: maskHeight });
	const track = fanCenter({ width: maskWidth, height: maskHeight });
	let center = [0.5, 0.5];
	let phase = fanTime({ seconds: 0, speed });
	const update = ({ seconds, bytes }: CloneUpdate) => {
		phase = fanTime({ seconds, speed });
		center = track({ subject: read({ bytes })[0], seconds });
	};
	const fan = graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: {
				u_rotateCenterPoint: "qClock.xy",
				u_rotation1Offset: "vec2(.2,.297)*qClock.z",
				u_rotation2Offset: "vec2(0.,.411)*qClock.z",
				u_rotation3Offset: "vec2(-.2,.205)*qClock.z",
				u_rotation1: "radians(-14.844)*qClock.z",
				u_rotation2: "radians(.7)*qClock.z",
				u_rotation3: "radians(13.5)*qClock.z",
				u_rotation1Scale: "1.-.112*qClock.z",
				u_rotation2Scale: "1.-.138*qClock.z",
				u_rotation3Scale: "1.-.092*qClock.z",
			},
		}),
		inputs: { u_inputTex: 0, u_maskTex: -1 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_rotationAllOffset: [0.1 * (horizontal - 0.5), 0.2 * (vertical - 0.5)],
			u_rotationDistance: 1.5 * range,
			u_rotationAllSacle: 0.5 + size,
		},
		clock: () => [...center, phase.progress],
	});
	const blurred = graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: { u_Angle: "0.", u_Strength: "qClock.x" },
		}).replace(
			"#ifdef GLOWSAMPLE",
			"#define GLOWSAMPLE qClock.x\n#ifdef GLOWSAMPLE"
		),
		inputs: { u_InputTex: fan },
		uniforms: {},
		clock: () => [Math.floor((1 - phase.progress) * 50)],
	});
	graph.stage({
		inputs: { inputImageTexture: blurred },
		uniforms: {},
		source: fragment({
			bytes: shaders[1],
			replace: { u_inputScale: "qClock.x" },
		}),
		clock: () => [1 + 0.5 * phase.zoom],
	});
	return { ...graph, update };
}
