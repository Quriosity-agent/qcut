import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	historyStep,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export const SEEK_GLITTER_PRESETS = [
	{
		"family": "seek",
		"kind": "glitter-stars",
		"effectId": "7399494351727922484",
		"name": "闪闪发光 I",
		"resourceId": "7013264540045414926",
		"packageHash": "b62add22d9f69cd7c0a989507861de05",
		"category": "40390",
		"vip": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ee64271d110a8653f0b35e4a67253fe1/shaderGLES/97aa7f8a002cc073992087fa61ede67b.frag",
			"size": 165,
			"sha256":
				"3f82c0d3ea8ff2c353d560d6ee541e3a33077acf16331bde76d2e9d9f47d35da",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/b87b04393e237afa6c5543a1888c4d38/shaderGLES/7e792f4e3fc7d6fb8f53cf547f360422.frag",
				"size": 556,
				"sha256":
					"c058220bee5a05e9656cef4914785bcc7e3d734d336a14840e2723dae52e8cae",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/30e05952991ac63f5f982d3add532d59/shaderGLES/a2c1b1a61f4501055f76f14f095ce0d5.frag",
				"size": 3661,
				"sha256":
					"e75f150921cf065b838f978a604fdfd33e9399c630c0e2e6cfc1d9e98cd6c5af",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/58afbeb7edc168aa18ef92eff094f625/shaderGLES/9ec4fca4d34cedf8cfd5d5aee0df342f.frag",
				"size": 1622,
				"sha256":
					"a2a5a4b5edc4f9800258388d17676b330aa3d2ebceda47ae79bfdbe87a031559",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 273448,
				"sha256":
					"aad29dac6fd5313a67b985047575ce04b8343c75a5a03d6050a0d9ca3da209e5",
				"width": 512,
				"height": 512,
			},
			{
				"name": "kira.png",
				"file": "AmazingFeature/image/kira.png",
				"size": 28916,
				"sha256":
					"fe369d9a1e725866ab39b4869588cb7f4faace8cef50671b0a3b8d7ba27b825a",
				"width": 580,
				"height": 580,
			},
		],
	},
] as const;
export type GlitterKind = (typeof SEEK_GLITTER_PRESETS)[number]["kind"];
export function isGlitter(kind: string): kind is GlitterKind {
	return kind === SEEK_GLITTER_PRESETS[0].kind;
}

type Inputs = Pick<
	LayerSession,
	"width" | "height" | "values" | "frameRate"
> & { shaders: readonly Buffer[] };

export function glitterGraph({
	width,
	height,
	values,
	frameRate,
	shaders,
}: Inputs) {
	if (shaders.length !== 1 + SEEK_GLITTER_PRESETS[0].stages.length)
		throw new Error("Missing glitter stages.");
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid glitter effect settings.");
	const [capture, average, sparkle, output] = shaders;
	const [filter = 1, size = 1, rotation = 0] = values;
	const reduced = {
		width: Math.max(1, Math.trunc(width / 4)),
		height: Math.max(1, Math.trunc(height / 4)),
	};
	// Metal's fast power uses the magnitude of the signed contrast signal.
	const source = fragment({ bytes: sparkle }).replace(
		"pow(gray,",
		"pow(abs(gray),"
	);
	const uniforms = {
		kiraScale: 2 * size,
		u_RotateRadian: rotation * Math.PI,
		u_Freq: 1,
		u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
	};
	const passes: Stage[] = [
		{
			source: fragment({ bytes: capture }),
			inputs: { u_albedo: 0 },
			uniforms: {},
			...reduced,
		},
		{
			source: fragment({
				bytes: average,
				replace: { uniAlphaCurrent: "qClock.x" },
			}),
			inputs: { u_albedo: 0 },
			uniforms: { uniAlpha2: 0.5 },
			history: {
				buf1Texture: { cache: 0, age: 1 },
				buf2Texture: { cache: 0, age: 2 },
			},
			...reduced,
		},
		...[13, 29].map((kiraNum) => ({
			source,
			inputs: { avgTexture: 2, kiraTexture: -2 },
			uniforms: { ...uniforms, kiraNum },
		})),
		{
			source: fragment({ bytes: output, replace: { u_Intensity: "qClock.y" } }),
			inputs: {
				u_albedo: 0,
				kira1Texture: 3,
				kira2Texture: 4,
				filterTexture: -1,
			},
			uniforms: {},
			sourceAlpha: true,
		},
		sourceOverStage({ layer: 5 }),
	];
	const step = historyStep({ frameRate });
	const captureDepth = 2;
	const stride = 2;
	let elapsed = 0;
	return {
		passes,
		history: {
			frameRate,
			captures: [{ source: 1, depth: captureDepth, stride }],
		},
		clock: ({ seconds, duration }: { seconds: number; duration: number }) => {
			const action = step({ seconds, duration });
			if (action === 0) elapsed = 0;
			if (action === 2) elapsed++;
			// The first frame retains its material default. Both history slots must fill before blending.
			return [
				elapsed >= stride * captureDepth ? 0.5 : 1,
				elapsed === 0 ? 1 : filter,
			];
		},
	};
}

export function openGlitter(session: LayerSession & { kind: GlitterKind }) {
	const graph = glitterGraph({ ...session, shaders: materialStages(session) });
	return openGraphSession({
		...session,
		...graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
