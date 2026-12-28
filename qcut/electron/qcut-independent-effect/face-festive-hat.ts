import { rigLighting } from "./rig-optics.js";
import { animatedHierarchy } from "./rig-binding.js";
import { rigBatch } from "./rig-batch.js";
import { cameraTransforms, rigTransforms } from "./scene-rig.js";
import { rigLens } from "./head-rig.js";
import {
	coatBody,
	coatShader,
	coatVertex,
	furUniforms,
} from "./face-festive-fur.js";
import { paintSource, paletteValues } from "./rig-paint.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";
import type { FestiveAssets, FestiveProfile } from "./face-festive.js";
import type { FacePropSample } from "./face-prop-transform.js";

export function hatColor({ value }: { value: number }) {
	if (!(value >= 0 && value <= 1))
		throw new RangeError("Invalid festive hat color.");
	return Math.min(4, Math.floor(5 * value));
}

function hatPaint({ assets, style }: { assets: FestiveAssets; style: number }) {
	const palette = paletteValues({
		paints: [
			{ bytes: assets.materials[style], rim: style >= 2 },
			{ bytes: assets.materials[5 + style], rim: style !== 0 },
		],
	});
	const source = paintSource({ shader: assets.files[7], count: 2 })
		.replace(
			"uniform vec3 u_PointLightsPosition[MAX_NUM_POINT];",
			"uniform vec3 bulb;"
		)
		.replaceAll("u_PointLightsPosition[0]", "bulb")
		.replace(
			"vec4 SampleRadianceTextureLod",
			`
 vec2 environmentUV(vec2 uv){
 if(part==1){
 ${style === 0 ? "return vec2(uv.x,uv.y*3./11.);" : "return vec2(uv.x,(uv.y*2.+9.)/11.);"}
 }
 return vec2(uv.x,(uv.y*3.+${style === 1 ? "3." : style === 0 ? "0." : "9."})/11.);
 }
 vec4 SampleRadianceTextureLod`
		)
		.replaceAll(
			"texture2D(u_RadianceTexture, uv,",
			"texture2D(u_RadianceTexture, environmentUV(uv),"
		)
		.replace(
			"texture2D(IrradianceTexture, uv,",
			"texture2D(IrradianceTexture, vec2(uv.x,(uv.y+(part==0?" +
				(style < 2 ? style + "." : "2.") +
				":2.))/3.),"
		)
		.replace(
			"SP.normal              = FB.world_normal;",
			`
 SP.normal=FB.world_normal;
 if(part==0 && ${style < 2 ? "true" : "false"}){
 vec2 scaled=fract(FB.texcoord0*vec2(4.36,2.38)+vec2(1.4,0.));
 vec3 m=texture(paintImage,vec2(scaled.x,scaled.y*.2)).xyz*2.-1.;
 vec3 n=normalize(FB.world_normal);
 vec3 normal=normalize(mix(n,m,.15));
 SP.normal=mix(normal,NormalBlendLinear(normal,normal),.17);
 }`
		)
		.replace(
			"void main(){",
			`
 vec4 hatTile(vec2 p,float row){return texture(paintImage,vec2(p.x,(row+p.y)*.2));}
 vec2 coatShift(vec2 uv,float f,float off){
 vec2 shift=vec2(off,0.);
 if(part>=21)shift+=(hatTile(fract(20.*uv),4.).rg*2.-1.)*2.3;
 return shift*f*.1;
 }
 float coatNoise(vec2 uv){return hatTile(uv,2.).r;}
 vec3 coatAlbedo(vec2 uv){return part<21?hatTile(uv,1.).rgb:vec3(1.);}
 ${coatShader}
 void main(){`
		)
		.replace(
			"renderPart();",
			`
 vec2 uv=vec2(varTexcoord0.x,1.-varTexcoord0.y);
 if(part==2){pixel=hatTile(uv,3.);return;}
 if(part>=5){
 vec3 n=normalize(varWorldNormal);
 int coatIndex=part<21?0:5;float level=.05*float((part-5)%16);vec3 ambient=SampleIrradiance(u_IrradianceTexture,n,coat[coatIndex+4].x);
 vec3 toward=(bulb-varWorldPosition)*.01;
 float d=length(toward);
 float nl=max(0.,dot(n,normalize(toward)));
 float atten=pow(max(0.,1.-pow(d,4.)),2.)*(d*d+1.)*.25;
 vec3 direct=vec3(3.15*atten*nl*clamp(nl+coat[coatIndex+3].w*level,0.,1.));
 vec3 extra=direct;
 { ${coatBody} }
 return;
 }
 renderPart();`
		);
	return { source, palette };
}

