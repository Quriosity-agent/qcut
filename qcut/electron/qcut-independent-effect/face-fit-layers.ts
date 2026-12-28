import { fitGeometry } from "./face-fit.js";
import { fitSurface } from "./fitting-stream.js";
import type { SeekFaceProfile } from "./seek-face.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { localTransform, sceneRig, type RigNode } from "./scene-rig.js";
import { fragment } from "./seek-graph.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { openTextureSequences } from "./seek-stream.js";
import { decodeLayerPng } from "./rgba-texture.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

export interface FittedLayersProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-fit-layers";
	layout: "love";
	requiresMatte: false;
	script: EffectAsset;
	mesh: EffectAsset;
	scene: EffectAsset;
	filter: EffectAsset;
	images: readonly (EffectAsset & { width: number; height: number })[];
}

export async function fittedLayersAssets({
	profile,
	signal,
}: {
	profile: FittedLayersProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.mesh,
			profile.scene,
			profile.filter,
			profile.script,
			...profile.images,
		],
	});
	if (!files) return;
	return {
		geometry: fitGeometry({ bytes: files[0] }),
		scene: sceneRig({ bytes: files[1] }),
		filter: files[2],
		images: files.slice(4),
	};
}

type Layers = NonNullable<Awaited<ReturnType<typeof fittedLayersAssets>>>;
interface Scene {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

export function fittedPlacements({
	scene,
	size,
}: {
	scene: ReadonlyMap<number, RigNode>;
	size: number;
}): Layout[] {
	if (!(size >= 0 && size <= 1))
		throw new RangeError("Invalid fitted sprite scale.");
	return [
		[9, 8],
		[12, 13],
	].map(([id, parent]) => {
		const node = scene.get(id);
		if (!node || node.parent !== parent)
			throw new Error("Incomplete fitted sprite hierarchy.");
		const [x, y, z] = node.position;
		const m = localTransform({
			...node,
			position: new Float32Array(3),
			scale: Float32Array.of(1, 1, 1),
		});
		const scale = 3.5 + 1.429 * size;
		return {
			space: "roll",
			offset: [x, y, z],
			scale: id === 9 ? [scale, scale] : [node.scale[0], node.scale[1]],
			local: [
				[m[0], m[1], m[2]],
				[m[4], m[5], m[6]],
				[m[8], m[9], m[10]],
			],
		};
	});
}

export const fittedLayerVertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
out vec2 vUv,screenUV;
void main(){
 gl_Position=vec4(unpackCoord(ivec2(0,gl_VertexID)),unpackCoord(ivec2(1,gl_VertexID)),unpackCoord(ivec2(2,gl_VertexID)),unpackCoord(ivec2(3,gl_VertexID)));
 if(gl_Position.w<=0.)gl_Position=vec4(0.,0.,0.,1.);
 vUv=uv;
 screenUV=gl_Position.xy/gl_Position.w*.5+.5;
}`;

function paintedSurface({
	graph,
	geometry,
	intensity,
}: {
	graph: LayerGraph;
	geometry: Layers["geometry"];
	intensity: number;
}) {
	return graph.stage({
		vertex: fittedLayerVertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { base: 0, surface: -3, dye: -4, detail: -5 },
		uniforms: { intensity },
		source: layerShader({
			body: `
in vec2 screenUV;
uniform sampler2D base,dye,detail;
uniform float intensity;
void main(){
 vec4 image=texture(base,screenUV);
 vec4 pigment=texture(dye,vUv);
 vec3 tinted=image.rgb*(1.+intensity*(pigment.rgb-pigment.a));
 vec4 top=texture(detail,vUv);
 float opacity=top.a*intensity;
 pixel=vec4(mix(tinted,top.rgb,opacity),mix(image.a,1.,opacity));
}`,
		}),
	});
}

function spriteLayer({
	graph,
	paint,
	planes,
	color,
}: {
	graph: LayerGraph;
	paint: number;
	planes: () => readonly number[];
	color: number;
}) {
	return graph.stage({
		inputs: {
			base: 0,
			paint,
			heart: -1,
			sparkle: -2,
			palette: -6,
			printMask: -7,
		},
		uniforms: { color },
		samples: [{ name: "plane", width: 3, count: 6, sample: planes }],
		source: layerShader({
			body: `
uniform sampler2D base,paint,heart,sparkle,palette,printMask;
uniform vec3 plane[6];
uniform float color;
bool lookupUV(int index,out vec2 uv){
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=dot(plane[index+2],p);
 if(depth<=0.)return false;
 vec2 q=vec2(dot(plane[index],p),dot(plane[index+1],p))/depth;
 uv=q*vec2(.5,-.5)+.5;
 return all(lessThanEqual(abs(q),vec2(1.)));
}
void main(){
 vec4 face=texture(paint,vUv);
 pixel=face.a>0.?face:texture(base,vUv);
 vec3 tint=texture(palette,vec2(color,.5)).rgb;
 vec2 uv;
 if(lookupUV(0,uv)){
  vec3 print=tint*texture(printMask,uv).a;
  vec3 stars=texture(sparkle,uv).rgb;
  pixel.rgb=1.-(1.-pixel.rgb)*(1.-print)*(1.-stars);
 }
 if(lookupUV(3,uv)){
  vec3 delta=1.-tint*texture(heart,uv).r;
  pixel.rgb=mix(vec3(1.),min(vec3(1.),pixel.rgb/max(vec3(1.e-6),delta)),greaterThan(delta,vec3(0.)));
 }
}`,
		}),
	});
}

export function fittedLayersGraph({
	assets,
	width,
	height,
	values,
}: Scene & { assets: Layers }) {
	const [filter = 0.8, size = 0.8, color = 0.3, intensity = 0.8] = values;
	const graph = layerGraph({ width, height });
	const layouts = fittedPlacements({ scene: assets.scene, size });
	const blank = Array<number>(18).fill(0);
	let planes = blank;
	const paint = paintedSurface({ graph, geometry: assets.geometry, intensity });
	const composite = spriteLayer({ graph, paint, planes: () => planes, color });
	graph.stage({
		source: fragment({ bytes: assets.filter }),
		inputs: { inputImageTexture: composite, inputImageTexture2: -8 },
		uniforms: { intensity: filter },
	});
	function update({ sample }: { sample: FacePropSample | null }) {
		if (!sample?.camera) {
			planes = blank;
			return;
		}
		const camera = storedFaceCamera({ matrix: sample.camera });
		planes = layouts.flatMap(
			(placement) =>
				projectFacePlane({
					width,
					height,
					camera,
					placement,
					strip: { width: 512, height: 512 },
				}).rows
		);
	}
	return { graph, update };
}

export async function openFittedLayers({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
}: Scene & {
	profile: FittedLayersProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		fittedLayersAssets({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	if (!assets || !streams || streams.textures.length !== 2)
		throw new Error("Missing fitted layer assets.");
	const { graph, update } = fittedLayersGraph({
		assets,
		width,
		height,
		values,
	});
	const pixels = await Promise.all(
		profile.images.map(({ width: w, height: h }, index) => {
			const bytes = assets.images[index];
			if (bytes[25] === 6)
				return decodeLayerPng({
					png: bytes,
					width: w,
					height: h,
					signal,
					premultiply: index !== 1,
				});
			return decodeEffectImage({ bytes, pixels: w * h, signal });
		})
	);
	const empty = Buffer.alloc(fitSurface.width * fitSurface.height * 4);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [
				...streams.textures,
				fitSurface,
				...profile.images.map(({ width, height }) => ({ width, height })),
			],
		},
		pixels: [...pixels, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			update({ sample });
			const positions = sample?.fitted?.positions ?? empty;
			if (positions.length !== empty.length)
				throw new Error("Invalid fitted layer surface.");
			const timing = graph.timing({ seconds, duration, time: seconds });
			const packets = await streams.prepare({ seconds, timing });
			return [...packets, Buffer.from([1]), positions];
		},
	});
}
