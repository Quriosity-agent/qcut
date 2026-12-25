import { layerGraph, type FrameTime } from "./layer-composition.js";
import { readCurveSet } from "./animation-curves.js";
import { readAnimationLiteral, list, table } from "./animation-literal.js";
import {
	layerElapsed,
	layerSpeed,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { vignetteClock } from "./scene-post-clock.js";
import { compositeLastLayer, topDownQuad } from "./source-composite.js";

type Settings = Pick<LayerSession, "width" | "height" | "values" | "data">;

// The first traversal primes the decoders one source frame behind.
// On later wraps the first displayed frame always uses texture zero,
// even when a high playback rate skips several source frames.
export function monitorClipIndex({
	seconds,
	frameRate,
	speed,
	fps,
	frames,
}: {
	seconds: number;
	frameRate: number;
	speed: number;
	fps: number;
	frames: number;
}) {
	const elapsed = layerElapsed({ seconds, speed });
	const previous = layerElapsed({
		seconds: Math.max(0, seconds - 1 / frameRate),
		speed,
	});
	if (Math.floor(elapsed / 3) !== Math.floor(previous / 3)) return 0;
	const index = Math.floor(((elapsed % 3) + 0.0001) * fps);
	return Math.max(0, Math.min(frames - 1, index - Number(elapsed < 3)));
}
function readPositions({ comp }: { comp: Buffer }) {
	const anim = table(
		readAnimationLiteral({ text: comp.toString("utf8"), name: "CompFromAE" })
	);
	const points = list(table(anim.layer0).position);
	if (anim.frameRate !== 30 || points.length !== 91)
		throw new Error("Unexpected monitor motion track.");
	return points.map((p) => {
		const { x, y } = table(p);
		if (
			typeof x !== "number" ||
			typeof y !== "number" ||
			!Number.isFinite(x) ||
			!Number.isFinite(y)
		)
			throw new Error("Invalid monitor motion point.");
		return { x, y };
	});
}

function motionOffset({ span, offset }: { span: number; offset: number }) {
	const scale = Math.fround(1 / span);
	return (
		Math.fround(scale * Math.fround(span / 2)) -
		Math.fround(scale * Math.fround(span / 2 + offset))
	);
}

function monitorMotion({
	animation,
	comp,
	w,
	h,
	intensity,
}: {
	animation: Buffer;
	comp: Buffer;
	w: number;
	h: number;
	intensity: number;
}) {
	const tracks = ["horizontalIntensity_13", "verticalIntensity_13"];
	const [dx, dy] = readCurveSet({
		text: animation.toString("utf8"),
		name: "AE",
		tracks,
	});
	const positions = readPositions({ comp });
	return ({ time }: FrameTime) => {
		const seconds = time + 0.0001;
		const sample = Math.min(positions.length - 1, seconds * 30);
		const idx = Math.min(positions.length - 2, Math.floor(sample));
		const r = sample - idx;
		const a = positions[idx],
			b = positions[idx + 1];
		const x = a.x + (b.x - a.x) * r,
			y = a.y + (b.y - a.y) * r;
		return [
			motionOffset({ span: w, offset: (602.5 - x) / 720 }),
			motionOffset({ span: h, offset: 1 - (941 - y) / 1280 }),
			(dx({ seconds })[0] * intensity) / 70,
			(dy({ seconds })[0] * intensity) / 70,
		];
	};
}

function monitorVignette({
	width,
	height,
	size,
	range,
}: {
	width: number;
	height: number;
	size: number;
	range: number;
}) {
	const center = 1 - 0.75 * size,
		ratio = Math.min(width, height) / Math.max(width, height);
	const [midpoint, , , strength] = vignetteClock({
		values: [1, range, center],
	});
	const feather = 0.15 * (1 - 0.46508 * center ** 5.21286 - 0.33492 * center);
	return {
		u_highlight: 0.04,
		u_ScreenParams: screenParams({ width, height }),
		u_geometricMeanSize: Math.sqrt(width * height) / ratio ** 0.25,
		u_center: [0.5, 0.5],
		u_roundness: 1,
		u_halfDiagonalLength: Math.SQRT1_2,
		u_midpoint: midpoint * (1.49 - 1.87 * ratio + 1.39 * ratio * ratio),
		u_featherPower: 1 / (0.38 * feather + 0.01),
		u_featherPivot: 0.5 - 0.17 * feather * feather,
		u_opacity: Math.min(1, strength),
		u_transparent: 1,
		u_color: [0.988334119, 0.01214474, 0.01214474],
	};
}

export function monitorGraph(settings: Settings) {
	const { width, height, data, values } = settings;
	const material = materialStages(settings);
	if (!data.animation || material.length !== 11 || data.textures.length !== 2)
		throw new Error("Incomplete round monitor material.");
	// The last pin is a table of positions. Read literals only, never execute it.
	const [sat, move, grain, lut, blend, edge, map, over, stamp, copy, comp] =
		material;
	const [
		intensity = 0.7,
		size = 0.7,
		noise = 1,
		range = 1,
		filter = 1,
		saturation = 1,
		hue = 0,
		opacity = 1,
	] = values;
	const graph = layerGraph({ width, height });
	const screen = screenParams(settings),
		w = (720 * width) / Math.min(width, height),
		h = (720 * height) / Math.min(width, height);
	const clock = monitorMotion({
		animation: data.animation,
		comp,
		w,
		h,
		intensity,
	});
	const scale = ({ clip, side }: { clip: number; side: number }) =>
		graph.stage({
			source: fragment({ bytes: copy }),
			inputs: { u_inputTex: clip },
			uniforms: {},
			width: side,
			height: side,
		});
	const hmap = scale({ clip: -4, side: 375 }),
		vmap = scale({ clip: -5, side: 600 });
	const source = graph.stage({
		source: fragment({ bytes: sat }),
		inputs: { u_inputTexture: 0 },
		uniforms: { u_intensity: saturation },
		vertex: topDownQuad,
	});
	const motion = graph.stage({
		source: fragment({ bytes: move })
			.replace("v_uv vUv", "v_uv (vUv+qClock.xy)")
			.replace("texture2D(_p0, _p1)", "texture2D(_p0,vec2(_p1.x,1.-_p1.y))"),
		inputs: { u_inputTex: source },
		uniforms: {},
		clock,
	});
	// The material holds a static grain seed while the displacement clips advance.
	const dust = graph.stage({
		source: fragment({ bytes: grain }),
		inputs: { u_InputTexture: motion },
		uniforms: {
			factor1: [1414 / 1000, 0.18, 0.42],
			u_ScreenParams: screen,
			u_scale: 0.22,
			u_scaleR: 0.8,
			u_scaleG: 1,
			u_scaleB: 1,
			u_seed: 67.985,
			u_monochrome: 0,
			u_Brightness: 0,
			u_Contrast: 1,
			u_combine: 4,
			u_Saturation: 0,
			u_intensity: 0.23 * noise,
			u_intensityR: 0.5,
			u_intensityG: 0.5,
			u_intensityB: 0.5,
		},
	});
	const grade = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { u_src: dust, u_lut: -1 },
		uniforms: { u_hue: hue, u_intensity: filter },
	});
	const mixed = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_base: dust, u_src0: grade },
		uniforms: {},
	});

	const vignette = graph.stage({
		source: fragment({ bytes: edge }),
		inputs: { u_inputTexture: mixed },
		uniforms: monitorVignette({ width, height, size, range }),
	});
	const warped = ({ layer, animated }: { layer: number; animated: boolean }) =>
		graph.stage({
			source: fragment({
				bytes: map,
				replace: animated
					? {
							u_horizontalIntensity: "qClock.z",
							u_verticalIntensity: "qClock.w",
						}
					: {},
			}),
			inputs: {
				u_horizontalImage: hmap,
				u_verticalImage: vmap,
				u_InputTexture: layer,
			},
			uniforms: {
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalType: 0,
				u_verticalType: 0,
				u_ScreenParams: screen,
				u_edgeType: 1,
				...(animated
					? {}
					: {
							u_horizontalIntensity: intensity / 70,
							u_verticalIntensity: intensity / 70,
						}),
			},
			clock,
		});
	const matte = warped({ layer: vignette, animated: false });
	const frame = graph.stage({
		source: fragment({ bytes: over }),
		inputs: { u_base: mixed, u_src0: matte },
		uniforms: { u_opacity0: 1 },
	});
	let layer = warped({ layer: frame, animated: true });
	const dw = w / 2.7,
		dh = dw / 3;
	for (const [texture, bw, bh, x, y] of [
		[-3, dw, dh, dw / 2 + w * 0.03, dh / 2 + h * 0.01],
		[-6, dw, (dw * 104) / 378, dw / 2 + w * 0.035, h * 0.99 - dh / 2],
		[-2, dw * 0.84, (dw * 0.84 * 51) / 149, w - dw / 2, dh / 2 + h * 0.01],
	]) {
		const start = [w / bw, h / bh, 0.5 - x / bw, 0.5 - y / bh];
		layer = graph.stage({
			source: fragment({ bytes: stamp }).replace(
				"v_dateUv vUv",
				"v_dateUv (vec2(vUv.x,1.-vUv.y)*qClock.xy+qClock.zw)"
			),
			inputs: { u_inputTex: layer, u_dateTex: texture },
			uniforms: { u_dateTexOpacity: opacity },
			clock: () => start,
		});
	}
	compositeLastLayer({ graph });
	return graph;
}

export function openRoundMonitor(settings: LayerSession) {
	const clips = settings.profile.clips;
	if (!clips || clips.length !== 4)
		throw new Error("Missing round monitor clips.");
	const speed = settings.values[8] ?? 0.5;
	const rate = layerSpeed({ speed });
	return openLayerSession({
		...settings,
		premultiply: "sticker.png",
		graph: monitorGraph(settings),
		timing: { speed, duration: 3 },
		video: ({ seconds }) =>
			clips.map(({ fps, frames }) =>
				monitorClipIndex({
					seconds,
					frameRate: settings.frameRate,
					speed: rate,
					fps,
					frames,
				})
			),
	});
}
