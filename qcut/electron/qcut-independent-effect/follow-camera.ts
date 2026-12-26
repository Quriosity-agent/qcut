import { readEffectAsset } from "./texture-asset.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { FollowProfile } from "./follow-presets.js";
import type { FollowFace } from "./follow-crop.js";
import { createFollowMotion, followTracks } from "./follow-motion.js";

async function choreography({
	profile,
	signal,
}: {
	profile: FollowProfile;
	signal?: AbortSignal;
}) {
	const bytes = await readEffectAsset({
		effectId: profile.effectId,
		packageHash: profile.packageHash,
		segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
		...profile.choreography,
		signal,
	});
	if (bytes)
		return followTracks({
			text: bytes.toString("utf8"),
			layout: profile.layout,
		});
}

export async function hasFollowCamera({
	profile,
	signal,
}: {
	profile: FollowProfile;
	signal?: AbortSignal;
}) {
	return !!(await choreography({ profile, signal }));
}

export async function openFollowCamera({
	profile,
	width,
	height,
	values,
	signal,
	readFaces,
}: {
	profile: FollowProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	readFaces: ({ input }: { input: Uint8Array }) => Promise<FollowFace[]>;
}) {
	const [file, tracks] = await Promise.all([
		lumiBinary(),
		choreography({ profile, signal }),
	]);
	if (!tracks) throw new Error("Missing follow camera animation.");
	const aspect = width / height;
	const motion = createFollowMotion({
		aspect,
		layout: profile.layout,
		values,
		tracks,
	});
	const graph = layerGraph({ width, height });
	let state: ReturnType<typeof motion>;
	const crop = graph.stage({
		source: layerShader({
			body: `
uniform sampler2D original;
void main(){
 vec2 p=vUv-.5;
 float a=qClock.w,c=cos(a),s=sin(a);
 p.x*=qExtra.x;
 p=mat2(c,-s,s,c)*p;
 p.x/=qExtra.x;
 vec2 u=qClock.xy+p*qClock.z;
 pixel=texture(original,abs(mod(u+1.,2.)-1.));
}`,
		}),
		inputs: { original: 0 },
		uniforms: {},
		clock: () => [state.x, state.y, state.zoom, state.angle, aspect],
	});
	if (tracks.push)
		graph.stage({
			source: layerShader({
				body: `
uniform sampler2D camera;
void main(){
 pixel=texture(camera,(vUv-.5)/qClock.x+.5);
}`,
			}),
			inputs: { camera: crop },
			uniforms: {},
			clock: () => [state.pulse],
		});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [],
		},
		prepare: async ({ input, seconds, duration }) => {
			const faces = await readFaces({ input });
			signal.throwIfAborted();
			state = motion({ seconds, duration, faces });
			return [graph.timing({ seconds, duration, time: seconds })];
		},
	});
}
