import { animatedHierarchy } from "./rig-binding.js";
import { rigBatch, tangentVertex } from "./rig-batch.js";
import { paintSource, paletteValues } from "./rig-paint.js";
import {
	coatBody,
	coatShader,
	coatVertex,
	furUniforms,
} from "./face-festive-fur.js";
import { rigLens } from "./head-rig.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import type { FestiveAssets, FestiveProfile } from "./face-festive.js";

// GLSL reports only the first uniform array location. The second light is part of the scene.
const lighting = {
	Enabled: "float[3](1.,1.,0.)",
	Intensity: "float[3](4.64,2.92,0.)",
	Color:
		"vec3[3](vec3(.682353,.694118,.717647),vec3(.364706,.443137,.74902),vec3(0.))",
	Direction:
		"vec3[3](vec3(.1851617,-.9811757,.05486047),vec3(.532559,-.0702558,-.843472),vec3(0.))",
};
interface Draw {
	graph: LayerGraph;
	assets: FestiveAssets;
	profile: FestiveProfile;
	width: number;
	height: number;
	base: number;
}

function newYearArt({
	width,
	height,
	graph,
	base,
}: Pick<Draw, "width" | "height" | "graph" | "base">) {
	const blank = Array<number>(9).fill(0);
	let plane = blank;
	function update({ camera }: { camera?: readonly number[] }) {
		if (!camera) {
			plane = blank;
			return;
		}
		plane = projectFacePlane({
			camera: storedFaceCamera({ matrix: camera }),
			width,
			height,
			placement: { scale: [3.4, 3.4], offset: [0, 0, 0] },
			strip: { width: 512, height: 512 },
		}).rows;
	}
	const layer = graph.stage({
		inputs: { base, art: -8 },
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 3, sample: () => plane }],
		source: layerShader({
			body: `
uniform sampler2D base,art;
uniform vec3 planes[3];
void main(){
 pixel=texture(base,vUv);
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=dot(planes[2],p);
 if(depth<=0.)return;
 vec2 uv=vec2(dot(planes[0],p),dot(planes[1],p))/depth*vec2(.5,-.5)+.5;
 if(any(greaterThan(abs(uv-.5),vec2(.5))))return;
 vec4 c=texture(art,uv);
 pixel=pixel*(1.-c.a)+c;
}`,
		}),
	});
	return { layer, update };
}
function shading({ assets }: { assets: FestiveAssets }) {
	const paints = assets.materials
		.slice(0, 4)
		.map((bytes, index) => ({ bytes, map: index < 2 ? 0 : 1 }));
	const palette = paletteValues({ paints });
	let source = paintSource({ shader: assets.files[7], count: paints.length })
		.replace(
			"flat in int part;",
			"in vec3 varWorldTangent,varWorldBinormal;flat in int part;"
		)
		.replace("texture(paintImage,uv)", "texture(paintImage,vec2(uv.x,uv.y/6.))")
		.replace(
			"SP.normal              = FB.world_normal;",
			`
 SP.normal=FB.world_normal;
 if(part==0){
  vec3 nm=texture(paintImage,vec2(FB.texcoord0.x,(FB.texcoord0.y+4.)/6.)).rgb*2.-1.;
  vec3 normal=normalize(mat3(varWorldTangent,varWorldBinormal,FB.world_normal)*nm);
  SP.normal=mix(normal,NormalBlendLinear(normal,normal),u_NormalIntensity-1.);
 }`
		)
		.replace(
			"SP.roughness           = u_Roughness;",
			"SP.roughness = u_Roughness * (part==0?texture(paintImage,vec2(FB.texcoord0.x,(FB.texcoord0.y+3.)/6.)).g:1.);"
		)
		.replace(
			"SP.ao                 = 1.0;",
			"SP.ao = part==0 ? clamp(1.+u_AOIntensity,0.,1.):1.;"
		)
		.replace(
			"void main(){",
			`
 vec3 paintTile(vec2 p,float row){
   return texture(paintImage,vec2(p.x,(p.y+row)/6.)).rgb;
 }
 vec2 coatShift(vec2 uv,float f,float off){return vec2(off*f*.1,0.);}
 float coatNoise(vec2 uv){return paintTile(uv,5.).r;}
 vec3 coatAlbedo(vec2 uv){return paintTile(uv,1.);}
 ${coatShader.replace("coat[10]", "coat[5]")}
 void main(){`
		)
		.replace(
			"renderPart();",
			`
 if(part>=4){
  vec2 uv=vec2(varTexcoord0.x,1.-varTexcoord0.y);
  if(part==4){

  pixel=vec4(paintTile(uv,2.),1.);return;
  }
  int coatIndex=part<21?0:5;float level=.05*float((part-5)%16);vec3 ambient=SampleIrradiance(u_IrradianceTexture,normalize(varWorldNormal),coat[coatIndex+4].x);
  vec3 extra=vec3(0.);
 ${coatBody}
  return;
 }
 renderPart();`
		);
	for (const [field, expr] of Object.entries(lighting)) {
		const key = "u_DirLights" + field;
		source = source.replace(
			new RegExp("uniform\\s+(float|vec3)\\s+" + key + "\\[MAX_NUM_DIR\\];"),
			"const $1 " + key + "[3]=" + expr + ";"
		);
	}
	return { source, palette };
}

export function newYearProps({
	profile,
	assets,
	graph,
	width,
	height,
	base,
}: Draw) {
	const art = newYearArt({ width, height, graph, base });
	const hierarchy = animatedHierarchy({
		scene: assets.files[6],
		clips: new Map(),
	});
	const part = (index: number, color: number) => ({
		node: profile.nodes[index],
		bytes: assets.meshes[index],
		color,
	});
	const parts = [
		part(0, -1),
		part(1, 0),
		part(2, 0),
		part(3, 1),
		part(4, 2),
		part(5, 3),
		part(7, 4),
		...Array.from({ length: 16 }, (_, i) => part(6, i + 5)),
	];
	const batch = rigBatch({
		parts,
		hierarchy,
		anchor: profile.anchor,
		rigidTangents: true,
	});
	const { source, palette } = shading({ assets });
	const coat = furUniforms({
		styles: [{ material: assets.materials[4], force: 4, offset: 0 }],
	});
	const vertex = tangentVertex({
		vertex: coatVertex({ rows: batch.rows }),
	}).replace("coat[10]", "coat[5]");
	const foreground = graph.stage({
		vertex,
		source,
		geometry: batch.geometry,
		depthClear: "transparent-premultiplied",
		inputs: {
			u_RadianceTexture: -9,
			u_IrradianceTexture: -10,
			paintImage: -11,
			attributesImage: -12,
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
		],
		uniforms: {
			u_NormalIntensity: 1.8,
			u_DirLightNum: 2,
			u_WorldSpaceCameraPos: [0, 0, 40],
			lens: rigLens({ width, height, vertical: false }),
		},
	});
	graph.blend({ background: art.layer, foreground });
	return {
		pixels: batch.pixels,
		texture: batch.texture,
		update({ sample }: { sample: FacePropSample | null }) {
			art.update({ camera: sample?.overlayCamera });
			batch.update({ camera: sample?.camera });
		},
	};
}
