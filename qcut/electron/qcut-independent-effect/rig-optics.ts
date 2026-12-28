import { materialGlsl } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";
import type { Geometry } from "./layer-vertex.js";

export function rigLighting({
	material,
	keys,
}: {
	material: Buffer;
	keys: string[];
}) {
	const values: Record<string, number | number[]> = {};
	for (const key of keys) {
		const name = "u_" + key;
		// Match the serialized length as well. FurThickness and FurThickness_B are both prefixes of FurThickness_B2T.
		const prefix = Buffer.alloc(2);
		prefix.writeUInt16LE(Buffer.byteLength(name));
		const at = material.indexOf(Buffer.concat([prefix, Buffer.from(name)])) + 2;
		const end = at + name.length;
		if (at < 2) throw new RangeError("Missing accessory lighting property.");
		const type = material.readUInt32LE(end + 4);
		const value =
			type === 5
				? material.readDoubleLE(end + 8)
				: type === 8
					? Array.from({ length: 4 }, (_, i) =>
							material.readFloatLE(end + 8 + 4 * i)
						)
					: undefined;
		if (
			value === undefined ||
			!(Array.isArray(value)
				? value.every(Number.isFinite)
				: Number.isFinite(value))
		)
			throw new RangeError("Invalid accessory lighting property.");
		values[name] = value;
	}
	return values;
}

export function rigSurface({
	bytes,
	view = false,
	clip = "",
	skinned = false,
}: {
	bytes: Buffer;
	view?: boolean;
	clip?: string;
	skinned?: boolean;
}) {
	let body = materialGlsl({ bytes })
		.replace(/\bvarying\b/g, "in")
		.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, "void renderPart()");
	if (view)
		body = body.replace(
			/uniform\s+mat4\s+u_View\s*;/,
			"const mat4 u_View=mat4(1.,0.,0.,0.,0.,1.,0.,0.,0.,0.,1.,0.,0.,0.,-40.,1.);"
		);
	return `#version 410 core
 flat in int part;
 ${skinned ? "flat in float orientation;" : ""}
 uniform float rigDraw;
 out vec4 pixel;
 #define gl_FragColor pixel
 #define texture2D texture
 ${body}
 void main(){
 if(${skinned ? "gl_FrontFacing==(orientation<0.)" : "!gl_FrontFacing"})discard;
 ${clip}
 renderPart();
 }`;
}

export function opticalFrames({
	graph,
	geometry,
	vertex,
	lens,
	width,
	height,
	materials,
	sample,
}: {
	graph: LayerGraph;
	geometry: Geometry;
	vertex: string;
	lens: number[];
	width: number;
	height: number;
	materials: Buffer[];
	sample: () => Float32Array;
}) {
	const [rim, , glow, emission, , refraction] = materials;
	const common = [
		"AlbedoColor",
		"Roughness",
		"Metallic",
		"IBLRotation",
		"IBLExposure",
		"AOIntensity",
	];
	const light = rigLighting({
		material: glow,
		keys: [...common, "EmissiveColor", "EmissiveIntensity", "Cutoff"],
	});
	const glass = rigLighting({
		material: rim,
		keys: [
			...common,
			"RimColor",
			"RimFallOff",
			"EdgeThickness",
			"FresnelFalloff",
			"FresnelIntensity",
			"FresnelColor",
			"RefractionIndex",
			"RefractionIntensityX",
			"RefractionIntensityY",
			"RefractionOffset",
			"BlurRadius",
			"ChromaticAberration",
			"ReflectionLimit",
		],
	});
	let base = 0;
	for (let draw = 1; draw <= 4; draw++) {
		const led = draw === 1;
		const uniforms: Record<string, number | number[]> = led
			? {
					...light,
					u_DirLightNum: 1,
					"u_DirLightsEnabled[0]": 1,
					"u_DirLightsColor[0]": [0.86666667, 1, 0],
					"u_DirLightsDirection[0]": [0.02567, -0.9821527, -0.1863256],
					"u_DirLightsIntensity[0]": 2.28,
				}
			: {
					...glass,
					u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				};
		const textures: Record<string, number> = led
			? {
					u_RadianceTexture: -2,
					u_IrradianceTexture: -3,
					u_AlbedoTexture: -4,
					u_MRAOTexture: -4,
					u_EmissiveTexture: -5,
				}
			: { u_RadianceTexture: -6 };
		const foreground = graph.stage({
			geometry,
			vertex,
			inputs: { attributesImage: -1, ...textures, u_FBOTexture: base },
			uniforms: {
				lens,
				rigDraw: draw,
				u_WorldSpaceCameraPos: [0, 0, 40],
				...uniforms,
			},
			depthClear: led ? "transparent" : "transparent-replace",
			samples: [{ name: "transforms", width: 4, count: 15, sample }],
			source: rigSurface({
				bytes: led ? emission : refraction,
				view: !led,
				clip: "if(float(part)>rigDraw)discard;if(float(part)<rigDraw){pixel=vec4(0.);return;}",
			}),
		});
		base = graph.blend({ background: base, foreground });
	}
}
