import { secondaryFaceProfile } from "./multi-face.js";
import { createFaceSide, seekFaceSpeed, seekFaceFrames } from "./seek-face.js";
import { faceMaterialDraw, type FaceMaterial } from "./lumi-face-material.js";
import { hasLayerClips, openLayerClips } from "./layer-video.js";
import { createFaceClock } from "./lumi-face-motion.js";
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
		props.map(async (profile) => {
			const present =
				profile.kind === "lumi-face" && profile.clip
					? await hasLayerClips({
							profile: { ...profile, clips: [profile.clip] },
						})
					: await hasTextureSequences({ profile });
			return present ? [profile.effectId] : [];
		})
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
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}

function shader({
	fragment,
	material,
	weighted,
	sources,
	masked,
	lumi,
}: {
	fragment?: "screen" | "source-alpha" | "storm";
	material?: FaceMaterial;
	sources: number[];
	masked: boolean;
	lumi: boolean;
	weighted: boolean;
}) {
	const layers = sources.length;
	const indices = Array.from({ length: layers }, (_, i) => i);
	const draw = material
		? faceMaterialDraw({ sources, material })
		: indices
				.map(
					(i) =>
						`drawSprite(tex${sources[i]},${i * 4},qClock[${i}],${i === 0 && masked});`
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
uniform vec3 plane[${layers * 4}];
vec4 base,accum;
void drawSprite(sampler2D sprite,int row,float amount,bool masked){
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=dot(plane[row+2],p);
 if(depth<=0.)return;
 vec2 local=vec2(dot(plane[row],p),dot(plane[row+1],p))/depth;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 ${
		lumi
			? `
 // The vertex shader divides by W before rasterization. Interpolate the
 // two triangles in screen space along the mesh diagonal.
 vec3 z=plane[row+3];
 float xy=abs(local.x+local.y)-1.;
 local=depth*(local*z.z+z.xy+z.yx*xy);
 `
			: ""
 }
 vec4 top=texture(sprite,.5+vec2(.5,-.5)*local);
 ${weighted ? "top.a=clamp(top.a*amount,0.,1.);top*=top.a;" : "top*=amount;"}
 ${
		masked
			? `if(masked){
  vec3 overlay=base.rgb+min(base.rgb,1.-base.rgb)*(2.*top.rgb-top.a);
  float alpha=base.a*(1.-texture(portrait,vec2(vUv.x,1.-vUv.y)).r);
  top=vec4(overlay*alpha,alpha);
 }`
			: ""
 }

 ${fragment === "storm" ? "if(row==0){top=vec4(base.rgb*(1.-top.a+top.rgb),base.a);}" : ""}
 accum=roundEven(255.*(vec4(top.rgb,${lumi || fragment === "source-alpha" ? "top.a" : "top.a*top.a"})+accum*(1.-top.a)))/255.;
}
void main(){
 base=texture(baseImage,vUv);
 ${material?.backdrop ? "" : "if(qClock.w==0.){pixel=base;return;}"}
 accum=vec4(0.);
 ${draw}
 pixel=${fragment === "screen" ? "vec4(base.rgb+(1.-base.rgb)*accum.rgb,base.a)" : "accum"}${material || fragment === "screen" ? "" : "+base*(1.-accum.a)"};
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

async function openSpriteStreams({
	profile,
	width,
	height,
	speed,
	signal,
}: {
	profile: (typeof props)[number];
	width: number;
	height: number;
	speed: number;
	signal: AbortSignal;
}) {
	if (profile.kind !== "lumi-face" || !profile.clip) {
		const sequences = await openTextureSequences({
			profile,
			width,
			height,
			speed,
			signal,
		});
		if (!sequences) throw new Error("Missing face prop textures.");
		return { ...sequences, close: undefined };
	}
	const video = await openLayerClips({
		profile,
		clips: [profile.clip],
		signal,
	});
	return {
		textures: video.textures,
		close: video.close,
		async prepare({
			timing,
			indices,
		}: {
			timing: Buffer;
			indices?: readonly number[];
			seconds: number;
		}) {
			if (indices?.length !== 1) throw new Error("Missing face clip frame.");
			const update = await video.prepare({ indices: [indices[0]] });
			update.commit();
			return [timing, ...update.packets];
		},
	};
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
	faceAbsent,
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
		profile.kind === "seek-face"
			? seekFaceSpeed({ profile, values })
			: profile.slider === "effects_adjust_speed" && values[0] !== undefined
				? 0.5 + 1.5 * Math.fround(values[0])
				: 1;
	const file = await lumiBinary();
	const streams = await openSpriteStreams({
		profile,
		width,
		height,
		speed,
		signal,
	});
	try {
		const { requiresMatte: masked } = profile;
		const material =
			profile.kind === "lumi-face" ? profile.material : undefined;
		const anchor =
			profile.kind === "seek-face" ? profile.rig.anchor : undefined;
		const graded = anchor === "graded";
		const spriteSources = graded
			? [0]
			: profile.kind === "lumi-face"
				? profile.sprites.map((sprite) => sprite.source)
				: streams.textures.map((_, i) => i);
		const dual =
			profile.kind === "seek-face"
				? secondaryFaceProfile({ profile })
				: undefined;
		const sources = dual ? [...spriteSources, ...spriteSources] : spriteSources;
		const layers = sources.length;
		const inputs: Record<string, number> = { baseImage: 0 };
		for (let i = 0; i < (graded ? 1 : streams.textures.length); i++)
			inputs["tex" + i] = -(i + 1);
		const textures: { width: number; height: number; stream: boolean }[] = [
			...streams.textures,
		];
		if (masked) {
			inputs.portrait = -(textures.length + 1);
			textures.push({ width: matteWidth, height: matteHeight, stream: true });
		}
		const graph = layerGraph({ width, height });
		if (graded)
			inputs.baseImage = graph.stage({
				source: layerShader({
					body: `
uniform sampler2D original, cubeMap;
vec3 sliceColor(vec2 rg, float index){
 vec2 cell=vec2(mod(index,8.),floor(index/8.));
 return texture(cubeMap,(64.*cell+63.*rg+.5)/512.).rgb;
}
void main(){
 vec4 src=texture(original,vUv);
 float z=src.b*63.;
 vec3 color=mix(sliceColor(src.rg,floor(z)),sliceColor(src.rg,ceil(z)),fract(z));
 pixel=vec4(mix(src.rgb,color,qClock.x),src.a);
}`,
				}),
				inputs: { original: 0, cubeMap: -2 },
				uniforms: {},
				clock: () => [values[1] ?? profile.secondaryDefault ?? 0.5],
			});
		let previous: ReturnType<typeof estimateFaceCamera> = null;
		let previousSecondary: ReturnType<typeof estimateFaceCamera> = null;
		let previousTime: number | undefined;
		let warmup = initialFrame === "timeline" ? 0 : 2;
		let planes: ReturnType<typeof projectFaceProps> = [];
		const emptyRows = Array<number>(layers * 12).fill(0);
		graph.stage({
			source: shader({
				fragment:
					anchor === "storm"
						? "storm"
						: profile.kind === "seek-face" && profile.rig.anchor === "eyes"
							? "screen"
							: profile.kind === "seek-face" && profile.rig.anchor === "chin"
								? "source-alpha"
								: undefined,
				material,
				sources,
				masked,
				weighted:
					profile.kind === "lumi-face" &&
					(!!profile.clip || !!profile.weightedAlpha),
				lumi: profile.kind === "lumi-face",
			}),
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
					count: layers * 4,
					sample: () =>
						planes.length
							? planes
									.flatMap((p) => [...p.rows, ...p.depth])
									.concat(emptyRows.slice(planes.length * 12))
							: emptyRows,
				},
			],
		});
		const faceSpriteIndices = createFaceClock();
		const chooseSide =
			profile.kind === "seek-face" && profile.rig.anchor === "hat"
				? createFaceSide()
				: undefined;
		const worker = openFrameWorker({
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
			bypass: ({ seconds }) => {
				if (graded || masked || !faceAbsent?.()) return false;
				chooseSide?.({ seconds });
				if (profile.kind === "lumi-face")
					faceSpriteIndices({
						profile,
						seconds,
						speed: values[0],
						captured: false,
					});
				if (previousTime !== undefined && seconds < previousTime) {
					previous = null;
					previousSecondary = null;
				}
				if (initialFrame === "native") warmup = 2;
				previousTime = seconds;
				return true;
			},
			prepare: async ({ input, seconds, duration }) => {
				const sample = await readFace({ input, seconds });
				signal.throwIfAborted();
				const camera =
					sample && (!material?.backdrop || sample.points.length)
						? estimateFaceCamera({
								sample,
								width,
								height,
								acquiring: warmup > 0,
							})
						: null;
				// The scene has no active capture on its initialization tick.
				const active =
					camera && (initialFrame === "timeline" || previousTime !== undefined);
				const rewind = previousTime !== undefined && seconds < previousTime;
				const side = chooseSide?.({ seconds, yaw: sample?.yaw });
				const project = ({
					capture = profile,
					current,
					prior,
				}: {
					capture?: (typeof props)[number];
					current: NonNullable<ReturnType<typeof estimateFaceCamera>>;
					prior: ReturnType<typeof estimateFaceCamera>;
				}) =>
					projectFaceProps({
						side,
						seconds,
						camera: current,
						profile: capture,
						values,
						width,
						height,
						previous: rewind ? undefined : prior?.axes,
					});
				planes = active ? project({ current: camera, prior: previous }) : [];
				if (dual) {
					// Pose solving follows the person. The child transform reads
					// the previous pose of its scene slot, even after reassignment.
					const next =
						active && sample?.secondary
							? estimateFaceCamera({
									sample: sample.secondary,
									width,
									height,
									acquiring: warmup > 0,
								})
							: null;
					if (next)
						planes.push(
							...project({
								current: next,
								prior: previousSecondary,
								capture: dual,
							})
						);
					if (next || rewind) previousSecondary = next;
				}
				const matte = masked
					? packedMatte({
							sample: active || material?.backdrop ? sample : null,
							length: matteWidth * matteHeight,
						})
					: null;
				const timing = graph.timing({ seconds, duration, time: seconds });
				const indices =
					profile.kind === "lumi-face"
						? faceSpriteIndices({
								profile,
								seconds,
								speed: values[0],
								captured: !!active,
							})
						: profile.kind === "seek-face"
							? seekFaceFrames({ profile, seconds, speed })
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

		if (!streams.close) return worker;
		const closeClips = streams.close;
		let closing: Promise<void> | undefined;
		return {
			draw: worker.draw,
			close() {
				closing ??= Promise.all([worker.close(), closeClips()]).then(() => {});
				return closing;
			},
		};
	} catch (error) {
		await streams.close?.();
		throw error;
	}
}
