import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { SEEK_IMAGING_PRESETS } from "./seek-imaging-presets.js";
import { sourceOverStage } from "./source-composite.js";
import {
	stages,
	animated,
	reducedSize,
	type GraphInputs,
} from "./seek-imaging-stages.js";
import { ripple, swirl } from "./seek-imaging-water.js";
export type ImagingKind = (typeof SEEK_IMAGING_PRESETS)[number]["kind"];
export function isImaging(kind: string): kind is ImagingKind {
	return SEEK_IMAGING_PRESETS.some((p) => p.kind === kind);
}
function verticalFlash({
	width,
	height,
	values,
	shaders,
	animation,
}: GraphInputs) {
	const [
		distort = Math.fround(0.7),
		light = Math.fround(0.6),
		speed = Math.fround(0.34),
	] = values;
	const channel = animated({ animation });
	const horiz = channel({ name: "ADBE_Gaussian_Blur_2_0001_0_0" });
	const exposure = channel({ name: "ADBE_Exposure2_0003_0_1" });
	const noise = channel({ name: "ADBE_Displacement_Map_0005_1_2" });
	const vert = channel({ name: "ADBE_Gaussian_Blur_2_0001_2_3" });
	const position = channel({ name: "ADBE_Position_2_4", axis: 1 });
	const scale = channel({ name: "ADBE_Scale_2_5" });
	// The package references a missing noise image, which samples as transparent black.
	const [image, blur, exp] = shaders;
	const size = [width, height, 1 / width, 1 / height];
	const passes: Stage[] = [
		{
			source: fragment({ bytes: blur, replace: { u_Strength: "qExtra.x" } }),
			inputs: { u_InputTex: 0 },
			uniforms: { u_ScreenParams: size, u_Angle: 90 },
		},
		{
			source: fragment({
				bytes: image,
				replace: { yOffset: "qClock.y", noiseIns: "qClock.z" },
			})
				.replace("texture2D(noiseTex,uv1)", "vec4(0.)")
				.replace("uniform float scaleIns;", "")
				.replace("scale(scaleIns)", "scale(qClock.x)"),
			inputs: { inputTexture: 1 },
			uniforms: { u_ScreenParams: size, xOffset: 0 },
		},
		{
			source: fragment({ bytes: blur, replace: { u_Strength: "qClock.w" } }),
			inputs: { u_InputTex: 2 },
			uniforms: { u_ScreenParams: size, u_Angle: 0 },
		},
		{
			source: fragment({ bytes: exp, replace: { u_Intensity: "qExtra.y" } }),
			inputs: { u_InputTex: 3 },
			uniforms: {
				u_Offset: 0,
				u_GrayscaleCorrect: 1,
				u_Alpha: 1,
				use_linear_light: 0,
			},
		},
	];
	return {
		passes,
		clock: ({ seconds }: { seconds: number }) => {
			const f = {
				frame: Math.min(1, (Math.round(seconds * 1e6) / 1e6) * speed) * 21,
			};
			return [
				scale(f) / 100,
				0.5 - position(f) / 1080,
				noise(f) * 1.75 * distort,
				horiz(f),
				vert(f),
				exposure(f) * light,
			];
		},
	};
}
function guidedSharpen({ width, height, values, shaders }: GraphInputs) {
	const [blur = 0, sharp = 0.3, size = 0.12, range = 1, filter = 0.7] = values;
	const sources = shaders.map((bytes) =>
		fragment({ bytes })
			.replace("#version 300 es", "")
			.replace(
				/layout\(location = 0\) out vec4 FragColor;/,
				"#define FragColor pixel"
			)
			.replace(/in\s+vec2 uv0;/, "#define uv0 vUv")
	);
	const passes: Stage[] = [];
	const half = reducedSize({ width, height });
	function add({
		stage,
		inputs,
		uniforms = {},
		low = false,
	}: {
		stage: number;
		inputs: Stage["inputs"];
		uniforms?: Stage["uniforms"];
		low?: boolean;
	}) {
		return passes.push({
			source: sources[stage],
			inputs,
			uniforms,
			...(low ? half : {}),
		});
	}
	const yuv = add({ stage: 0, inputs: { u_inputTexture: 0 } });

	const resize = ({ input, low = false }: { input: number; low?: boolean }) =>
		passes.push({
			source:
				"#version 410 core\nin vec2 vUv; out vec4 pixel; uniform sampler2D raw;void main(){pixel=texture(raw,vUv);}",
			inputs: { raw: input },
			uniforms: {},
			...(low ? half : {}),
		});
	const down = resize({ input: yuv, low: true });
	// Both upsampling targets quantize to RGBA8 before the linear reconstruction.
	const base = Math.max(Math.min(width, height), Math.max(width, height) / 2);
	const radius = 0.02 * 0.865 * base,
		samples = 19;
	const smooth = ({
		layer,
		exponent = 1,
	}: {
		layer: number;
		exponent?: number;
	}) => {
		const x = add({
			stage: 7,
			inputs: { u_albedo: layer },
			low: true,
			uniforms: {
				RadiusX: radius / width,
				Dx: (2 * radius) / width / (samples - 1),
				Exponent: exponent,
			},
		});
		return add({
			stage: 2,
			inputs: { u_albedo: x },
			low: true,
			uniforms: {
				RadiusY: radius / height,
				Dy: (2 * radius) / height / (samples - 1),
			},
		});
	};
	const mean = smooth({ layer: down }),
		corr = smooth({ layer: down, exponent: 2 });
	const variance = add({
		stage: 3,
		inputs: { u_mean: mean, u_corr: corr },
		low: true,
	});
	const a = add({
		stage: 8,
		inputs: { u_albedo: variance },
		low: true,
		uniforms: { Epsilon: ((0.8 * blur + 0.2) * 0.1) ** 2 },
	});
	const b = add({ stage: 4, inputs: { u_mean: mean, u_a: a }, low: true });
	const aa = smooth({ layer: a }),
		bb = smooth({ layer: b });
	const linear = add({
		stage: 1,
		inputs: {
			u_a: resize({ input: aa }),
			u_b: resize({ input: bb }),
			u_yuv: yuv,
			u_inputTexture: 0,
		},
		uniforms: { Alpha: blur * 5 },
	});
	const r = size * 50,
		steps = Math.min(30, Math.max(9, Math.ceil(r) * 2 + 1)) - 1;
	const x = add({
		stage: 6,
		inputs: { u_inputTexture: linear },
		uniforms: {
			RadiusX: r / width,
			Dx: (2 * r) / width / steps,
			SigmaX: r / width / 2.5,
		},
	});
	add({
		stage: 5,
		inputs: { u_inputTexture: linear, u_albedo: x, u_lut: -1 },
		uniforms: {
			RadiusY: r / height,
			Dy: (2 * r) / height / steps,
			SigmaY: r / height / 2.5,
			SharpenIntensity: 5 * sharp,
			Threshold: 0.2 * (1 - Math.min(0.999, range)),
			LutIntensity: filter,
		},
	});
	return { passes, clock: () => [] };
}
function spirit({ width, height, values, animation, shaders }: GraphInputs) {
	const [
		rate,
		strength = 0.6,
		luminance = 0.6,
		distortion = 0.7,
		opacity = 0.85,
	] = values;
	const speed =
		rate === undefined
			? 1
			: rate === 0.33
				? 1 / 3
				: rate < 0.33
					? rate * 0.5 + 0.165
					: ((rate - 0.33) * 0.33) / 0.67 + 0.33;
	const channel = animated({ animation });
	const first = channel({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0" });
	const second = channel({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_2_1" });
	const size = channel({ name: "ADBE_IE_92959d1fb849aa97f8ff858-0001_0_0" });
	const evolution = channel({
		name: "ADBE_IE_92959d1fb849aa97f8ff858-0004_0_1",
	});
	const cameraX = channel({ name: "ADBE_Position_4_2" });
	const cameraY = channel({ name: "ADBE_Position_4_2", axis: 1 });
	const layerX = channel({ name: "ADBE_Position_0_0" });
	const layerY = channel({ name: "ADBE_Position_0_0", axis: 1 });
	const scaleX = channel({ name: "ADBE_Scale_0_0" });
	const scaleY = channel({ name: "ADBE_Scale_0_0", axis: 1 });
	const blend = channel({ name: "ADBE_Opacity_0_1" });
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const fade = Math.max(0, Math.min(1, (Math.max(3, duration) - time) / 0.3));
		const period = 1 / speed;
		const progress = (time % period) / period;
		// Last exposure key, including the fractional end frame authored in this package.
		const span = 91.000093;
		const step = 1.4 / 90;
		const f = { frame: progress * span },
			prev = { frame: Math.max(0, progress - step) * span },
			curr = { frame: Math.max(step, progress) * span };
		const shift = ((strength * 5) / 3) * fade;
		// Only the horizontal displacement applies the end ramp twice.
		const offset = ({ frame }: { frame: number }) => [
			((cameraX({ frame }) - 68.1 + layerX({ frame }) - 525.5) / 1080) *
				shift *
				fade,
			((27.6 - cameraY({ frame }) + 958.8 - layerY({ frame })) / 1920) * shift,
		];
		const amount = ((distortion * 10) / 7) * fade;
		return [
			...offset(prev),
			...offset(curr),
			scaleX(prev) / 100,
			scaleY(prev) / 100,
			scaleX(curr) / 100,
			scaleY(curr) / 100,
			(blend(f) / 85) * opacity * fade,
			(((first(f) + second(f)) * luminance * 5) / 3) * fade,
			(size(f) / 100 + 1) * amount - 1,
			Math.abs(evolution(f) * amount) / 36,
		];
	};
	const { passes, stage } = stages({ width, height, shaders });
	const offset = stage({
		index: 0,
		inputs: { inputImageTexture: 0 },
		uniforms: {
			PrevScale: [1, 1],
			CurrScale: [1, 1],
			vIntensity: 0.694,
			vCenter: 0.035,
			minSamples: 36.509,
			maxSamples: 52.509,
		},
		replace: { PrevOffset: "qClock.xy", CurrOffset: "qClock.zw" },
	});
	const scaled = stage({
		index: 1,
		inputs: { inputImageTexture: offset },
		uniforms: {
			PrevOffset: [0, 0],
			CurrOffset: [0, 0],
			vIntensity: 0.558,
			vCenter: 0.035,
			minSamples: 36.162,
			maxSamples: 52.274,
		},
		replace: {
			PrevScale: "qExtra.xy",
			CurrScale: "qExtra.zw",
			mixIns: "qDetail.x",
		},
	});
	const exposed = stage({
		index: 2,
		inputs: { u_InputTex: scaled },
		uniforms: {
			u_Offset: 0,
			u_Alpha: 1,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		replace: { u_Intensity: "qDetail.y" },
	});
	stage({
		index: 3,
		inputs: { inputImageTexture: exposed },
		uniforms: {
			u_Complexity: 1,
			u_Cycle: 100,
			u_Brightness: 0,
			u_Range: 0.3,
			u_Scale: [1.66, 1.66],
			u_Offset: [0, 0],
			u_Rotate: 0,
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_type: 0,
			u_fix_type: 0,
			motion_tile_type: 3,
		},
		replace: { u_Contrast: "qDetail.z", u_Evolution: "qDetail.w" },
	});
	// A single rounding of the lattice scale matches the Metal gradient field.
	passes[3].source = passes[3].source.replaceAll(
		/34\.532\+(evol\d)\*n2/g,
		"fma($1,n2,34.532)"
	);
	return { passes, clock };
}
const imagingGraphs = {
	"spirit-echo": spirit,
	"water-swirl": swirl,
	"water-ripple": ripple,
	"guided-sharpen": guidedSharpen,
	"vertical-flash": verticalFlash,
};
export function imagingGraph({
	kind,
	...inputs
}: GraphInputs & { kind: ImagingKind }) {
	const preset = SEEK_IMAGING_PRESETS.find((p) => p.kind === kind);
	if (!preset || inputs.shaders.length !== preset.stages.length + 1)
		throw new Error("Missing imaging stages.");
	if (
		![inputs.width, inputs.height].every(
			(n) => Number.isSafeInteger(n) && n > 0
		) ||
		inputs.values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid imaging settings.");

	const graph = imagingGraphs[kind];
	const { passes, clock } = graph(inputs);
	passes.push(sourceOverStage({ layer: passes.length }));
	return { passes, clock };
}
export function openImaging({
	kind,
	...session
}: LayerSession & { kind: ImagingKind }) {
	return openGraphSession({
		...session,
		...imagingGraph({
			...session,
			kind,
			animation: session.data.animation,
			shaders: materialStages(session),
		}),
		clockVectors:
			kind === "guided-sharpen" || kind === "vertical-flash" ? 2 : 3,
	});
}
