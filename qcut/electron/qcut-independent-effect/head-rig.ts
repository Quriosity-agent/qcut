import { visorGraph } from "./visor.js";
import { beatGlasses } from "./beat-glasses.js";
import { openTextureSequences } from "./seek-stream.js";
import type { PaintStyle } from "./rig-paint.js";
import { openEnsemble } from "./rig-ensemble.js";
import { opticalFrames } from "./rig-optics.js";
import { avatarTexture } from "./avatar-material.js";
import { avatarAttributes, avatarMesh, vertexStride } from "./avatar-mesh.js";
import { meshObjects, meshSurface } from "./skinned-mesh.js";
import { cameraTransforms, rigTransforms, sceneRig } from "./scene-rig.js";
import { layerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";
import type { SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";

export interface HeadProfile extends Omit<SeekFaceProfile, "kind" | "rig"> {
	kind: "face-rig";
	sceneCamera: "sprite" | "vertical" | "base";
	layout:
		| "visor"
		| "hip-hop"
		| "antlers"
		| "cyber"
		| "hearts"
		| "laugh"
		| "temper"
		| "thumbs";

	paint?: readonly (PaintStyle & { name: string })[];
	scaleTargets?: readonly { from: number; to: number }[];
	scene: EffectAsset;
	anchor: number;
	nodes: readonly number[];
	meshes: readonly EffectAsset[];
	images: readonly EffectAsset[];
	materials: readonly EffectAsset[];
}

export async function headAssets({
	profile,
	signal,
}: {
	profile: HeadProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.scene,
			...profile.meshes,
			...profile.images,
			...profile.materials,
		],
	});
	if (!files) return;
	const start = 1 + profile.meshes.length;
	return {
		scene: files[0],
		meshes: files.slice(1, start),
		images: files.slice(start, start + profile.images.length),
		materials: files.slice(start + profile.images.length),
	};
}

function rigidPart({ bytes }: { bytes: Buffer }) {
	const [mesh] = meshObjects({ bytes });
	if (mesh.type !== 0x7c890592) throw new Error("Invalid head accessory mesh.");
	const surface = meshSurface({ field: mesh.fields(), allowUntextured: true });
	return { surface, morphs: [] };
}

export function rigLens({
	width,
	height,
	vertical,
}: {
	width: number;
	height: number;
	vertical: boolean;
}) {
	if (!vertical) return [32 / 9, ((32 / 9) * width) / height];
	const y = Math.fround(1 / Math.fround(Math.tan(Math.PI / 6)));
	return [Math.fround(y / Math.fround(width / height)), y];
}

function rigVertex({ parts }: { parts: number }) {
	return `#version 410 core
${avatarAttributes}
uniform vec4 transforms[${3 * parts}];
uniform vec2 lens;
out vec2 uv,varTexcoord0,varScreenCoord;
out vec3 varWorldPosition,varWorldNormal,varModelPos;
flat out int part;
void main(){
 int i=gl_VertexID*${vertexStride};
 part=int(positionZPart.y);
 int row=3*part;
 vec4 p=vec4(positionXY,positionZPart.x,1.);
 vec3 world=vec3(dot(transforms[row],p),dot(transforms[row+1],p),dot(transforms[row+2],p));
 uv=vec2(attributeValue(i+7),1.-attributeValue(i+8));
 float w=-world.z;
 gl_Position=vec4(world.xy*lens,1.00020002*w-.200020002,w);
 varTexcoord0=vec2(uv.x,1.-uv.y);
 varScreenCoord=gl_Position.xy/w;
 varWorldPosition=world+vec3(0.,0.,40.);
 varModelPos=p.xyz;
 mat3 rows=mat3(transforms[row].xyz,transforms[row+1].xyz,transforms[row+2].xyz);
 varWorldNormal=normalize(inverse(rows)*triple(i));
}`;
}

const antlers = `#version 410 core
in vec2 uv;
flat in int part;
uniform sampler2D ears,horns;
out vec4 pixel;
void main(){
 if(!gl_FrontFacing)discard;
 if(part==0){pixel=vec4(0.);return;}
 pixel=part%3==0?texture(horns,uv):texture(ears,uv);
}`;

export async function openHeadRig({
	profile,
	width,
	height,
	readFace,
	values,
	frameRate,
	faceAbsent,
	signal,
}: {
	profile: HeadProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	frameRate: number;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		headAssets({ profile, signal }),
		profile.streams.length
			? openTextureSequences({ profile, width, height, signal })
			: undefined,
	]);
	if (
		!assets ||
		(!profile.paint && profile.nodes.length !== assets.meshes.length)
	)
		throw new Error("Missing head accessory assets.");
	const images = await Promise.all(
		assets.images.map((bytes, index) =>
			avatarTexture({
				bytes,
				signal,
				premultiply: profile.layout === "temper" && index === 3,
			})
		)
	);
	if (profile.paint)
		return openEnsemble({
			streams,
			profile,
			width,
			height,
			frameRate,
			values,
			assets,
			images,
			file,
			signal,
			readFace,
			faceAbsent,
		});
	const nodes = sceneRig({ bytes: assets.scene });
	const local = rigTransforms({
		nodes,
		anchor: profile.anchor,
		ids: profile.nodes,
	});
	const parts = assets.meshes.map((bytes) => rigidPart({ bytes }));
	const mesh = avatarMesh({ parts, rigid: true });
	const graph = layerGraph({ width, height });
	const empty = new Float32Array(12 * local.length);
	let transforms = empty;
	const lens = rigLens({
		width,
		height,
		vertical: profile.sceneCamera === "vertical",
	});
	const vertex = rigVertex({ parts: local.length });
	const surface = {
		graph,
		geometry: mesh.geometry,
		vertex,
		lens,
		width,
		height,
		materials: assets.materials,
		sample: () => transforms,
	};
	let update: ReturnType<typeof beatGlasses> | undefined;
	if (profile.layout === "hip-hop") {
		if (
			streams?.textures.length !== 3 ||
			images.length !== 2 ||
			local.length !== 3
		)
			throw new Error("Missing beat glasses layers.");
		update = beatGlasses({
			...surface,
			geometry: {
				...mesh.geometry,
				depthWriteIndices: parts[0].surface.indices.length,
			},
			nodes,
			values,
			frameRate,
		});
	} else if (profile.layout === "visor") {
		if (streams || images.length !== 4 || local.length !== 1)
			throw new Error("Missing visor layers.");
		visorGraph({ ...surface, values });
	} else if (profile.layout === "cyber") {
		opticalFrames(surface);
	} else {
		const foreground = graph.stage({
			geometry: mesh.geometry,
			depthClear: "transparent",
			inputs: { attributesImage: -1, ears: -2, horns: -3 },
			uniforms: {
				lens,
			},
			vertex,
			source: antlers,
			samples: [
				{
					name: "transforms",
					width: 4,
					count: local.length * 3,
					sample: () => transforms,
				},
			],
		});
		graph.blend({ foreground, background: 0 });
	}
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [
				mesh.texture,
				...images.map((image) => image.texture),
				...(update && streams ? streams.textures : []),
			],
		},
		pixels: [
			mesh.pixels,
			...images.map((image) => image.pixels),
			...graph.geometry,
		],
		bypass: update ? undefined : faceAbsent,
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			transforms = sample?.camera
				? cameraTransforms({ camera: sample.camera, local })
				: empty;
			const indices = update?.({ sample, seconds });
			const timing = graph.timing({ time: seconds, seconds, duration });
			return streams && indices
				? streams.prepare({ timing, seconds, indices })
				: [timing];
		},
	});
}
