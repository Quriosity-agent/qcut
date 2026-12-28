import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { contourLineStream, type StrokeOptions } from "./contour-sprites.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { lightingCascade } from "./lighting-cascade.js";
import { lightingGlow, lightingKeys } from "./lighting-glow.js";
import { createContourReader } from "./matte-contours.js";
import { softenContour, strokePairs } from "./matte-pencil.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { withFeedback } from "./portrait-feedback.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";

interface Options extends StrokeOptions {
	script: Buffer;
	readMask: () => SkinMaskFrame;
}

export function flashZoomTime({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	if (!Number.isFinite(seconds) || seconds < 0 || !(speed >= 0 && speed <= 1))
		throw new RangeError("Invalid flash zoom clock.");
	const rate =
		speed <= 0.33
			? 0.5 + (0.3 * speed) / 0.33
			: 0.8 + (0.21 * (speed - 0.33)) / 0.67;
	const phase = seconds * rate - 0.33;
	return {
		active: phase >= 0,
		time: 20 * ((Math.max(phase, 0) % (1 / 3)) + 9 / 19),
	};
}
function flashKeys({ script, values }: Pick<Options, "script" | "values">) {
	const [speed = 0.33, intensity = 0.5, luminance = 0.6, distortion = 0.7] =
		values;
	const key = lightingKeys({ script });
	const width = key({ name: "ADBE_IE_5f0fb2e90c74662fd2438aa-0004_0_0" });
	const amount = key({ name: "ADBE_IE_a5be906a74ef7c9be2a4ec6-0004_0_1" });
	const brightness = key({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_2" });
	const exposure = key({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0" });
	const turbulence = key({ name: "ADBE_IE_92959d1fb849aa97f8ff858-0001_0_0" });
	const scale = key({ name: "ADBE_Scale_1_3" });
	const opacity = key({ name: "ADBE_Opacity_1_4" });
	const zoom = key({ name: "ADBE_Scale_1_4" });
	const x = key({ name: "ADBE_Position_0_0", axis: 0 });
	const y = key({ name: "ADBE_Position_0_0", axis: 1 });
	const offset = (t: { time: number }) => [
		(x(t) / 1080 - 0.5) * 3 * intensity,
		(0.5 - y(t) / 1920) * 3 * intensity,
	];
	return ({ seconds }: { seconds: number }) => {
		const t = flashZoomTime({ seconds, speed });
		return {
			active: t.active,
			width: width(t),
			amount: amount(t),
			brightness: (brightness(t) * luminance) / 0.6,
			exposure: exposure(t),
			contrast: t.active ? (turbulence(t) * distortion) / 70 : 0,
			scale: scale(t) / 100,
			color: t.active ? opacity(t) / 100 : 0,
			previous: zoom({ time: t.time - 20 / 30 }) / 100,
			current: zoom(t) / 100,
			shake: t.active
				? [...offset({ time: t.time - 2 / 30 }), ...offset(t)]
				: [0, 0, 0, 0],
		};
	};
}
interface LightingPass extends Pick<Options, "width" | "height" | "shaders"> {
	graph: LayerGraph;
	frame: () => ReturnType<ReturnType<typeof flashKeys>>;
}
function maskGlow({ graph, width, height, shaders, frame }: LightingPass) {
	const screen = screenParams({ width, height });
	const light = graph.stage({
		// The luminance LUT receives opaque grayscale. The stream stores coverage in all four channels.
		source: fragment({ bytes: shaders[12] }).replace(
			"texture2D(uSampler, uv0)",
			"vec4(texture2D(uSampler, uv0).rgb,1.)"
		),
		inputs: {
			inputImageTexture: -1,
			inputImageTexture2: -3,
			inputImageTexture3: -4,
		},
		uniforms: { intensity: 0.3 },
	});
	let layer = graph.stage({
		source: fragment({
			bytes: shaders[13],
			replace: { u_Intensity: "qClock.x" },
		}),
		inputs: { u_InputTex: light },
		uniforms: {
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
			u_Alpha: 1,
		},
		clock: () => [frame().exposure],
	});
	const gaussian = fragment({ bytes: shaders[14] });
	for (const angle of [0, 90]) {
		layer = graph.stage({
			source: gaussian,
			inputs: { u_InputTex: layer },
			uniforms: {
				u_ScreenParams: screen,
				u_Steps: 1,
				u_Sample: 10,
				u_ExpandFlag: 0,
				u_Angle: angle,
			},
		});
	}
	const glow = lightingCascade({
		width,
		height,
		graph,
		layer,
		blur: shaders[15],
		resolve: shaders[16],
		intensity: 1,
	});
	return graph.stage({
		source: fragment({ bytes: shaders[17] }),
		inputs: { u_InputTex: glow, bgMask: -1 },
		uniforms: {
			u_Center: [1, 0.72],
			u_ScreenParams: screen,
			u_Quality: 17.259,
			u_Amount: 16.44,
		},
	});
}
function lineGlow({
	graph,
	width,
	height,
	shaders,
	frame,
	contour,
	center,
}: LightingPass & { contour: number; center: () => number[] }) {
	const screen = screenParams({ width, height });
	const radial = graph.stage({
		source: fragment({ bytes: shaders[2], replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: contour },
		uniforms: {
			u_Center: [0.5, 0.5],
			u_ScreenParams: screen,
			u_Quality: 40.232,
		},
		clock: () => [frame().amount],
	});
	const layer = lightingGlow({
		width,
		height,
		graph,
		layer: radial,
		materials: shaders.slice(3, 9),
		brightness: () => frame().brightness,
		threshold: 0.2,
	});
	const motion = graph.stage({
		source: fragment({
			bytes: shaders[9],
			replace: {
				PrevScale: "vec2(qClock.x)",
				CurrScale: "vec2(qClock.y)",
				PrevOffset: "qClock.zw",
				CurrOffset: "qClock.zw",
				PrevAnchor: "qClock.zw",
				CurrAnchor: "qClock.zw",
			},
		}),
		inputs: { inputImageTexture: layer },
		uniforms: {
			u_ScreenParams: screen,
			PrevRotate: 0,
			CurrRotate: 0,
			vIntensity: 1,
			minSamples: 15.061,
			maxSamples: 16.129,
			vCenter: 0,
			curveOffset: 0,
			uTileMaskRect: [1, 1],
		},
		clock: () => [frame().previous, frame().current, ...center()],
	});
	const merged = graph.stage({
		source: fragment({ bytes: shaders[10], replace: { ifLine: "qClock.x" } }),
		inputs: { inputTexture: 0, lineTex: motion },
		uniforms: {},
		clock: () => [Number(frame().active)],
	});
	return graph.stage({
		source: roundLattice({
			source: fragment({
				bytes: shaders[11],
				replace: { u_Contrast: "qClock.x" },
			}),
		}),
		inputs: { inputImageTexture: merged },
		uniforms: {
			...turbulenceUniforms({ scale: 1.5, tile: 2 }),
			u_ScreenParams: screen,
			u_Cycle: 300,
			u_Evolution: 1.36666667,
		},
		clock: () => [frame().contrast],
	});
}
export function portraitFlashZoom({
	width,
	height,
	maskWidth,
	maskHeight,
	script,
	shaders,
	values,
	readMask,
}: Options) {
	if (shaders.length !== 20) throw new Error("Incomplete flash zoom material.");
	const graph = layerGraph({ width, height });
	const at = flashKeys({ script, values });
	let state = at({ seconds: 0 });
	let offset = [0, 0];
	let count = 0;
	const grid = { width: maskWidth, height: maskHeight };
	const trace = createContourReader({ ...grid, portraitBorder: 0 });
	const data = contourLineStream();
	const line = graph.stage({
		geometry: data.geometry,
		depthClear: "particles",
		vertex: data.vertex,
		source: fragment({ bytes: shaders[0] })
			.replace("varying vec4 screenPos;", "#define screenPos vec4(0.)\n")
			.replace("varying float dist;", "#define dist 1.0\n"),
		inputs: { positions: -2 },
		uniforms: { lineType: 1 },
		clock: () => [count, 0],
	});
	const contour = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_albedo: 0, mask: -1, contour: line },
		uniforms: { outputType: 2, maskColor: [1, 1, 1], maskAlpha: 0 },
	});
	const pass = { width, height, shaders, graph, frame: () => state };
	const outline = lineGlow({ ...pass, contour, center: () => offset });
	const blurred = maskGlow(pass);
	const scale = graph.stage({
		source: fragment({
			bytes: shaders[18],
			replace: { scaleIns: "qClock.x", colorIns: "qClock.y" },
		}),
		inputs: {
			lineTexture: outline,
			radialBlurTex: blurred,
			inputTexture: 0,
			bgMask: -1,
		},
		uniforms: {},
		clock: () => [state.scale, state.color],
	});
	// The scene reads the scale target before its current frame has been drawn.
	const shake = graph.stage({
		source: fragment({
			bytes: shaders[9],
			replace: { PrevOffset: "qClock.xy", CurrOffset: "qClock.zw" },
		}),
		inputs: {},
		history: { inputImageTexture: { cache: 0, age: 1 } },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			PrevScale: [1, 1],
			CurrScale: [1, 1],
			PrevAnchor: [0, 0],
			CurrAnchor: [0, 0],
			PrevRotate: 0,
			CurrRotate: 0,
			vIntensity: 0.741,
			minSamples: 34.757,
			maxSamples: 45.588,
			vCenter: 0.01,
			curveOffset: 0,
			uTileMaskRect: [4, 4],
		},
		clock: () => state.shake,
	});
	graph.stage({
		source: fragment({ bytes: shaders[19], replace: { ifReset: "qClock.x" } }),
		inputs: { inputTexture: shake, resetTexture: 0 },
		uniforms: {},
		clock: () => [Number(!state.active)],
	});
	return {
		...withFeedback({
			graph,
			history: [{ source: scale, depth: 1, stride: 1 }],
		}),
		data,
		update({ bytes, seconds }: { bytes: Uint8Array; seconds: number }) {
			state = at({ seconds });
			const bounds = silhouetteBounds(readMask());
			offset = bounds
				? [
						bounds.x + bounds.width * 0.5 - 0.5,
						0.5 - bounds.y - bounds.height * 0.5,
					]
				: [0, 0];
			const raw = trace({ bytes })[0];
			count = raw
				? strokePairs({
						path: softenContour({ points: raw.points, offset: 0 }),
						strokeWidth: state.width,
						progress: 1,
						grid,
						pad: 0,
						slots: data.slots,
						offset: 0,
					})
				: 0;
		},
	};
}