export function winterHat({
	assets,
	profile,
	graph,
	width,
	height,
	base,
	texture,
	filter,
	color,
}: {
	assets: FestiveAssets;
	profile: FestiveProfile;
	graph: LayerGraph;
	width: number;
	height: number;
	base: number;
	texture: number;
	filter: number;
	color: number;
}) {
	const hierarchy = animatedHierarchy({
		scene: assets.files[6],
		clips: new Map(),
	});
	const part = ({ index, slot }: { index: number; slot: number }) => ({
		node: profile.nodes[index],
		bytes: assets.meshes[index],
		color: slot,
	});
	const shells = ({ index, first }: { index: number; first: number }) =>
		Array.from({ length: 16 }, (_, i) => part({ index, slot: first + i }));
	const parts = [
		part({ index: 0, slot: -1 }),
		part({ index: 1, slot: 0 }),
		...shells({ index: 2, first: 5 }),
		...[4, 5, 6].map((index) => part({ index, slot: 1 })),
		...shells({ index: 3, first: 21 }),
		...profile.nodes.slice(7).map((_, i) => part({ index: i + 7, slot: 2 })),
	];
	const batch = rigBatch({ parts, hierarchy, anchor: profile.anchor });
	const lamp = rigTransforms({
		nodes: hierarchy.nodes,
		anchor: profile.anchor,
		ids: [48],
	});
	let point = [0, 0, 0];
	const { source, palette } = hatPaint({
		assets,
		style: hatColor({ value: color }),
	});
	const coat = furUniforms({
		styles: [
			{ material: assets.materials[10], force: 3, offset: 0.5 },
			{ material: assets.materials[11], force: 4, offset: 0.5 },
		],
	});
	const foreground = graph.stage({
		vertex: coatVertex({ rows: batch.rows, viewZ: 41.9002, trim: true }),
		source,
		geometry: batch.geometry,
		depthClear: "transparent-premultiplied",
		inputs: {
			paintImage: -12,
			u_RadianceTexture: -13,
			u_IrradianceTexture: -14,
			attributesImage: -15,
		},
		samples: [
			{ name: "coat", width: 4, count: coat.length / 4, sample: () => coat },
			{ name: "transforms", width: 4, count: batch.rows, sample: batch.sample },
			{
				name: "paints",
				width: 4,
				count: palette.length / 4,
				sample: () => palette,
			},
			{ name: "bulb", width: 3, count: 1, sample: () => point },
		],
		uniforms: {
			...rigLighting({
				material: assets.materials[10],
				keys: ["ColorDirFactor"],
			}),
			u_DirLightNum: 1,
			"u_DirLightsEnabled[0]": 1,
			"u_DirLightsDirection[0]": [-0.000909921, -0.391605, -0.920133],
			"u_DirLightsColor[0]": [1, 1, 1],
			"u_DirLightsIntensity[0]": 0.7,
			u_PointLightNum: 1,
			"u_PointLightsEnabled[0]": 1,
			"u_PointLightsColor[0]": [1, 1, 1],
			"u_PointLightsIntensity[0]": 3.15,
			"u_PointLightsAttenRangeInv[0]": 0.01,
			u_WorldSpaceCameraPos: [0, 0, 41.9002],
			lens: rigLens({ width, height, vertical: true }),
		},
	});
	const composite = graph.blend({ background: base, foreground });
	graph.stage({
		source: fragment({ bytes: assets.files[9] }),
		inputs: { u_albedo: composite, snowTex: -10, filterTex: -5 },
		uniforms: { textureIntensity: texture, filterIntensity: filter },
	});
	return {
		pixels: batch.pixels,
		texture: batch.texture,
		update({ sample }: { sample: FacePropSample | null }) {
			const camera = sample?.camera;
			batch.update({ camera });
			if (camera) {
				const matrix = cameraTransforms({ camera, local: lamp });
				point = [matrix[3], matrix[7], matrix[11] + 41.9002];
			}
		},
	};
}
