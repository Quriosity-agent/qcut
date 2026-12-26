import type { FacePropSample } from "./face-prop-transform.js";
import { warpAssets, type WarpProfile } from "./warp-asset.js";
import { createWarpMesh, MESH_WIDTH, warpSurface } from "./warp-grid.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { EffectSession } from "./session.js";

export async function hasWarpAssets({ profile }: { profile: WarpProfile }) {
	return Boolean(await warpAssets({ profile }));
}

// Send IEEE-754 coordinates through the worker's existing RGBA8 stream.
// Integer texel loads preserve subpixel motion, including off-screen points.
const vertex = `#version 410 core
uniform sampler2D surface;
uniform vec4 qClock;
out vec2 vUv;
float unpackCoord(ivec2 p){
 uvec4 data=uvec4(round(texelFetch(surface,p,0)*255.));
 return uintBitsToFloat(data.x|(data.y<<8u)|(data.z<<16u)|(data.w<<24u));
}
void main(){
 int n=textureSize(surface,0).y;
 ivec2 id=ivec2(gl_VertexID%n,gl_VertexID/n);
 if(qClock.x==0.){vUv=vec2(id)/float(n-1);gl_Position=vec4(vUv*2.-1.,0.,1.);return;}
 ivec2 p=ivec2(id.x*4,id.y);
 gl_Position=vec4(unpackCoord(p),unpackCoord(p+ivec2(1,0)),0.,1.);
 vUv=vec2(unpackCoord(p+ivec2(2,0)),unpackCoord(p+ivec2(3,0)));
}`;

export async function openFaceWarp({
	profile,
	width,
	height,
	values,
	signal,
	faceAbsent,
	readFace,
}: {
	profile: WarpProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const [file, template] = await Promise.all([
		lumiBinary(),
		warpAssets({ profile, signal }),
	]);
	if (!template) throw new Error("Missing or invalid face warp assets.");
	const gain = (values[0] ?? profile.defaultValue ?? 0.5) * profile.gain;
	if (!Number.isFinite(gain) || gain < 0)
		throw new RangeError("Invalid face warp gain.");
	function intensity({ seconds }: { seconds: number }) {
		const envelope = profile.compression
			? Math.max(0, Math.min(1, ((seconds % 3) - 1 / 3) / 0.3))
			: 1;
		return Math.min(1, gain * envelope);
	}
	const mesh = createWarpMesh({
		width,
		height,
		template,
		compact: profile.compression,
	});
	const graph = layerGraph({ width, height });
	let active = false;
	graph.stage({
		vertex,
		geometry: warpSurface(),
		source: layerShader({
			body: `uniform sampler2D original;
 void main(){pixel=texture(original,vUv);}`,
		}),
		uniforms: {},
		inputs: { original: 0, surface: -1 },
		clock: () => [Number(active)],
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [{ width: MESH_WIDTH * 4, height: MESH_WIDTH, stream: true }],
		},
		pixels: graph.geometry,
		bypass: ({ seconds }) => {
			return (
				intensity({ seconds }) === 0 ||
				(Boolean(faceAbsent?.()) && !mesh.fading())
			);
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const strength = intensity({ seconds });
			const packed = mesh.next({ sample, strength });
			active = Boolean(packed);
			const timing = graph.timing({ seconds, duration, time: seconds });
			return [
				timing,
				Buffer.from([1]),
				packed ?? Buffer.alloc(MESH_WIDTH * MESH_WIDTH * 16),
			];
		},
	});
}
