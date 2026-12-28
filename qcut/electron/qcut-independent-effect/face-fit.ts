import type { SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { lipAssets, lipLayer, lipTextures, decodeLips } from "./fitted-lips.js";
import { fitVertices, fitSurface, mouthSurface } from "./fitting-stream.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { meshObjects, meshSurface } from "./skinned-mesh.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

export interface FittedProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-fit";
	layout: "blood" | "hand";
	requiresMatte: false;
	script: EffectAsset;
	mesh: EffectAsset;
	lips?: { mesh: EffectAsset; open: EffectAsset; closed: EffectAsset };
	image: EffectAsset & { width: number; height: number };
}

export function fitGeometry({
	bytes,
	sealed = false,
}: {
	bytes: Buffer;
	sealed?: boolean;
}) {
	const [object] = meshObjects({ bytes });
	if (object.type !== 0xabd93b38 && object.type !== 0x7c890592)
		throw new Error("Expected a fitted mesh.");
	const { uv, indices, attr } = meshSurface({ field: object.fields() });
	const n = uv.length / 2;
	if (
		attr.skin ||
		n !== 1427 ||
		n > fitVertices ||
		indices.length !== (sealed ? 7146 : 6912) ||
		indices.some((i) => i >= 1220)
	)
		throw new Error("Unsupported fitted surface.");
	const points = Buffer.alloc(n * 16);
	for (let i = 0; i < n; i++) {
		const u = uv[i * 2],
			v = uv[i * 2 + 1];
		if (!(Math.abs(u) <= 4 && Math.abs(v) <= 4))
			throw new RangeError("Invalid fitted texture coordinates.");
		points.writeFloatLE(u, i * 16 + 8);
		points.writeFloatLE(v, i * 16 + 12);
	}
	return {
		points,
		indices: Buffer.from(
			indices.buffer,
			indices.byteOffset,
			indices.byteLength
		),
	};
}

export async function fittedAssets({
	profile,
	signal,
}: {
	profile: FittedProfile;
	signal?: AbortSignal;
}) {
	const extra = profile.lips;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.mesh,
			profile.image,
			profile.script,
			...(extra ? [extra.mesh, extra.open, extra.closed] : []),
		],
	});
	if (!files) return;
	const [mesh, image, , mouth, open, closed] = files;
	return {
		geometry: fitGeometry({ bytes: mesh }),
		image,
		lips: extra ? lipAssets({ mesh: mouth, open, closed }) : undefined,
	};
}

const vertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
out vec2 vUv;
void main(){
 gl_Position=vec4(unpackCoord(ivec2(0,gl_VertexID)),unpackCoord(ivec2(1,gl_VertexID)),unpackCoord(ivec2(2,gl_VertexID)),unpackCoord(ivec2(3,gl_VertexID)));
 if(gl_Position.w<=0.)gl_Position=vec4(0.,0.,0.,1.);
 vUv=vec2(uv.x,1.-uv.y);
}`;

interface Scene {
	profile: FittedProfile;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}

export function fittedGraph({
	profile,
	values,
	width,
	height,
	geometry,
	lips,
}: Scene & {
	geometry: ReturnType<typeof fitGeometry>;
	lips?: ReturnType<typeof lipAssets>;
}) {
	const opacity = values[0] ?? 1;
	if (!(opacity >= 0 && opacity <= 1))
		throw new RangeError("Invalid fitted surface opacity.");
	const graph = layerGraph({ width, height });
	if (!!lips !== !!profile.lips) throw new Error("Missing lip artwork.");
	const graded = lips
		? lipLayer({
				graph,
				geometry: lips.geometry,
				width,
				height,
				intensity: 0.8 * (values[0] ?? 0),
			})
		: 0;
	const base = sceneFxaa({ graph, source: graded, width, height });
	const sticker = graph.stage({
		vertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { surface: -1, art: -2 },
		uniforms: {},
		source: layerShader({
			body: `
uniform sampler2D art;
void main(){pixel=texture(art,vUv);}`,
		}),
	});
	const scene = graph.stage({
		inputs: { base, sticker },
		uniforms: { opacity },
		source: layerShader({
			body: `
uniform sampler2D base,sticker;
uniform float opacity;
void main(){
 vec4 background=texture(base,vUv),plate=texture(sticker,vUv);
 float strength=plate.a*opacity;
 pixel=mix(background,vec4(background.rgb*plate.rgb,strength),strength);
}`,
		}),
	});
	sceneFxaa({ graph, source: scene, width, height, underlay: 0 });
	return graph;
}

export async function openFittedFace({
	profile,
	values,
	width,
	height,
	signal,
	readFace,
}: Scene & {
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		fittedAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing fitted surface assets.");
	const graph = fittedGraph({
		profile,
		values,
		width,
		height,
		geometry: assets.geometry,
		lips: assets.lips,
	});
	const { width: w, height: h } = profile.image;
	const [image, dyes] = await Promise.all([
		decodeEffectImage({ bytes: assets.image, pixels: w * h, signal }),
		assets.lips ? decodeLips({ images: assets.lips.images, signal }) : [],
	]);
	const empty = Buffer.alloc(fitSurface.width * fitSurface.height * 4);
	const blank = Buffer.alloc(mouthSurface.width * 4);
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
				fitSurface,
				{ width: w, height: h },
				...(assets.lips ? [mouthSurface, ...lipTextures] : []),
			],
		},
		pixels: [image, ...dyes, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const data = sample?.fitted;
			if (
				sample &&
				(data?.positions.length !== empty.length ||
					data.mouth.length !== blank.length)
			)
				throw new Error("Missing fitted surface.");
			const packets = [
				graph.timing({ seconds, duration, time: seconds }),
				Buffer.from([1]),
				data?.positions ?? empty,
			];
			if (assets.lips) packets.push(Buffer.from([1]), data?.mouth ?? blank);
			return packets;
		},
	});
}
