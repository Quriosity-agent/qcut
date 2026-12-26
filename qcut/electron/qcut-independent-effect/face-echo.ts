import { FACE_TRACKS } from "./face-echo-presets.js";
import {
	createEchoMotion,
	missingEchoRegion,
	orbitEchoes,
	echoRegion,
	parseEchoTrack,
} from "./face-echo-motion.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { openTextureSequences } from "./seek-stream.js";
import type { EffectSession } from "./session.js";
import { readEffectAsset } from "./texture-asset.js";

export interface FaceEchoProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-echo";
	motion: "drift" | "orbit";
	requiresMatte: false;
}

async function trackFiles({
	profile,
	signal,
}: {
	profile: FaceEchoProfile;
	signal?: AbortSignal;
}) {
	if (profile.motion === "orbit") return [];
	return Promise.all(
		FACE_TRACKS.map(({ size, sha256 }, i) =>
			readEffectAsset({
				effectId: profile.effectId,
				packageHash: profile.packageHash,
				segments: ["AmazIngFeature", "lua", "heart_0" + (i + 1) + ".lua"],
				size,
				sha256,
				signal,
			})
		)
	);
}

export async function hasEchoTracks({ profile }: { profile: FaceEchoProfile }) {
	return (await trackFiles({ profile })).every(Boolean);
}

function echoShader({ drift, count }: { drift: boolean; count: number }) {
	return layerShader({
		body: `
uniform sampler2D original, frameArt, cutout;
uniform vec3 layers[${count}];
${
	drift
		? `uniform sampler2D backdrop,grade;
vec3 blueSlice(vec2 rg,float slice){
 vec2 cell=vec2(mod(slice,8.),floor(slice/8.));
 return texture(grade,(64.*cell+63.*rg+.5)/512.).rgb;
}
`
		: ""
}
vec4 blend(vec4 top,vec4 below){
 return roundEven(clamp(top+below*(1.-top.a),0.,1.)*255.)/255.;
}
void main(){
 vec4 base=texture(original,vUv);
 vec2 point=vUv*2.-1.;
 vec2 axis=vec2(qClock.w,1.);
 vec4 color=base;
 ${
		drift
			? `vec2 uv=.5+vec2(.5,-.5)*point/(axis*max(1.,1./qClock.w));
 color.rgb=roundEven(255.*(1.-(1.-base.rgb)*(1.-texture(backdrop,uv).rgb*qExtra.x)))/255.;`
			: ""
 }
 for(int i=0;i<${count};++i){
  vec3 placement=layers[i];
  if(placement.z<=0.)continue;
  vec2 local=(point/axis-placement.xy)/placement.z;
  if(any(greaterThan(abs(local),vec2(1.))))continue;
  vec2 coord=.5+vec2(.5,-.5)*local;
  vec2 src=qClock.xy+.5*axis*local*qClock.z;
  vec4 face=vec4(0.);
  if(all(greaterThanEqual(src,vec2(0.)))&&all(lessThanEqual(src,vec2(1.))))
    face=texture(original,src)*texture(cutout,coord).a;
  vec4 top=1.-(1.-face)*(1.-texture(frameArt,coord));
  color=blend(top,color);
 }
 ${
		drift
			? `float blue=color.b*63.;
 vec3 mapped=mix(blueSlice(color.rg,floor(blue)),blueSlice(color.rg,ceil(blue)),fract(blue));
 color.rgb=mix(color.rgb,mapped,qExtra.y);`
			: ""
 }
 pixel=vec4(color.rgb,base.a);
}`,
	});
}

export async function openFaceEcho({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
}: {
	profile: FaceEchoProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const drift = profile.motion === "drift";
	const [file, bytes, streams] = await Promise.all([
		lumiBinary(),
		trackFiles({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	if (!streams || streams.textures.length !== (drift ? 4 : 2))
		throw new Error("Missing face echo material.");
	const tracks = bytes.map((b) => {
		if (!b) throw new Error("Missing or invalid face echo keyframes.");
		return parseEchoTrack({ bytes: b });
	});
	const graph = layerGraph({ width, height });
	const count = drift ? tracks.length : 3;
	const background = values[4] ?? 1;
	const inputs: Record<string, number> = {
		original: 0,
		frameArt: drift ? -1 : -2,
		cutout: drift ? -2 : -1,
	};
	if (drift) {
		inputs.grade = -3;
		inputs.backdrop = -4;
	}
	let sample: FacePropSample | null = null;
	const options = { width, height, values };
	const positions = createEchoMotion({ ...options, tracks });
	const magnification = drift ? 2.312 : 1.15 + 1.4 * background;
	graph.stage({
		source: echoShader({ drift, count }),
		inputs,
		uniforms: {},
		clock: () => {
			const region = sample
				? echoRegion({ sample, width, height, magnification })
				: missingEchoRegion();
			return [...region, height / width, background, values[5] ?? 1];
		},
		samples: [
			{
				name: "layers",
				width: 3,
				count,
				sample: ({ seconds }) =>
					drift
						? positions({ seconds })
						: orbitEchoes({ ...options, seconds, sample }),
			},
		],
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [],
		material: {
			textures: streams.textures,
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
		},
		prepare: async ({ input, seconds, duration }) => {
			sample = await readFace({ input, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			// The background uses the entire 64-frame strip. Only the keyframe clock wraps one frame earlier.
			return streams.prepare({
				seconds: seconds * 2 * Math.fround(values[3] ?? 0.5),
				timing,
			});
		},
	});
}
