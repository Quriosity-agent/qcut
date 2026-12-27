import {
	numbers,
	readAnimationLiteral,
	table,
	type AnimationValue,
} from "./animation-literal.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { imagePlanes } from "./plane-sampling.js";
import { portraitCutout } from "./portrait-cutout.js";
import type { PORTRAIT_HAIR } from "./portrait-hair-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Canvas {
	width: number;
	height: number;
}
interface Settings {
	script: Buffer;
	values: readonly (number | undefined)[];
}
function scalar({
	value,
	limit,
}: {
	value: AnimationValue | undefined;
	limit: number;
}) {
	if (
		typeof value !== "number" ||
		!Number.isFinite(value) ||
		value < 0 ||
		value > limit
	)
		throw new RangeError("Invalid portrait parameter.");
	return value;
}
// The material addresses its lookup table from the lower-left corner.
export function orientHairLut({
	image: { width, height },
	pixels,
}: {
	image: Canvas;
	pixels: Buffer;
}) {
	if (width !== 512 || height !== 512 || pixels.length !== width * height * 4)
		throw new RangeError("Invalid hair LUT.");
	const stride = 4 * width;
	const line = Buffer.allocUnsafe(stride);
	for (let i = 0; i < height / 2; i++) {
		const a = i * stride,
			b = (height - 1 - i) * stride;
		pixels.copy(line, 0, a, a + stride);
		pixels.copyWithin(a, b, b + stride);
		line.copy(pixels, b);
	}
}
export function hairLayout({
	script,
	values,
	strip,
}: Settings & { strip: Canvas }) {
	const settings = table(
		readAnimationLiteral({
			text: script.toString("utf8"),
			name: "ae_attribute",
		})
	);
	const layer = table(settings["LumiAnimSeqFace_31-effect0"]);
	const skin = table(settings["LumiSkinFilter_36-effect0"]);
	const blur = table(settings["LumiSurfaceBlur_36-effect2"]);
	const pivot = numbers(layer.pivot);
	const position = numbers(layer.position);
	if (
		pivot.length !== 2 ||
		position.length !== 2 ||
		![...pivot, ...position].every(Number.isFinite) ||
		layer.entityRotateType !== 1 ||
		layer.maxFaceNum !== 1 ||
		!Number.isSafeInteger(strip.width) ||
		!Number.isSafeInteger(strip.height) ||
		strip.width < 1 ||
		strip.height < 1
	)
		throw new RangeError("Invalid hair projection.");
	const [size, horizontal = 0.5, vertical = 0.5] = values;
	if (
		!values.every((value) => value === undefined || (value >= 0 && value <= 1))
	)
		throw new RangeError("Invalid hair adjustment.");
	// Two authored size bindings operate successively on the same scale.
	const factor = size === undefined ? 1 : 0.8 + 0.7 * size;
	const scale = scalar({ value: layer.scale, limit: 32 }) * factor * factor;
	if (scale <= 0) throw new RangeError("Invalid hair scale.");
	const edge = Math.max(strip.width, strip.height);
	const placement: Layout = {
		space: "roll",
		offset: [
			8 * (position[0] * 2 * horizontal - 0.5) +
				((1 - scale) * (2 * pivot[0] - 1) * strip.width) / edge,
			8 * ((position[1] - 1) * 2 * vertical + 0.5) +
				((1 - scale) * (2 * pivot[1] - 1) * strip.height) / edge,
			1,
		],
		scale: [scale, scale],
	};
	return {
		placement,
		skin: scalar({ value: skin.skinFilterIntensity, limit: 1 }),
		radius: scalar({ value: blur.radius, limit: 16 }),
		intensity: scalar({ value: blur.blurIntensity, limit: 255 }) / 255,
	};
}

export function portraitHairGraph({
	width,
	height,
	values,
	script,
	profile,
	shaders,
	readFace,
}: Canvas &
	Settings & {
		profile: (typeof PORTRAIT_HAIR)[number];
		shaders: readonly Buffer[];
		readFace?: () => FacePropSample | null;
	}) {
	if (shaders.length !== 3 || !readFace)
		throw new Error("Missing hair effect inputs.");
	const [skin, mask, blur] = shaders;
	const strip = profile.images[1];
	const layout = hairLayout({ script, values, strip });
	const graph = layerGraph({ width, height });
	const graded = graph.stage({
		source: fragment({ bytes: skin }),
		inputs: { u_inputTexture: 0, u_maskTex: -2, u_skinLut: -3, u_bgLut: -3 },
		uniforms: { u_skinIntensity: layout.skin, u_bgIntensity: 0 },
	});
	const foreground = portraitCutout({
		graph,
		width,
		height,
		bytes: mask,
		input: graded,
	});
	const smoothed = graph.stage({
		source: fragment({ bytes: blur }),
		inputs: { u_inputTexture: foreground },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_radius: layout.radius,
			u_blurStep: 1,
			u_intensity: layout.intensity,
		},
	});
	const base = graph.blend({ background: 0, foreground: smoothed });
	const absent = Array<number>(9).fill(0);
	let rows = absent;
	// Drawing the premultiplied plate into an RGBA8 layer applies source alpha again.
	graph.stage({
		source: layerShader({
			body: `
 ${imagePlanes({ count: 1 })}
 uniform sampler2D art,source;
 void main(){
  vec4 plate=projectedImage(art,0);
  vec4 top=roundEven(plate*plate.a*255.)/255.;
  pixel=top+texture(source,vUv)*(1.-top.a);
 }`,
		}),
		inputs: { source: base, art: -4 },
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 3, sample: () => rows }],
	});
	return {
		...graph,
		indices: () => [],
		update() {
			const face = readFace?.();
			rows = face?.camera
				? projectFacePlane({
						width,
						height,
						strip,
						camera: storedFaceCamera({ matrix: face.camera }),
						placement: layout.placement,
					}).rows
				: absent;
		},
	};
}
