import { materialGlsl, nearestPixel } from "./seek-graph.js";

function parameters({ material, keys }: { material: Buffer; keys: string[] }) {
	const result: Record<string, number> = {};
	for (const key of keys) {
		const name = "u_" + key;
		const at = material.indexOf(name);
		const value = at + name.length;
		if (at < 0 || material.readUInt32LE(value + 4) !== 5)
			throw new Error("Missing avatar material parameter.");
		const number = material.readDoubleLE(value + 8);
		if (!Number.isFinite(number))
			throw new Error("Invalid avatar material parameter.");
		result[name] = number;
	}
	return result;
}

export function avatarPbr({
	shader,
	material,
	standard,
}: {
	shader: Buffer;
	material: Buffer;
	standard: boolean;
}) {
	const body = materialGlsl({ bytes: shader })
		.replace(
			/\bvarying\s+vec[23]\s+(?:g_vary_(?:WorldPosition|WorldNormal|Texcoord)|var(?:WorldPosition|WorldNormal|Texcoord0))\s*;/g,
			""
		)
		.replace(/\bvarying\b/g, "in")
		.replace(/\btexture2D\s*\(\s*u_BaseColor\s*,/g, "nearestPixel(u_BaseColor,")
		.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, "void renderSurface()");
	const uniforms: Record<string, number | number[]> = standard
		? {
				...parameters({
					material,
					keys: [
						"Roughness",
						"Metallic",
						"AOIntensity",
						"IBLRotation",
						"IBLExposure",
						"Cutoff",
					],
				}),
				u_AlbedoColor: [1, 1, 1, 1],
				u_DirLightNum: 1,
				"u_DirLightsEnabled[0]": 1,
				"u_DirLightsColor[0]": [1, 0.882352889, 0.882352889],
				"u_DirLightsDirection[0]": [-0.06158527, -0.62516749, -0.7780571],
				"u_DirLightsIntensity[0]": 1,
			}
		: parameters({
				material,
				keys: [
					"Roughness",
					"Metallic",
					"Specular",
					"AmbientOcclusion",
					"IBLOffset",
					"IBLIntensity",
					"Translucency",
					"Culloff",
				],
			});
	const inputs: Record<string, number> = standard
		? { u_AlbedoTexture: -2, u_IrradianceTexture: -3, u_RadianceTexture: -4 }
		: { u_BaseColor: -2, u_IrradianceTex: -3, u_RadianceTex: -4 };
	const source = `#version 410 core
in vec3 world,N;
in vec2 uv;
out vec4 pixel;
#define gl_FragColor pixel
${nearestPixel}
#define texture2D texture
#define g_vary_WorldNormal N
#define g_vary_WorldPosition world
#define g_vary_Texcoord vec2(uv.x,1.-uv.y)
#define varWorldNormal N
#define varWorldPosition world
#define varTexcoord0 vec2(uv.x,1.-uv.y)
${body}
void main(){
 if(!gl_FrontFacing)discard;
 renderSurface();
}`;
	return { inputs, source, uniforms };
}
