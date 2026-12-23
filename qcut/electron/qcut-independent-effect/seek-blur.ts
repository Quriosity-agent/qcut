import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { decodeMaterialTextures, type readMaterial } from "./screen-asset.js";
import type { SeekPreset } from "./seek-presets.js";
import type { SeekBlurKind } from "./seek-blur-presets.js";

interface Settings {
	kind: SeekBlurKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
interface Stage {
	source: string;
	uniforms: Record<string, number | number[]>;
	inputs: Record<string, number>;
	width?: number;
	height?: number;
}
function fragment({
	bytes,
	replace,
	overlay,
}: {
	bytes: Buffer;
	replace: Record<string, string>;
	overlay: boolean;
}) {
	let body = bytes
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "")
		.replace(/varying\s+vec2\s+(\w+)\s*;/g, "\n#define $1 vUv\n");
	for (const [key, expr] of Object.entries(replace)) {
		body = body.replace(
			new RegExp("uniform\\s+float\\s+" + key + "\\s*;"),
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
uniform vec4 qClock;
#define gl_FragColor pixel
#define texture2D texture
${body}`;
}

export function blurGraph({
	kind,
	width,
	height,
	values,
	fragments,
}: Settings & { fragments: Buffer[] }) {
	const [a, b, c, d, e, f] = values;
	const uniforms: Stage["uniforms"] = {
		inputWidth: width,
		inputHeight: height,
	};
	const passes: Stage[] = [];
	const add = ({
		inputs,
		replace = {},
		size,
		overlay = false,
	}: {
		inputs: Stage["inputs"];
		replace?: Record<string, string>;
		size?: number[];
		overlay?: boolean;
	}) => {
		const bytes = fragments[passes.length];
		if (!bytes) throw new Error("Missing blur pass.");
		passes.push({
			inputs,
			uniforms,
			source: fragment({ bytes, replace, overlay }),
			width: size?.[0],
			height: size?.[1],
		});
	};
	const shortSide = Math.min(width, height);
	const horizontal = { inputImageTexture: 0 };
	const vertical = { inputImageTexture: 1 };
	switch (kind) {
		case "blue-line":
			uniforms.blurSize = 2 * (b ?? 1);
			add({ inputs: horizontal });
			add({ inputs: vertical });
			add({
				inputs: { inputImageTexture: 2, inputOrigTexture: 0, LineTexture: -1 },
				replace: { divide: "qClock.x" },
				overlay: true,
			});
			break;
		case "tilt-shift": {
			const size = [
				Math.max(1, Math.floor(width * 0.33)),
				Math.max(1, Math.floor(height * 0.33)),
			];
			const angle = (d ?? 0) * Math.PI;
			Object.assign(uniforms, {
				u_srcSize: [width, height],
				u_cocSize: size,
				u_clearRange: a ?? 0.1,
				u_verticalPos: c ?? 0.5,
				u_direction: [Math.cos(angle), Math.sin(angle)],
				u_colorness: e ?? 0.5,
				u_filterInt: f ?? 0,
				u_maxCoc: ((b ?? 0.7) * shortSide) / 9,
			});
			add({ inputs: { u_src: 0, u_filter: -1 }, size });
			add({ inputs: { u_coc: 1 }, size });
			add({ inputs: { u_src: 0, u_coc: 1, u_blur: 2, u_filter: -1 } });
			break;
		}
		case "midnight":
			Object.assign(uniforms, {
				inputWidth: Math.floor((width * 720) / shortSide),
				inputHeight: Math.floor((height * 720) / shortSide),
				center: [0.5, 0.016],
				center2: [1, 1],
				center3: [0.5, 0.907],
			});
			add({ inputs: horizontal, replace: { blurSize: "qClock.x" } });
			add({
				inputs: {
					...vertical,
					textImageTexture: -1,
					textImageTexture2: -2,
					textImageTexture3: -3,
					textImageTexture4: -4,
					textImageTexture5: 0,
				},
				replace: { blurSize: "qClock.x", timePass: "qClock.y" },
			});
			break;
		case "spin-focus": {
			Object.assign(uniforms, {
				imageWidth: width,
				imageHeight: height,
				blurRadius: 2,
				blurStep1: 0.261,
				circleSize: 2,
				uniAlpha: 0,
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			});
			const replace = { blurSize: ".12*qClock.x" };
			add({ inputs: horizontal, replace });
			add({ inputs: vertical, replace });
			add({ inputs: { inputImageTexture: 2 } });
			// The authored sharpen target stays portrait even on landscape footage.
			add({
				inputs: { inputImageTexture: 3, firstBlurTexture: 2 },
				replace: { sharpness: "qClock.x" },
				size: [429, 762],
			});
			add({
				inputs: { inputImageTexture: 4 },
				replace: { blurSize: "-qClock.x" },
			});
			break;
		}
	}
	if (passes.length !== fragments.length)
		throw new Error("Unexpected blur pass count.");
	return passes;
}

export function blurTiming({
	kind,
	values,
	seconds,
	duration,
}: {
	kind: SeekBlurKind;
	values: Settings["values"];
	seconds: number;
	duration: number;
}) {
	const [a, b] = values;
	switch (kind) {
		case "blue-line": {
			const sweep = (seconds * (0.5 + 1.5 * (a ?? 0.33))) / 2.5;
			return [Math.min(sweep, 1), Math.max(-0.02, 1 - sweep)];
		}
		case "midnight": {
			const remaining = seconds >= 1 ? 0 : Math.max(1 - seconds, 0.3);
			return [5 * remaining * ((a ?? 0.5) + 0.5), seconds > 1 ? 1 : 0];
		}
		case "spin-focus": {
			const period = Math.max(3, duration);
			const time = Math.min(period, seconds * (0.5 + 1.5 * (b ?? 1 / 3)));
			return [2 * (a ?? 0.5) * (1 - Math.abs((2 * time) / period - 1)), 0];
		}
		case "tilt-shift":
			return [0, 0];
	}
}
export async function openSeekBlur({
	profile,
	kind,
	data,
	width,
	height,
	values,
	signal,
}: Settings & {
	profile: SeekPreset;
	data: NonNullable<Awaited<ReturnType<typeof readMaterial>>>;
	signal: AbortSignal;
}) {
	const fragments = [data.fragment, ...data.stages].map((bytes) => {
		if (!bytes) throw new Error("Missing blur material.");
		return bytes;
	});
	const passes = blurGraph({ kind, width, height, values, fragments });
	const { textures, pixels } = await decodeMaterialTextures({
		profile,
		data,
		signal,
		premultiply: kind === "tilt-shift" ? undefined : "*",
	});
	return openFrameWorker({
		file: await lumiBinary(),
		width,
		height,
		signal,
		material: { passes, textures },
		pixels,
		prepare: ({ seconds, duration }) => {
			const [a, b] = blurTiming({ kind, values, seconds, duration });
			const timing = Buffer.alloc(16);
			timing.writeFloatLE(a, 0);
			timing.writeFloatLE(b, 4);
			return timing;
		},
	});
}
