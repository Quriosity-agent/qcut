import { mosaicZoom } from "./seek-montage-mosaic.js";
import { openRain } from "./seek-montage-rain.js";
import { rewind } from "./seek-montage-rewind.js";
import { lightTrails } from "./seek-montage-trails.js";
import { fish } from "./seek-montage-fish.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type GraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { SEEK_MONTAGE_PRESETS } from "./seek-montage-presets.js";

export type MontageKind = (typeof SEEK_MONTAGE_PRESETS)[number]["kind"];
export function isMontage(kind: string): kind is MontageKind {
	return SEEK_MONTAGE_PRESETS.some((p) => p.kind === kind);
}

interface Settings {
	kind: MontageKind;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
	frameRate: number;
}
export interface MontageMaterial extends Settings {
	animation?: Buffer | null;
	shaders: Buffer[];
}

// The filtered target uses nearest sampling. The live input and blur buffers use linear.
const nearest = `
vec4 readFiltered(sampler2D image, vec2 uv) {
 vec2 size = vec2(textureSize(image, 0));
 return texture(image, (floor(uv*size)+.5)/size);
}
`;
function freeze({ values, width, height, shaders }: MontageMaterial) {
	const [speed, filter = 0.8] = values;
	const interval =
		0.3 * (speed === undefined ? 0.088 : 0.23375 - (0.116875 / 0.8) * speed);
	const [lut, horizontal, vertical, inset, mix] = shaders;
	const target = {
		width: Math.max(1, width >> 2),
		height: Math.max(1, height >> 2),
	};
	const uniforms = {
		blurSize: 0.6,
		u_ScreenParams: [target.width, target.height],
	};
	const passes: Stage[] = [
		{
			source: fragment({ bytes: lut }),
			inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
			uniforms: { uniAlpha: filter },
		},
		{
			...target,
			source: fragment({ bytes: horizontal }).replace(
				"#define texture2D texture",
				nearest + "\n#define texture2D readFiltered"
			),
			inputs: { inputImageTexture: 1 },
			uniforms,
		},
		{
			...target,
			source: fragment({ bytes: vertical }),
			inputs: { inputImageTexture: 2 },
			uniforms,
		},
		{
			source: fragment({ bytes: inset })
				.replace(
					"void main()",
					`uniform sampler2D original;
 ${nearest}
 void main()`
				)
				.replace(
					"gl_FragColor = texture2D(u_albedo, uv);",
					`if(any(greaterThan(abs(vUv-.5),vec2(.523*.5)))){pixel=vec4(0.);return;}
 pixel=qClock.x>0.?texture(original,uv):readFiltered(u_albedo,uv);`
				),
			inputs: { u_albedo: 1, original: 0 },
			uniforms: { scale: 0.9, Use_WhiteBox: 0 },
		},
		{
			source: fragment({
				bytes: mix,
				replace: { smallQuadAlpha: "qClock.y", bigQuadAlpha: "qClock.z" },
			})
				.replace("void main", "uniform sampler2D original;\nvoid main")
				.replace(
					"texture2D(inputImageTexture, uv0)",
					"qClock.x>0.?texture(inputImageTexture,vUv):texture(original,vUv)"
				),
			inputs: { original: 0, inputImageTexture: 3, QuadInputImageTexture: 4 },
			uniforms: {},
		},
		sourceOverStage({ layer: 5 }),
	];
	return {
		passes,
		clock: ({ seconds }: { seconds: number }) => {
			const state = Math.floor(Math.round(seconds * 1e6) / 1e6 / interval);
			return state < 9
				? [0, 1 - (state % 2), state % 2, 0]
				: [1, Number(state > 10), 1, 0];
		},
	};
}
function memory({
	values,
	width,
	height,
	shaders: [radial, mask],
}: MontageMaterial) {
	const [, size = 1, x = 0.5, y = 0.5, , , , , , , sharpen = 0.5] = values;
	const scale = 0.5 + (width === height ? 1 : 1.5) * size;
	const ratio = Math.min(width, height);
	const position = [
		(x - 0.5) * (width / ratio + scale),
		(y - 0.5) * (height / ratio + scale),
	];
	const center = [
		0.5 + (position[0] * ratio) / width,
		0.5 + (position[1] * ratio) / height,
	].map((v) => Math.max(-1, Math.min(2, v)));
	const passes: Stage[] = [
		{
			source: fragment({ bytes: radial }),
			inputs: { u_inputTexture: 0 },
			uniforms: {
				u_blurType: 0,
				u_intensity: sharpen * 0.2,
				u_quality: 20,
				u_center: center,
				u_weightDecay: 1,
				u_dither: 0.48,
				u_borderType: 1,
				u_blurAlpha: 1,
				u_inverseGammaCorrection: 0,
				u_gamma: 2.2,
				u_normalizationSample: 50,
				u_sampleScale: 8,
				u_sampleBias: 5,
			},
		},
		// Video-only frames have an empty spectrum overlay.
		{
			source: fragment({
				bytes: Buffer.from(
					mask
						.toString()
						.replace("#version 300 es", "")
						.replace("in vec2 o_uv;", "varying vec2 o_uv;")
						.replace(
							"layout(location = 0) out vec4 o_fragColor;",
							"#define o_fragColor pixel"
						)
						.replace("texture(u_spectrumTex, o_uv)", "vec4(0.)")
				),
			}),
			inputs: { u_inputTex: 0, u_spectrumBlurTex: 1 },
			uniforms: {
				u_ScreenParams: [width, height, 1 / width, 1 / height],
				u_scale: [scale, scale],
				u_position: position,
				u_pivot: [0, 0],
				u_circleSpectrum_radius: 0.375,
			},
		},
		sourceOverStage({ layer: 2 }),
	];
	return { passes, clock: () => [0, 0, 0, 0] };
}
export function montageGraph(material: MontageMaterial) {
	if (material.kind === "memory-zoom") return memory(material);
	if (material.kind === "rewind-grab") return rewind(material);
	if (material.kind === "fish-eye-iv") return fish(material);
	if (material.kind === "light-trails") return lightTrails(material);
	if (material.kind === "mosaic-zoom") return mosaicZoom(material);
	if (material.kind === "rain-drop-ii")
		throw new Error("Rain requires a video session.");
	return freeze(material);
}
export function openMontage({
	kind,
	values,
	frameRate,
	...session
}: GraphSession & Settings) {
	if (kind === "rain-drop-ii")
		return openRain({ ...session, values, frameRate });
	const { width, height, data } = session;
	return openGraphSession({
		...session,
		...montageGraph({
			kind,
			values,
			width,
			height,
			frameRate,
			animation: data.animation,
			shaders: materialStages({ data }),
		}),
	});
}
