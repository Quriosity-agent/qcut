import { rigLighting, rigSurface } from "./rig-optics.js";

export interface Paint extends PaintStyle {
	bytes: Buffer;
}
export interface PaintStyle {
	indirect?: boolean;
	sequence?: boolean;
	mappedEmission?: boolean;
	rim?: boolean;
	emission?: boolean;
	map?: number;
}
export function paletteValues({ paints }: { paints: Paint[] }) {
	const result: number[] = [];
	for (const {
		bytes,
		rim,
		emission,
		map = 0,
		indirect,
		mappedEmission,
		sequence,
	} of paints) {
		if (sequence) {
			result.push(...new Float32Array(20));
			continue;
		}
		const values = rigLighting({
			material: bytes,
			keys: [
				"AlbedoColor",
				"Metallic",
				"Roughness",
				"IBLRotation",
				"IBLExposure",
				"AOIntensity",
				"Cutoff",
				...(rim ? ["RimColor", "RimFallOff"] : []),
				...(emission ? ["EmissiveColor", "EmissiveIntensity"] : []),
			],
		});
		const number = (key: string) => {
			const v = values["u_" + key];
			if (typeof v !== "number")
				throw new RangeError("Invalid accessory scalar.");
			return v;
		};
		const color = (key: string) => {
			const v = values["u_" + key];
			if (!Array.isArray(v) || v.length !== 4)
				throw new RangeError("Invalid accessory color.");
			return v;
		};
		result.push(
			...color("AlbedoColor"),
			number("Metallic"),
			number("Roughness"),
			number("IBLRotation"),
			number("IBLExposure"),
			...(rim ? color("RimColor").slice(0, 3) : [0, 0, 0]),
			rim ? number("RimFallOff") : 1,
			...(emission ? color("EmissiveColor").slice(0, 3) : [0, 0, 0]),
			emission ? number("EmissiveIntensity") : 0,
			map,
			number("AOIntensity"),
			number("Cutoff"),
			(indirect ? 1 : 0) + (mappedEmission ? 2 : 0)
		);
	}
	return result;
}

export function paintSource({
	shader,
	count,
	sequence,
}: {
	sequence?: number;
	shader: Buffer;
	count: number;
}) {
	const lookup: Record<string, string> = {
		AlbedoColor: "0]",
		Metallic: "1].x",
		Roughness: "1].y",
		IBLRotation: "1].z",
		IBLExposure: "1].w",
		RimColor: "2]",
		RimFallOff: "2].w",
		EmissiveColor: "3]",
		EmissiveIntensity: "3].w",
		AOIntensity: "4].y",
		Cutoff: "4].z",
	};
	let body = shader
		.toString("utf8")
		.replace(/^#define (Emissive|RimColor) 1\s*$/gm, "")
		.replace(
			/Texture2DScale\(u_AlbedoTexture, FB.texcoord0, 1.0\)/g,
			"sampleMap(FB.texcoord0)"
		)
		.replace(
			/Texture2DScale\(u_EmissiveTexture, FB.texcoord0, 1.0\)/g,
			"(paints[part*5+4].w>=2.?texture(paintImage,FB.texcoord0):vec4(1.))"
		)
		.replace(
			"final_color += LightShading(SB, LP);",
			"if(mod(paints[part*5+4].w,2.)<.5)final_color += LightShading(SB, LP);"
		);
	for (const [name, slot] of Object.entries(lookup)) {
		const key = "u_" + name;
		body = body.replace(
			new RegExp("uniform\\s+(?:float|vec4)\\s+" + key + "\\s*;"),
			"\n#define " + key + " (paints[part*5+" + slot + ")\n"
		);
	}
	const source = `#define Emissive 1
 #define RimColor 1
 uniform sampler2D paintImage;
 ${sequence === undefined ? "" : "uniform sampler2D sequenceMap;"}
 uniform vec4 paints[${count * 5}];
 vec4 sampleMap(vec2 uv){
 float map=paints[part*5+4].x;
 return map<.5?vec4(1.):map<1.5?texture(paintImage,uv):vec4(0.);
 }
 ${body}`;
	return rigSurface({
		bytes: Buffer.from(source),
		skinned: true,
		clip:
			"if(part<0){pixel=vec4(0.);return;}" +
			(sequence === undefined
				? ""
				: `if(part==${sequence}){pixel=texture(sequenceMap,vec2(varTexcoord0.x,1.-varTexcoord0.y));return;}`),
	});
}

export const directionalLight = {
	u_DirLightNum: 1,
	"u_DirLightsEnabled[0]": 1,
	"u_DirLightsColor[0]": [1, 1, 1],
	"u_DirLightsDirection[0]": [0.5, -0.8660254, 0],
	"u_DirLightsIntensity[0]": 1,
	u_WorldSpaceCameraPos: [0, 0, 40],
};
