import { layerGraph, type FrameTime } from "./layer-composition.js";
import {
	layerElapsed,
	layerSpeed,
	openLayerSession,
	pastLayerEnd,
	type LayerSession,
} from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { readCurveSet } from "./animation-curves.js";
import { apertureControls } from "./layer-flight-viewport.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { cubic } from "./seek-keyframes.js";
import type { EffectSession } from "./session.js";
import { compositeLastLayer, sourceComposite } from "./source-composite.js";

// At zero progress, the exporter's 14 midpoint iterations still leave
// half an interval between the two end handles.
const blurGain =
	1 - cubic({ a: 0, b: 0.87, c: 0.79, d: 1, t: 1 / 32768 }) * 0.5;
const initialSpeed = 1.25;
type Settings = Pick<
	LayerSession,
	"width" | "height" | "data" | "values" | "frameRate"
>;
export function zoomTrack({
	width,
	height,
	values,
	data,
	frameRate,
}: Settings) {
	const [size = 0.5, , luminance = 0.5, speed] = values;
	if (!data.animation) throw new Error("Missing starlight tracks.");
	const [exposure, sample, angleA, angleB, scaleA, scaleB] = readCurveSet({
		text: data.animation.toString("utf8"),
		name: "AE",
		iterations: 17,
		tracks: ["IE_3", "Sample_4", "Angle_2", "Angle_1", "Scale_2", "Scale_1"],
	});
	const rate = layerSpeed({ speed, initialSpeed });
	function clock({ seconds }: Pick<FrameTime, "seconds">) {
		const raw = layerElapsed({ seconds, speed: rate }),
			at = Math.min(1, raw);
		const opacity = 1 - Math.abs(1 - 2 * at) ** 3;
		const intensity = exposure({ seconds: at })[0] * 2;
		const stamp = Math.floor(at * 25);
		// The tint texture advances only on a change of the 25 Hz index.
		// Recover the first presentation time for this index when seeking.
		const startTick = Math.ceil((stamp * 40000) / rate);
		const first = Math.ceil(((startTick - 0.5) * frameRate) / 1e6);
		const lookup = Math.min(
			at,
			layerElapsed({ seconds: first / frameRate, speed: rate })
		);
		const cut =
			intensity < 0.05
				? intensity * 4
				: 0.2 + ((intensity - 0.05) / 0.95) * 0.8;
		return {
			at,
			opacity,
			cut: 1 - 0.5 * cut,
			exposure: intensity * 0.75 * luminance,
			grains: sample({ seconds: at })[0],
			size: size * 0.34 * opacity,
			tint: intensity,
			texture: Math.floor(at * 43.9999),
			raw: Math.max(0, Math.min(1, (raw - 1) * 10)),
			lookup: lookup / 6,
		};
	}
	function matrices(f: FrameTime) {
		// The center determines the track for the entire shutter interval.
		const { at } = read(f),
			angle = at <= 0.5 ? angleA : angleB,
			scale = at <= 0.5 ? scaleA : scaleB;
		const out = new Float32Array(17 * 9);
		for (let i = 0; i <= 16; i++) {
			const t = { seconds: at - 0.01 + (0.02 * i) / 16 };
			const radians = (angle(t)[0] * Math.PI) / 180,
				k = 100 / scale(t)[0],
				c = Math.cos(radians) * k,
				s = Math.sin(radians) * k;
			out.set(
				[
					c,
					s,
					0,
					-s,
					c,
					0,
					((1 - c) * width + s * height) * 0.5,
					((1 - c) * height - s * width) * 0.5,
					1,
				],
				i * 9
			);
		}
		return out;
	}
	let prior: { f: FrameTime; t: ReturnType<typeof clock> } | undefined;
	function read(f: FrameTime) {
		if (prior?.f !== f) prior = { f, t: clock(f) };
		return prior.t;
	}
	return { matrices, clock: read };
}
export function zoomGraph(settings: Settings) {
	const { width, height } = settings,
		graph = layerGraph(settings),
		{ clock, matrices } = zoomTrack(settings);
	const materials = materialStages(settings);
	if (materials.length !== 14) throw new Error("Invalid starlight material.");
	const [
		blend,
		sx,
		sy,
		iris,
		restore,
		light,
		camera,
		stars,
		fastX,
		fastY,
		softX,
		softY,
		mix,
		raw,
	] = materials;
	const count = settings.values[1] ?? 0.5;
	// Bokeh and matrix blur use fixed portrait targets even for landscape shots.
	const dim = { width: 720, height: 1280 };
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const ratio = width / height,
		flip = ratio >= 7 / 6;
	const wide = flip ? height : width,
		tall = flip ? width : height;
	let layer = graph.stage({
		source: fragment({
			bytes: blend,
			replace: { u_opacity1: "qClock.x" },
		}).replace(
			"#define v_uv1 vUv",
			`uniform vec2 uvScale;
#define v_uv1 (vec2(.5)+uvScale*(${flip ? "vUv.yx" : "vUv"}-vec2(.5)))`
		),
		inputs: { u_dst0: 0, u_dst1: 0, u_src1: -3 },
		uniforms: {
			uvScale: [
				wide / Math.max(wide, (tall * 9) / 16),
				((flip ? 1 : -1) * tall) / Math.max(tall, (wide * 16) / 9),
			],
			u_mix: 0,
		},
		clock: (f) => [clock(f).opacity],
	});
	const aperture = apertureControls({
		...dim,
		strength: (f) => clock(f).grains,
		quality: 0.7,
	});
	const viewport = { u_baseTexWidth: 720, u_baseTexHeight: 1280 };
	for (const bytes of [sy, sx])
		layer = graph.stage({
			...dim,
			source: fragment({ bytes, replace: { u_sample: "qClock.x" } }),
			inputs: { u_inputTex: layer },
			uniforms: viewport,
			clock: (f) => [aperture.prefilter(f)],
		});
	layer = graph.stage({
		...dim,
		clockSize: true,
		// This aperture always closes at vertex four. The fifth, zero-length edge contributes one.
		source: fragment({
			bytes: iris,
			replace: { u_intensity: "qClock.y", u_blurSize: "qClock.x" },
		})
			.replace(
				/uniform vec2 u_posVec\[10\];/,
				"const vec2 u_posVec[10]=vec2[10](vec2(0,11),vec2(-11,0),vec2(0,-11),vec2(11,0),vec2(0,11),vec2(0),vec2(0),vec2(0),vec2(0),vec2(0));"
			)
			.replace(/uniform (?:mediump )?int u_lineNum;/, "const int u_lineNum=4;")
			.replace(
				/float sdf\(vec2 uv\)[\s\S]*?\n}/,
				`float sdf(vec2 uv){
     return side(uv,u_posVec[0],u_posVec[1]) *
            side(uv,u_posVec[1],u_posVec[2]) *
            side(uv,u_posVec[2],u_posVec[3]) *
            side(uv,u_posVec[3],u_posVec[4]);
 }`
			),
		inputs: { u_inputTex: layer },
		uniforms: {
			...viewport,
			u_lineNum: 4,
			u_quality: 0.7,
			u_regionIns: 1,
			u_lightIns: 2,
		},
		clock: (f) => {
			const [a, b, w, h] = aperture.clock(f);
			return [a, b, 0, 0, 0, 0, w, h];
		},
	});
	layer = graph.stage({
		...dim,
		source: fragment({ bytes: restore }),
		inputs: { u_inputTex: layer },
		uniforms: {},
	});
	layer = flightExposure({
		graph,
		layer,
		bytes: light,
		exposure: (f) => clock(f).exposure,
	});
	layer = graph.stage({
		...dim,
		source: fragment({ bytes: camera }),
		inputs: { u_sprite: layer },
		uniforms: {
			u_screen_size: [width, height],
			u_sprite_size: [width, height],
		},
		samples: [{ name: "u_matrices", width: 3, count: 51, sample: matrices }],
	});
	const base = graph.stage({
		source: fragment({ bytes: restore }),
		inputs: { u_inputTex: layer },
		uniforms: {},
	});
	// Metal applies the bias after masking the noise. The GLES expression
	// scales the bias too and spawns bright, spurious glints.
	const glsl = fragment({
		bytes: stars,
		replace: {
			u_Evolution: "qClock.x",
			u_iTime: "qClock.y",
			u_treshold1: "qClock.z",
		},
	});
	const mask = "_t58 *= step(_f2(param_35), u_NumberThreshold) + u_Brightness;";
	if (!glsl.includes(mask)) throw new Error("Invalid starlight noise mask.");
	const starSource = glsl.replace(
		mask,
		"_t58=fma(_t58,step(_f2(param_35),u_NumberThreshold),u_Brightness);"
	);
	let flare = graph.stage({
		...half,
		source: starSource,
		inputs: { u_inputImageTexture: base, u_colTex: -1 },
		uniforms: {
			u_Cycle: 0,
			u_ScreenParams: screenParams(half),
			u_blurIns: 4,
			u_treshold2: 0.8,
			u_Offset: [0, 0],
			u_Scale: [0.25, 0.25],
			u_Rotate: 0,
			u_Complexity: 2,
			u_SubImpact: 0.6,
			u_SubScale: 0.56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Number: 5 + count * 25,
			u_NumberThreshold: count * 0.2,
			u_Brightness: -0.05,
			u_Contrast: 0.6,
		},
		clock: (f) => [clock(f).at * 4, clock(f).lookup, clock(f).cut],
	});
	for (const [i, bytes] of [fastX, fastY].entries()) {
		const size = i ? half : { width, height };
		flare = graph.stage({
			...size,
			source: fragment({ bytes }),
			inputs: { u_inputImageTexture: flare },
			uniforms: { u_blurIns: 0.7, u_ScreenParams: screenParams(size) },
		});
	}
	// Both directions start from the same highlight texture. Only the color
	// composite feeds the next direction. Its skin mask is transparent.
	const combine = fragment({
		bytes: mix,
		replace: { u_filterIns: "qClock.x", u_blurAdjust: "qClock.y" },
	}).replace("texture2D(u_skinMask, vec2(v_uv.x, 1.0 - v_uv.y)).w", "0.");
	let result = layer;
	for (const [i, bytes] of [softX, softY].entries()) {
		const source = fragment({ bytes, replace: { u_blurAdjust: "qClock.x" } });
		let slab = flare;
		const inputs: Record<string, number> = {
			u_oriInputTex: result,
			u_bgFilter: -2,
			u_skinFilter: -2,
		};
		for (const [k, scale] of [0.5, 0.4, 0.3, 0.25, 0.2, 0.2].entries()) {
			const size = {
				width: Math.max(1, Math.floor(width * scale)),
				height: Math.max(1, Math.floor(height * scale)),
			};
			slab = graph.stage({
				...size,
				source,
				inputs: { u_inputImageTexture: slab },
				uniforms: {
					u_blurIns: 1 + 0.5 * Math.floor(k / 2),
					u_blurRadius: 2 ** (k + 1),
					u_ScreenParams: screenParams(size),
				},
				clock: (f) => [Math.fround(clock(f).size) * blurGain],
			});
			inputs["u_inputTex" + k] = slab;
		}
		result = graph.stage({
			...(i ? dim : {}),
			source: combine,
			inputs,
			uniforms: { u_progressIns: 1 },
			clock: (f) => [i ? 0 : clock(f).tint, clock(f).size],
		});
	}
	graph.stage({
		source: fragment({ bytes: raw, replace: { u_useRaw: "qClock.x" } }),
		inputs: { u_rawInput: 0, u_resOutput: result },
		uniforms: {},
		clock: (f) => [clock(f).raw],
	});

	return { graph, images: (f: FrameTime) => [clock(f).texture] };
}
export async function openStarZoom(
	session: LayerSession
): Promise<EffectSession> {
	const speed = session.values[3];
	const timing = { activeUntil: 1.1, speed, initialSpeed };
	const plan = zoomGraph(session);
	compositeLastLayer(plan);
	const active = await openLayerSession({ ...session, ...plan, timing });
	// Only bypassed frames skip the GPU composite. They still need premultiplied source-over.
	const tail = sourceComposite({ session: active, coverage: "premultiplied" });
	const rate = layerSpeed(timing);
	return {
		draw(frame) {
			return pastLayerEnd({
				seconds: frame.seconds,
				speed: rate,
				activeUntil: timing.activeUntil,
			})
				? tail.draw(frame)
				: active.draw(frame);
		},
		close: active.close,
	};
}
