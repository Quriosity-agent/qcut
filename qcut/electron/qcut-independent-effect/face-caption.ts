import type { SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	captionFrames,
	captionPlanes,
	hasCaptionLayers,
} from "./face-caption-motion.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openTextureSequences } from "./seek-stream.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

export interface FaceCaptionProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-caption";
	layout: "comic" | "praise" | "devil" | "flags";
	requiresMatte: true;
}

function captionShader({ profile }: { profile: FaceCaptionProfile }) {
	const names = profile.streams.map((_, i) => "art" + i);
	const draw = names.map((name, i) => {
		const background =
			i === 0 && (profile.layout === "praise" || profile.layout === "devil");
		const masked = profile.layout !== "praise" || i !== 0;
		return (
			"drawSprite(" +
			name +
			"," +
			2 * i +
			"," +
			(masked ? "uncovered" : "1.") +
			(background ? "*qClock.x" : "") +
			");"
		);
	});
	return layerShader({
		body: `
 uniform sampler2D original,portrait,${names.join(",")};
 uniform vec3 plane[${names.length * 2}];
 vec4 base,accum;
 void drawSprite(sampler2D sprite,int row,float weight){
    vec3 p=vec3(vUv*2.-1.,1.);
    vec2 local=vec2(dot(plane[row],p),dot(plane[row+1],p));
    if(any(greaterThan(abs(local),vec2(1.))))return;
    vec4 top=texture(sprite,.5+vec2(.5,-.5)*local);
    ${profile.layout === "comic" ? "top.rgb=(base.rgb*(1.-top.a)+top.rgb)*top.a;" : ""}
    top*=weight;
    // The intermediate target applies source alpha to the alpha channel too.
    accum=vec4(top.rgb,top.a*top.a)+accum*(1.-top.a);
 }
 void main(){
    base=texture(original,vUv);
    if(qClock.y==0.){pixel=base;return;}
    accum=vec4(0.);
    float uncovered=1.-texture(portrait,vec2(vUv.x,1.-vUv.y)).r;
    ${draw.join("\n")}
    pixel=vec4(accum.rgb+base.rgb*(1.-accum.a),base.a);
 }`,
	});
}
export async function openFaceCaption({
	profile,
	width,
	height,
	matteWidth,
	matteHeight,
	signal,
	values,
	faceAbsent,
	readFace,
	pack,
}: {
	profile: FaceCaptionProfile;
	width: number;
	height: number;
	matteWidth: number;
	matteHeight: number;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
	pack: (args: { sample: FacePropSample | null; length: number }) => Buffer;
}) {
	if (!hasCaptionLayers({ profile }))
		throw new Error("Invalid face caption layers.");
	const [file, streams] = await Promise.all([
		lumiBinary(),
		openTextureSequences({ profile, width, height, signal, speed: 1 }),
	]);
	if (!streams) throw new Error("Missing caption strips.");
	const count = streams.textures.length;
	const graph = layerGraph({ width, height });
	let planes: number[] = [];
	graph.stage({
		source: captionShader({ profile }),
		inputs: {
			original: 0,
			portrait: -(count + 1),
			...Object.fromEntries(
				streams.textures.map((_, i) => ["art" + i, -1 - i])
			),
		},
		uniforms: {},
		clock: () => [values[3] ?? 0.8, Number(planes[0] !== 0)],
		samples: [
			{ name: "plane", width: 3, count: count * 2, sample: () => planes },
		],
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
			textures: [
				...streams.textures,
				{ width: matteWidth, height: matteHeight, stream: true },
			],
		},
		bypass: () => faceAbsent?.() ?? false,
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			planes = sample
				? captionPlanes({ profile, sample, width, height, values })
				: Array(count * 6).fill(0);
			const timing = graph.timing({ seconds, duration, time: seconds });
			const chunks = await streams.prepare({
				seconds,
				timing,
				indices: captionFrames({ profile, seconds }),
			});
			chunks.push(
				Buffer.from([1]),
				pack({ sample, length: matteWidth * matteHeight })
			);
			return chunks;
		},
	});
}
