import { contourLineStream, type StrokeOptions } from "./contour-sprites.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { pencilReader } from "./matte-pencil.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice } from "./seek-turbulence.js";

interface Outline extends StrokeOptions {
	script: Buffer;
}

export function electricOutlineControls({ values }: Pick<Outline, "values">) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid electric outline controls.");
	const [
		light = 1,
		distortion,
		size = 1,
		color = 0,
		range = 0,
		speed = 1,
		intensity = 0.7,
	] = values;
	return {
		light: 2 * light,
		distortion: distortion === undefined ? 2 : 0.6 + 2.4 * distortion,
		size,
		color,
		spread: 10 * range,
		duration: speed < 0.01 ? 0 : 3 - 2.5 * speed,
		intensity,
	};
}

function electricGlow({
	graph,
	width,
	height,
	shaders,
	controls,
	contourTexture,
}: Pick<Outline, "width" | "height" | "shaders"> & {
	graph: LayerGraph;
	controls: ReturnType<typeof electricOutlineControls>;
	contourTexture: number;
}) {
	const { size, intensity, light, color, distortion } = controls;
	const [, , noise, resize, blur, mix] = shaders;
	const scaled = ({ scale }: { scale: number }) => ({
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	});
	const quarter = scaled({ scale: 0.25 });
	const u_ScreenParams = screenParams(quarter);
	const source = roundLattice({
		source: fragment({ bytes: noise, replace: { u_Evolution: "qClock.x" } }),
	});
	const turbulence = ({ core }: { core: boolean }) => {
		const scale = (core ? 0.78 : 1.1) * size;
		return graph.stage({
			...quarter,
			source,
			inputs: {},
			uniforms: {
				u_ScreenParams,
				u_Complexity: core ? 3.3 : 5,
				u_Cycle: 0,
				u_Brightness: 0,
				u_Contrast: -0.6,
				u_Range: 0.1,
				u_Scale: [scale, scale],
				u_Offset: [0, core ? 0 : 0.1],
				u_Rotate: 0,
				u_SubImpact: 0.6,
				u_SubScale: 56,
				u_SubRotate: 0,
				u_SubOffset: [0, 0],
				u_type: 0,
				u_fix_type: 0,
			},
			clock: (stamp) => [
				Math.fround(seekSeconds(stamp) * intensity * (core ? -80 : 100)) / 36,
			],
		});
	};
	const noiseTexture1 = turbulence({ core: true });
	const noiseTexture2 = turbulence({ core: false });
	const scaledContour = graph.stage({
		...scaled({ scale: 0.7 }),
		source: fragment({ bytes: resize }),
		inputs: { inputImageTexture: contourTexture },
		uniforms: {},
	});
	const blurSource = fragment({ bytes: blur });
	const halo = ({ wide, narrow }: { wide: number; narrow: number }) => {
		let layer = scaledContour;
		for (const blurV of [0, 1, 0, 1]) {
			layer = graph.stage({
				...quarter,
				source: blurSource,
				inputs: { inputImageTexture: layer },
				uniforms: {
					blurV,
					u_ScreenParams,
					blur1Size: wide / 1080,
					blur2Size: narrow / 1080,
				},
			});
		}
		return layer;
	};
	graph.stage({
		// The halo textures mirror across frame boundaries. The core is mirrored by its own material.
		source: fragment({ bytes: mix }).replaceAll(
			", glowP)",
			", flip_uv(glowP))"
		),
		inputs: {
			noiseTexture1,
			noiseTexture2,
			contourTexture,
			blurTexture1: halo({ wide: 110, narrow: 26 }),
			blurTexture2: halo({ wide: 1, narrow: 0 }),
			u_albedo: contourTexture,
			oriTex: 0,
			combineLut: -3,
			colorTex: -4,
		},
		uniforms: {
			coreBrightness: 5,
			coreVisible: 0,
			coreNoiseBrightness: 0,
			glowNoiseIntensity: distortion,
			coreNoiseIntensity: distortion,
			glowIntensity: light,
			glow1Intensity: 23,
			glow2Intensity: 7,
			glow3Intensity: 4,
			glow4Intensity: 0.6,
			colorIntensity: color,
			colorContrast: 1,
			colorSaturation: 1,
			outputType: 0,
		},
	});
}

export function electricOutlineGraph(options: Outline) {
	const { width, height, maskWidth, maskHeight, shaders, script, values } =
		options;
	if (shaders.length !== 6)
		throw new Error("Incomplete electric outline material.");
	const controls = electricOutlineControls({ values });
	const { spread, duration } = controls;
	const end = layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
		subdivisions: 14,
	})({ name: "ADBE_IE_5f0fb2e90c74662fd2438aa-0006_0_0" });
	const graph = layerGraph({ width, height });
	const read = pencilReader({
		width: maskWidth,
		height: maskHeight,
		strokeWidth: 2.6,
	});
	const data = contourLineStream();
	let first = 0,
		count = 0;
	const line = graph.stage({
		geometry: data.geometry,
		depthClear: "particles",
		vertex: data.vertex,
		source: fragment({ bytes: shaders[0] })
			.replace("varying vec4 screenPos;", "#define screenPos vec4(0.)\n")
			.replace("varying float dist;", "#define dist 1.0\n"),
		inputs: { positions: -2 },
		uniforms: { lineType: 1 },
		clock: () => [first + count, first],
	});
	const contourTexture = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { contour: line, mask: -1, u_albedo: 0 },
		uniforms: { outputType: 2, maskAlpha: 0, maskColor: [1, 0.99999, 0.99999] },
	});
	electricGlow({ ...options, graph, controls, contourTexture });
	return {
		...graph,
		data,
		update({ bytes, seconds }: { bytes: Uint8Array; seconds: number }) {
			const phase =
				duration > 0 ? Math.min(1, seekSeconds({ seconds }) / duration) : 1;
			const progress = end({ time: phase * 85 }) / 100;
			const { inner, outer } = read({
				bytes,
				slots: data.slots,
				progress,
				spread,
			});
			first = inner + 1;
			count = outer;
		},
	};
}
