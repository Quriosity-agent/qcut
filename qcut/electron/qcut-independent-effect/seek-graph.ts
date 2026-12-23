import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { decodeMaterialTextures, type readMaterial } from "./screen-asset.js";
import type { SeekPreset } from "./seek-presets.js";
export interface Stage {
	source: string;
	uniforms: Record<string, number | number[]>;
	inputs: Record<string, number>;
	width?: number;
	height?: number;
}
export function fragment({
	bytes,
	replace = {},
	overlay = false,
}: {
	bytes: Buffer;
	replace?: Record<string, string>;
	overlay?: boolean;
}) {
	let body = bytes
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "")
		.replace(/varying\s+vec2\s+(\w+)\s*;/g, "\n#define $1 vUv\n");
	for (const [key, expr] of Object.entries(replace)) {
		body = body.replace(
			new RegExp("uniform\\s+(?:float|vec2)\\s+" + key + "\\s*;"),
			"\n#define " + key + " (" + expr + ")\n"
		);
	}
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
uniform vec4 qClock, qExtra;
#define gl_FragColor pixel
#define texture2D texture
${body}`;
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
	premultiply,
	extendedClock = false,
	clock,
}: GraphSession & {
	passes: Stage[];
	premultiply?: string;
	extendedClock?: boolean;
	clock: ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => readonly number[];
}) {
	const { textures, pixels } = await decodeMaterialTextures({
		profile,
		data,
		signal,
		premultiply,
	});
	return openFrameWorker({
		file: await lumiBinary(),
		width,
		height,
		signal,
		material: { passes, textures, extendedClock },
		pixels,
		prepare: ({ seconds, duration }) => {
			const timing = Buffer.alloc(extendedClock ? 32 : 16);
			for (const [i, value] of clock({ seconds, duration }).entries())
				timing.writeFloatLE(value, 4 * i);
			return timing;
		},
	});
}
