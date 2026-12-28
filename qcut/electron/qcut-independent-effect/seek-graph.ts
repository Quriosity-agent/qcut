import { openTextureSequences } from "./seek-stream.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import {
	decodeMaterialTextures,
	type Premultiply,
	type readMaterial,
} from "./screen-asset.js";
import type { SeekPreset } from "./seek-presets.js";
interface FrameStamp {
	seconds: number;
	duration: number;
}
interface History {
	capture?: (frame: FrameStamp) => boolean;
	holdUntilRewind?: boolean;
	frameRate: number;
	captures: {
		source: number;
		depth: number;
		stride: number;
		indexed?: boolean;
	}[];
}
export function historyStep({
	capture,
	frameRate,
	holdUntilRewind,
}: Pick<History, "capture" | "frameRate" | "holdUntilRewind">) {
	if (capture) return (frame: FrameStamp) => (capture(frame) ? 0 : 1);
	let previous: number | undefined;
	let length: number | undefined;
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const delta =
			previous === undefined || duration !== length
				? Number.NaN
				: (seconds - previous) * frameRate;
		const repeat = seconds === previous && duration === length;
		previous = seconds;
		length = duration;
		if (holdUntilRewind) return delta > 0 ? 1 : 0;
		if (repeat) return 1;
		return frameRate > 0 && Math.abs(delta - 1) < 0.001 ? 2 : 0;
	};
}
export interface Stage {
	enabledSlot?: number;
	clockSize?: boolean;
	sourceAlpha?: boolean;
	depthClear?:
		| "black"
		| "transparent"
		| "transparent-premultiplied"
		| "transparent-additive"
		| "transparent-replace"
		| "transparent-msaa2"
		| "transparent-msaa4"
		| "particles"
		| "particles-premultiplied";
	vertex?: string;
	history?: Record<string, { cache: number; age: number }>;
	source: string;
	uniforms: Record<string, number | number[]>;
	inputs: Record<string, number>;
	width?: number;
	height?: number;
}
export function materialGlsl({
	bytes,
	replace = {},
}: {
	bytes: Buffer;
	replace?: Record<string, string>;
}) {
	let body = bytes
		.toString("utf8")
		.replace(/gl_FragData\s*\[0\]/g, "pixel")
		.replace(/\bsample\b/g, "qSample")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "");
	// A retired uniform in a shader comment can precede the live declaration.
	if (Object.keys(replace).length) {
		body = body.replace(/\/\/[^\n\r]*|\/\*[\s\S]*?\*\//g, (comment) =>
			comment.replace(/[^\r\n]/g, " ")
		);
	}
	for (const [key, expr] of Object.entries(replace)) {
		body = body.replace(
			new RegExp("uniform\\s+(?:float|vec[234]|mat4)\\s+" + key + "\\s*;"),
			"\n#define " + key + " (" + expr + ")\n"
		);
	}
	return body;
}

export const nearestPixel = `vec4 nearestPixel(sampler2D tex,vec2 point){
     ivec2 size=textureSize(tex,0);
     return texelFetch(tex,clamp(ivec2(point*vec2(size)),ivec2(0),size-1),0);
    }`;
const nearestSampler = `${nearestPixel}\n#define texture2D nearestPixel`;

export function fragment({
	bytes,
	replace,
	overlay = false,
	nearest = false,
}: {
	bytes: Buffer;
	replace?: Record<string, string>;
	overlay?: boolean;
	nearest?: boolean;
}) {
	let body = materialGlsl({ bytes, replace })
		.replace(/vec2\s+vUv\s*=\s*uv0\s*;/g, "")
		.replace(/varying\s+vec2\s+(\w+)\s*;/g, "\n#define $1 vUv\n");
	if (overlay)
		body =
			body.replace("void main", "void composite") +
			`
void main(){
 composite();
 float y=(vUv.y-qClock.y)*20.+.5;
 if(y>0.&&y<1.){
  vec4 line=texture(LineTexture,vec2(vUv.x,y));
  pixel=line+pixel*(1.-line.a);
 }
}`;
	return `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform vec4 qClock, qExtra, qDetail, qControl;
#define gl_FragColor pixel
${nearest ? nearestSampler : "#define texture2D texture"}
${body}`;
}

export function faceMaskFragment({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes }).replace(
		"#define sucaiTexCoord vUv",
		"#define sucaiTexCoord vec2(vUv.x,1.-vUv.y)"
	);
}
export interface GraphSession {
	profile: SeekPreset;
	width: number;
	height: number;
	signal: AbortSignal;
	data: NonNullable<Awaited<ReturnType<typeof readMaterial>>>;
}
export function materialStages({ data }: Pick<GraphSession, "data">) {
	return [data.fragment, ...data.stages].map((bytes) => {
		if (!bytes) throw new Error("Missing material stage.");
		return bytes;
	});
}
export async function openGraphSession({
	profile,
	width,
	height,
	signal,
	data,
	passes,
	history,
	premultiply,
	extendedClock = false,
	clockVectors = extendedClock ? 2 : 1,
	streamSpeed,
	nearestAspect,
	indices,
	clock,
}: GraphSession & {
	passes: Stage[];
	history?: History;
	premultiply?: Premultiply;
	extendedClock?: boolean;
	clockVectors?: 1 | 2 | 3 | 4;
	streamSpeed?: number;
	nearestAspect?: boolean;
	indices?: (frame: FrameStamp) => number[];
	clock: ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
		historyChange?: number;
	}) => readonly number[];
}) {
	const { textures, pixels } = await decodeMaterialTextures({
		profile,
		data,
		signal,
		premultiply,
	});
	const streams = await openTextureSequences({
		profile,
		width,
		height,
		signal,
		speed: streamSpeed,
		nearest: nearestAspect,
	});
	const step = history?.captures.length ? historyStep(history) : undefined;
	return openFrameWorker({
		file: await lumiBinary(),
		width,
		height,
		signal,
		material: {
			passes,
			textures: streams ? [...textures, ...streams.textures] : textures,
			clockVectors,
			history: history?.captures,
		},
		pixels,
		prepare: ({ seconds, duration }) => {
			const bytes = clockVectors * 16;
			const timing = Buffer.alloc(bytes + (step ? 1 : 0));
			const historyChange = step?.({ seconds, duration });
			for (const [i, value] of clock({
				seconds,
				duration,
				historyChange,
			}).entries())
				timing.writeFloatLE(value, 4 * i);
			if (historyChange !== undefined) timing[bytes] = historyChange;
			return streams
				? streams.prepare({
						seconds,
						timing,
						indices: indices?.({ seconds, duration }),
					})
				: timing;
		},
	});
}

export function esFragment(plan: Parameters<typeof fragment>[0]) {
	return fragment(plan)
		.replace("#version 300 es", "")
		.replace(
			/layout\s*\(\s*location\s*=\s*0\s*\)\s*out\s+vec4\s+FragColor\s*;/,
			"#define FragColor pixel\n"
		)
		.replace(/\bin\s+vec2\s+(uv0|texCoordinate)\s*;/, "#define $1 vUv\n");
}
