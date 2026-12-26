import { checkProfiles, type EffectSelection } from "./availability.js";
import {
	MAGNIFIER_PRESETS,
	type MagnifierPreset,
} from "./magnifier-presets.js";
import { readMaterial, decodeMaterialTextures } from "./screen-asset.js";
export async function availableMagnifiers(selection: EffectSelection = {}) {
	return checkProfiles({
		profiles: MAGNIFIER_PRESETS,
		selection,
		check: async ({ profile }) => {
			if (await readMaterial({ profile })) return profile.effectId;
		},
	});
}

export function magnifierSettings({
	profile,
	values,
	width,
	height,
}: {
	profile: MagnifierPreset;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}) {
	const keys = [
		profile.slider,
		profile.secondarySlider,
		...(profile.extraControls ?? []).map((control) => control.key),
	];
	const get = ({ name }: { name: string }) =>
		values[keys.indexOf("effects_adjust_" + name)];
	const uniforms: Record<string, number | number[]> = {
		...profile.initial,
		iResolution: [width, height],
		mouse_uv: [
			(get({ name: "horizontal_shift" }) ?? 0.5) - 0.5,
			(get({ name: "vertical_shift" }) ?? 0.5) - 0.5,
		],
	};
	const size = get({ name: "size" });
	const color = get({ name: "color" });
	const intensity = get({ name: "intensity" });
	const blur = get({ name: "blur" });
	if (size !== undefined) {
		uniforms.size = size * profile.sizeFactor;
		if (profile.kind === "circle") uniforms.line = 0.001 + 0.004 * size;
		if (["dashed", "heart", "instant"].includes(profile.kind))
			uniforms.line = 0.002 + 0.003 * size;
	}
	if (color !== undefined) uniforms.intensityout = color;
	if (intensity !== undefined) uniforms.scale = 1 + intensity;
	const referenceSize = profile.kind !== "dashed";
	// The authored blur starts with two diagonal offsets until a blur event overwrites both axes.
	const initialRadius = referenceSize ? 0.5 : 1.2;
	return {
		uniforms,
		referenceSize,
		diagonal: referenceSize && blur === undefined,
		radius: profile.kernel
			? blur === undefined
				? initialRadius
				: blur * 2
			: 0,
	};
}

function adaptShader({
	bytes,
	vertex = false,
	pointer = false,
}: {
	bytes: Buffer;
	vertex?: boolean;
	pointer?: boolean;
}) {
	const body = bytes
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "");
	if (vertex)
		return `#version 410 core
#define varying out
#define uv vec2((gl_VertexID << 1) & 2, gl_VertexID & 2)
#define position (2.0*uv-1.0)
${body.replace(/attribute\s+vec2\s+(?:position|uv)\s*;/g, "")}`;
	// The pointer blends into a transparent target with SRC_ALPHA before compositing over the input.
	const resolve = pointer
		? `
#undef main
void main(){
 drawPointer();
 vec4 layer=qcutPixel*qcutPixel.a;
 qcutPixel=layer+texture(inputImageTexture,vUv)*(1.0-layer.a);
}`
		: "";
	return `#version 410 core
#define texture2D texture
#define varying in
#define uv0 vUv
#define gl_FragColor qcutPixel
out vec4 qcutPixel;
${pointer ? "#define main drawPointer" : ""}
${body}
${resolve}`;
}

export async function loadMagnifier({
	profile,
	width,
	height,
	values,
	signal,
}: {
	profile: MagnifierPreset;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
}) {
	const data = await readMaterial({ profile, signal });
	if (!data) throw new Error("Missing or invalid local magnifier material.");
	const settings = magnifierSettings({ profile, width, height, values });
	const { textures, pixels } = await decodeMaterialTextures({
		profile,
		data,
		signal,
		premultiply: "shapeTexture",
	});
	const kernel =
		settings.radius && data.kernel && data.kernelVertex
			? {
					kernel: adaptShader({ bytes: data.kernel }),
					kernelVertex: adaptShader({ bytes: data.kernelVertex, vertex: true }),
				}
			: {};
	return {
		pixels,
		material: {
			...settings,
			...kernel,
			direct: true,
			textures,
			source: adaptShader({
				bytes: data.fragment,
				pointer: profile.kind === "pointer",
			}),
		},
	};
}
