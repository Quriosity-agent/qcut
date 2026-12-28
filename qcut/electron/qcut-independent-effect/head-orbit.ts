import { hostTimestamp } from "./effect-clock.js";
import { headSize } from "./effect-head.js";
import {
	cameraProjection,
	type FacePropSample,
} from "./face-prop-transform.js";
import { headTexture } from "./head-layer.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { cameraTransforms, localTransform, sceneRig } from "./scene-rig.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { meshFloats, meshObjects, meshVector } from "./skinned-mesh.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";

export interface OrbitProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-orbit";
	requiresMatte: false;
	assets: readonly EffectAsset[];
}

const folder = "AmazingFeature_scale_head_and_sticker";
export const ORBIT_FACE: OrbitProfile = {
	family: "face-prop",
	kind: "face-orbit",
	effectId: "7395460988239138063",
	name: "微笑摇摆头",
	resourceId: "7166825483902915109",
	packageHash: "d408cfd471d0d566f3ac41af516c415d",
	category: "31759",
	vip: false,
	defaultDurationMs: 3000,
	requiresMatte: false,
	streams: [],
	slider: "effects_adjust_size",
	defaultValue: 0.45,
	secondarySlider: "effects_adjust_speed",
	secondaryDefault: 0.75,
	extraControls: [
		{ key: "effects_adjust_range", defaultValue: 0.35 },
		{ key: "effects_adjust_vertical_shift", defaultValue: 0.5 },
	],
	assets: [
		{
			segments: [folder, "main.scene"],
			size: 3990,
			sha256:
				"001c3613fc77fc34cbf51a73ddda5eced81c8848734e1cff8680f438cf0a752c",
		},
		{
			segments: [folder, "mesh", "Face.mesh"],
			size: 1279,
			sha256:
				"cde0add2d13cf8ea4000d6245d08ced209703a6147fbb0221cf1b4d9fc666d9e",
		},
		{
			segments: [folder, "lua", "SeekModeScript.lua"],
			size: 7182,
			sha256:
				"bafdfad87c989a4aa7ec5ac79344fb17adf248310ccb8802ea0dbc532f4b3346",
		},
		{
			segments: [folder, "material", "face0.material"],
			size: 676,
			sha256:
				"cb926ae1cd343052ed88fae1fd4a29c19cf4324883ba8f7757e7b1346a854d56",
		},
	],
};

export async function orbitAssets({
	profile,
	signal,
}: {
	profile: OrbitProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		assets: profile.assets,
		signal,
	});
	if (!files) return;
	const [scene, model] = files;
	const node = sceneRig({ bytes: scene }).get(4);
	if (!node) throw new Error("Missing head orbit transform.");
	const initial = localTransform(node);
	const [mesh] = meshObjects({ bytes: model });
	const vertices = meshFloats(
		meshVector({ bytes: mesh.fields()(0xd31fda6a, 24), width: 4 })
	);
	if (mesh.type !== 0x7c890592 || vertices.length !== 36)
		throw new Error("Invalid head orbit plane.");
	return {
		initial: [
			initial[0],
			initial[4],
			initial[8],
			initial[1],
			initial[5],
			initial[9],
			initial[2],
			initial[6],
			initial[10],
			...initial.slice(12, 15),
		],
		extent: vertices[18],
	};
}

interface Motion {
	initial: readonly number[];
	values: readonly (number | undefined)[];
}

export function orbitMotion({ initial, values }: Motion) {
	const [size = 0.45, speed = 0.75, range = 0.35, shift = 0.5] = values;
	if (![size, speed, range, shift].every((v) => v >= 0 && v <= 1))
		throw new RangeError("Invalid head orbit control.");
	const scale = Math.fround(2.3 * Math.fround(0.3 + 0.7 * Math.fround(size)));
	const radius = Math.fround(10 * Math.fround(range));
	const rate = Math.fround(10 * Math.fround(speed));
	const offset = 6 * Math.fround(shift) - 3;
	let prior = initial;
	let lastTime = -1;
	return ({
		camera,
		seconds,
	}: {
		camera?: readonly number[];
		seconds: number;
	}) => {
		if (seconds < lastTime) prior = initial;
		lastTime = seconds;
		if (!camera) return new Float32Array(15);
		// The controller cancels the previous parent rotation before capture updates
		// the scene. Its input plane remains at the last visible camera origin.
		const local = new Float32Array(16);
		for (let col = 0; col < 3; col++) {
			for (let row = 0; row < 3; row++)
				local[col * 4 + row] = prior[col * 3 + row] * (col === 2 ? 1 : scale);
		}
		const angle = hostTimestamp({ seconds }) * rate;
		local.set(
			[radius * Math.cos(angle), radius * Math.sin(angle) + offset, 0, 1],
			12
		);
		const data = new Float32Array(15);
		data.set(cameraTransforms({ camera, local: [local] }));
		data.set(prior.slice(9), 12);
		prior = camera;
		return data;
	};
}

const shader = layerShader({
	body: `
uniform vec2 lens;
uniform float extent;
uniform sampler2D original,mask;
uniform vec3 warp[2],origin[1];
uniform vec4 plane[3];
void main(){
 pixel=texture(original,vUv);
 vec3 base=origin[0];
 if(base.z>=0.)return;
 vec2 ray=(vUv*2.-1.)/lens;
 vec3 x=plane[0].xyw+ray.x*plane[2].xyw;
 vec3 y=plane[1].xyw+ray.y*plane[2].xyw;
 float denom=x.x*y.y-x.y*y.x;
 if(abs(denom)<1e-7)return;
 vec2 p=vec2(x.y*y.z-x.z*y.y,x.z*y.x-x.x*y.z)/denom;
 if(any(greaterThan(abs(p),vec2(extent)))||dot(plane[2].xyw,vec3(p,1.))>=-.1)return;
 vec2 uv=.5+.5*lens*((base.xy+p)/-base.z);
 vec3 src=vec3(uv.x,1.-uv.y,1.);
 vec2 alphaUV=vec2(dot(src,warp[0]),dot(src,warp[1]));
 vec4 top=texture(original,uv)*texture(mask,alphaUV).r;
 pixel=top+(1.-top.a)*pixel;
}`,
});

export async function openHeadOrbit({
	profile,
	width,
	height,
	signal,
	values,
	readFace,
}: {
	profile: OrbitProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	values: Motion["values"];
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		orbitAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing head orbit artwork.");
	const motion = orbitMotion({ initial: assets.initial, values });
	const graph = layerGraph({ width, height });
	const lens = cameraProjection({ width, height, verticalFov: true }).slice(
		0,
		2
	);
	let pose = new Float32Array(15),
		matrix = new Array<number>(6).fill(0);
	graph.stage({
		inputs: { original: 0, mask: -1 },
		uniforms: { lens, extent: assets.extent },
		samples: [
			{ name: "plane", width: 4, count: 3, sample: () => pose.subarray(0, 12) },
			{ name: "origin", width: 3, count: 1, sample: () => pose.subarray(12) },
			{ name: "warp", width: 3, count: 2, sample: () => matrix },
		],
		source: shader,
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [{ width: headSize, height: headSize, stream: true }],
		},
		pixels: [],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const next = headTexture({ sample, width, height });
			matrix = next.matrix;
			pose = motion({ seconds, camera: sample?.camera });
			return [
				graph.timing({ seconds, duration, time: seconds }),
				Buffer.of(1),
				next.rgba,
			];
		},
	});
}
