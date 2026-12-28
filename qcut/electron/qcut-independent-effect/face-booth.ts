import { makeupSubjects } from "./face-capture.js";
import { panelSlotCount } from "./effect-landmarks.js";
import { pupilGeometry } from "./face-pupil.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import type { TextureSequence } from "./seek-stream.js";
import type { EffectAsset } from "./texture-asset.js";
import { sceneRig } from "./scene-rig.js";
import { guidedSharpen } from "./seek-imaging.js";

export interface BoothSpec {
	layout: "hearts" | "kitten";
	scene: EffectAsset;
	controller: EffectAsset;
	shaders: readonly EffectAsset[];
	pupilMeshes: readonly EffectAsset[];
}
export function boothStreams({
	streams,
	width,
	height,
}: {
	streams: readonly TextureSequence[];
	width: number;
	height: number;
}) {
	if (streams.length !== 6) throw new Error("Incomplete photo booth streams.");
	return [
		...streams.slice(0, 2),
		...(width <= height ? streams.slice(2, 4) : streams.slice(4)),
	];
}
export function boothAssets({
	spec,
	files,
}: {
	spec: BoothSpec;
	files: Buffer[];
}) {
	const { layout } = spec;
	if (files.length !== 13 || spec.shaders.length !== 9)
		throw new Error("Incomplete booth materials.");
	const placements: Layout[] = [];
	if (layout === "kitten") {
		const rig = sceneRig({ bytes: files[0] });
		for (const id of [11, 12]) {
			const node = rig.get(id);
			if (!node || node.parent !== 8)
				throw new Error("Invalid photo booth attachment.");
			const [x, y, z] = node.position;
			placements.push({
				space: "face",
				scale: [node.scale[0], node.scale[1]],
				offset: [x, y, z],
			});
		}
	}
	return {
		placements,
		layout,
		shaders: files.slice(2, 11),
		pupil: pupilGeometry({ pupil: files[11], cutoff: files[12] }),
	};
}
const sticker = layerShader({
	body: `
uniform sampler2D base,bottomArt,topArt;
uniform float intensity;
uniform vec2 bottomScale,topScale;
vec4 decal(sampler2D image,vec2 p){
 if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec4(0.);
 return texture(image,vec2(p.x,1.-p.y))*intensity;
}
void main(){
 vec4 low=decal(bottomArt,vUv*bottomScale);
 vec4 high=decal(topArt,1.-(1.-vUv)*topScale);
 pixel=low+(1.-low.a)*texture(base,vUv);
 pixel=high+(1.-high.a)*pixel;
}
`,
});
const hearts = layerShader({
	body: `
uniform sampler2D base,glare,lower,upper;
uniform vec2 tileScale;
uniform float intensity;
void screen(vec4 art){
 pixel.rgb+=(pixel.a-pixel.rgb)*intensity*art.rgb;
}
void main(){
 pixel=texture(base,vUv);
 screen(texture(glare,vec2(vUv.x,1.-vUv.y)));
 float y=vUv.y*tileScale.y;
 if(y<=1.)screen(texture(lower,vec2(vUv.x,1.-y)));
 y=(1.-vUv.y)*tileScale.y;
 if(y<=1.)screen(texture(upper,vec2(vUv.x,y)));
}
`,
});
const decalRows = panelSlotCount * 6;
const kitten = layerShader({
	body: `
uniform sampler2D base,whiskers,bow;
uniform vec3 rows[${decalRows}];
uniform float intensity;
void decal(sampler2D image,int i){
 vec3 p=vec3(vUv*2.-1.,1.);
 float z=dot(rows[i+2],p);
 if(z<=0.)return;
 vec2 local=vec2(dot(rows[i],p),dot(rows[i+1],p))/z;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 vec4 art=texture(image,vec2(.5,-.5)*local+.5)*intensity;
 pixel=art+(1.-art.a)*pixel;
}
void main(){
 pixel=texture(base,vUv);
 for(int i=0;i<${decalRows};i+=6){
  decal(whiskers,i);
  decal(bow,i+3);
 }
}
`,
});
interface BoothStage {
	graph: LayerGraph;
	width: number;
	height: number;
	assets: ReturnType<typeof boothAssets>;
	values: readonly (number | undefined)[];
}

// The booth grades the incoming frame before either face mesh samples it.
export function boothGrade({
	graph,
	width,
	height,
	assets,
	values,
}: BoothStage) {
	const [, , blur = 0.1, filter = 0.8] = values;
	const { passes } = guidedSharpen({
		width,
		height,
		values: [blur, blur, 0.08, 1, filter],
		shaders: assets.shaders,
	});
	const base = graph.passes.length;
	let output = 0;
	for (const pass of passes) {
		const inputs: Record<string, number> = {};
		for (const [name, ref] of Object.entries(pass.inputs)) {
			inputs[name] = ref === -1 ? -10 : ref === 0 ? 0 : base + ref;
		}
		output = graph.stage({ ...pass, inputs });
	}
	return output;
}

export function boothFinish({
	graph,
	source,
	width,
	height,
	assets,
	values,
}: BoothStage & { source: number }) {
	const [strength = 1, , , , , enabled = 1] = values;
	const intensity = enabled > 0.5 ? strength : 0;
	let output = source;
	const bottom = width <= height;
	const trim = assets.layout === "hearts";
	const rows = new Float32Array(decalRows * 3);
	if (trim) {
		output = graph.stage({
			source: hearts,
			inputs: { base: output, lower: -5, upper: -6, glare: -14 },
			uniforms: { intensity, tileScale: [1, ((height / width) * 500) / 445] },
		});
	} else {
		output = graph.stage({
			source: kitten,
			inputs: { base: output, whiskers: -5, bow: -6 },
			uniforms: { intensity },
			samples: [
				{ name: "rows", width: 3, count: decalRows, sample: () => rows },
			],
		});
	}
	const scale = ({ top }: { top: boolean }) => {
		if (bottom)
			return [
				1,
				(height / width) * (trim ? 500 / 445 : 1024 / (top ? 787 : 815)),
			];
		return [
			((width / height) * 500) / (trim ? (top ? 118 : 401) : top ? 139 : 342),
			1,
		];
	};
	graph.stage({
		source: sticker,
		inputs: { base: output, bottomArt: -7, topArt: -8 },
		uniforms: {
			intensity,
			bottomScale: scale({ top: false }),
			topScale: scale({ top: true }),
		},
	});
	return ({ sample }: { sample: FacePropSample | null }) => {
		if (trim) return;
		rows.fill(0);
		for (const [slot, subject] of makeupSubjects({ sample }).entries()) {
			if (!subject.camera) continue;
			const camera = storedFaceCamera({ matrix: subject.camera });
			for (const [i, placement] of assets.placements.entries()) {
				const plane = projectFacePlane({
					camera,
					width,
					height,
					placement,
					strip: { width: 500, height: i ? 290 : 146 },
				});
				rows.set(plane.rows, slot * 18 + i * 9);
			}
		}
	};
}
