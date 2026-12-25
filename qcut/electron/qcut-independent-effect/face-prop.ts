import { faceSpriteIndices } from "./lumi-face-motion.js";
import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import {
	estimateFaceCamera,
	projectFaceProps,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { hasTextureSequences, openTextureSequences } from "./seek-stream.js";
import type { EffectSession } from "./session.js";

export { FACE_PROP_PROFILES };
const props = [...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES];
export type { FacePropSample };

export async function availableFaceProps(): Promise<Set<string>> {
	const installed = await Promise.all(
		props.map(async (profile) =>
			(await hasTextureSequences({ profile })) ? [profile.effectId] : []
		)
	);
	return new Set(installed.flat());
}

interface SessionOptions {
	effectId: string;
	initialFrame?: "native" | "timeline";
	width: number;
	height: number;
	matteWidth?: number;
	matteHeight?: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}

function shader({
	sources,
	masked,
	lumi,
}: {
	sources: number[];
	masked: boolean;
	lumi: boolean;
}) {
	const layers = sources.length;
	const indices = Array.from({ length: layers }, (_, i) => i);
	const draw = indices
		.map(
			(i) =>
				`drawSprite(tex${sources[i]},${i * 3},qClock[${i}],${i === 0 && masked});`
		)
		.join("\n");
	// A lumi-alpha draw into a transparent surface weights alpha twice.
	// The native pipeline rounds that intermediate surface before each layer.
	return layerShader({
		body: `
uniform sampler2D baseImage,${Array.from(new Set(sources))
			.map((i) => "tex" + i)
			.join(",")};
${masked ? "uniform sampler2D portrait;" : ""}
uniform vec3 plane[${layers * 3}];
vec4 base,accum;
void drawSprite(sampler2D sprite,int row,float amount,bool masked){
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=dot(plane[row+2],p);
 if(depth<=0.)return;
 vec2 local=vec2(dot(plane[row],p),dot(plane[row+1],p))/depth;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 vec4 top=texture(sprite,.5+vec2(.5,-.5)*local)*amount;
 ${
		masked
			? `if(masked){
  vec3 overlay=base.rgb+min(base.rgb,1.-base.rgb)*(2.*top.rgb-top.a);
  float alpha=base.a*(1.-texture(portrait,vec2(vUv.x,1.-vUv.y)).r);
  top=vec4(overlay*alpha,alpha);
 }`
			: ""
 }

 accum=roundEven(255.*(vec4(top.rgb,${lumi ? "top.a" : "top.a*top.a"})+accum*(1.-top.a)))/255.;
}
void main(){
 base=texture(baseImage,vUv);
 if(qClock.w==0.){pixel=base;return;}
 accum=vec4(0.);
 ${draw}
 pixel=accum+base*(1.-accum.a);
}`,
	});
}

function packedMatte({
	sample,
	length,
}: {
	sample: FacePropSample | null;
	length: number;
}) {
	const result = Buffer.alloc(length * 4);
	if (!sample) return result;
	const { matte } = sample;
	if (!matte || matte.byteLength !== length)
		throw new RangeError("Missing or invalid face prop matte.");
	for (let i = 0; i < length; i++) result[i * 4] = matte[i];
	return result;
}

export async function openFaceProp({
	effectId,
	initialFrame = "native",
	width,
	height,
	matteWidth = width,
	matteHeight = height,
	values,
	signal,
	readFace,
}: SessionOptions): Promise<EffectSession> {
	signal.throwIfAborted();
	const profile = props.find((p) => p.effectId === effectId);
	if (!profile) throw new Error("Unsupported face prop.");
	if (
		![width, height, matteWidth, matteHeight].every(
			(v) => Number.isInteger(v) && v > 0 && v <= 16384
		) ||
		Math.max(width * height, matteWidth * matteHeight) > 4096 * 4096
	)
		throw new RangeError("Invalid face prop dimensions.");
	if (
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid face prop adjustment.");
	const speed =
		profile.slider === "effects_adjust_speed" && values[0] !== undefined
			? 0.5 + 1.5 * Math.fround(values[0])
			: 1;
	const [file, streams] = await Promise.all([
		lumiBinary(),
		openTextureSequences({ profile, width, height, speed, signal }),
	]);
	if (!streams) throw new Error("Missing face prop textures.");
	const { requiresMatte: masked } = profile;
	const sources =
		profile.kind === "lumi-face"
			? profile.sprites.map((sprite) => sprite.source)
			: streams.textures.map((_, i) => i);
	const layers = sources.length;
	const inputs: Record<string, number> = { baseImage: 0 };
	for (let i = 0; i < streams.textures.length; i++)
		inputs["tex" + i] = -(i + 1);
	const textures = [...streams.textures];
	if (masked) {
		inputs.portrait = -(layers + 1);
		textures.push({ width: matteWidth, height: matteHeight, stream: true });
	}
	const graph = layerGraph({ width, height });
	let previous: ReturnType<typeof estimateFaceCamera> = null;
	let previousTime: number | undefined;
	let warmup = initialFrame === "timeline" ? 0 : 2;
	let planes: ReturnType<typeof projectFaceProps> = [];
	const emptyRows = Array<number>(layers * 9).fill(0);
	graph.stage({
		source: shader({ sources, masked, lumi: profile.kind === "lumi-face" }),
		inputs,
		uniforms: {},
		clock: () => [
			planes[0]?.opacity ?? 0,
			planes[1]?.opacity ?? 0,
			planes[2]?.opacity ?? 0,
			planes[3]?.opacity ?? Number(planes.length > 0),
		],
		samples: [
			{
				name: "plane",
				width: 3,
				count: layers * 3,
				sample: () =>
					planes.length ? planes.flatMap((p) => p.rows) : emptyRows,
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
			textures,
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const camera = sample
				? estimateFaceCamera({ sample, width, height, acquiring: warmup > 0 })
				: null;
			// The scene has no active capture on its initialization tick.
			const active =
				camera && (initialFrame === "timeline" || previousTime !== undefined);
			const rewind = previousTime !== undefined && seconds < previousTime;
			planes = active
				? projectFaceProps({
						camera,
						profile,
						values,
						width,
						height,
						previous: rewind ? undefined : previous?.axes,
					})
				: [];
			const matte = masked
				? packedMatte({
						sample: active ? sample : null,
						length: matteWidth * matteHeight,
					})
				: null;
			const timing = graph.timing({ seconds, duration, time: seconds });
			const indices =
				profile.kind === "lumi-face"
					? faceSpriteIndices({ profile, seconds, speed: values[0] })
					: undefined;
			const chunks = await streams.prepare({ seconds, timing, indices });
			// A temporarily lost face hides the sprite but retains its last local orientation.
			if (active || rewind) previous = camera;
			if (!camera && initialFrame === "native") warmup = 2;
			if (active && warmup > 0) warmup--;
			previousTime = seconds;
			if (matte) chunks.push(Buffer.from([1]), matte);
			return chunks;
		},
	});
}
