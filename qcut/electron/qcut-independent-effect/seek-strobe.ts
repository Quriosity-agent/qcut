import { openMaterialSession } from "./lumi-session.js";
import { readSeekTracks, cubic } from "./seek-keyframes.js";

export function lumaTexture({ text }: { text: string }) {
	const source = text.match(
		/local\s+ypts\s*=\s*\{\{([\d.,\s]+)\}\s*,?\s*\}/
	)?.[1];
	const points = source?.split(",").map(Number);
	if (
		!points ||
		points.length !== 32 ||
		points.some((x) => !Number.isFinite(x) || x < 0 || x > 1)
	)
		throw new Error("Invalid flash tone curve.");
	const size = 1024;
	const data = new Uint8Array(size * 4);
	for (let k = 0; k < size; k++) {
		const x = (k + 0.5) / size;
		let first = 0;
		while (first + 8 < points.length && x >= points[first + 6]) first += 6;
		const [a, b, c, d, e, f, g, h] = points.slice(first, first + 8);
		let lo = 0,
			hi = 1,
			t = 0.5;
		if (Math.abs(a - x) < 0.00005) t = 0;
		else if (Math.abs(g - x) < 0.00005) t = 1;
		else
			for (let step = 0; step < 20; step++) {
				const value = cubic({ a, b: c, c: e, d: g, t });
				if (Math.abs(x - value) < 0.00005) break;
				if (value < x) lo = t;
				else hi = t;
				t = (lo + hi) / 2;
			}
		const y = cubic({ a: b, b: d, c: f, d: h, t });
		const scaled = (y % 1) * 255;
		data[k * 4] = Math.floor(y);
		data[k * 4 + 1] = Math.floor(scaled);
		data[k * 4 + 2] = Math.round((scaled % 1) * 255);
	}
	return data;
}

export function strobeClock({
	text,
	values,
	frameRate,
}: {
	text: string;
	values: readonly (number | undefined)[];
	frameRate: number;
}) {
	if (!Number.isFinite(frameRate) || frameRate <= 0)
		throw new Error("Invalid flash frame rate.");
	const tracks = readSeekTracks({ text, counts: [35, 35] });
	const [speed = 1, light = 1] = values;
	return ({ seconds }: { seconds: number }) => {
		// The exposure component reads the last frame's property before the curves update.
		const previous = Math.max(0, seconds - 1 / frameRate);
		const [exposure] = tracks({ progress: (previous * speed) % 1 });
		const [, curve] = tracks({ progress: (seconds * speed) % 1 });
		return { progress: exposure * light, intensity: curve / 100 };
	};
}

export function openStrobeSession({
	text,
	values,
	frameRate,
	width,
	height,
	signal,
	fragment,
}: {
	text: string;
	values: readonly (number | undefined)[];
	frameRate: number;
	width: number;
	height: number;
	signal: AbortSignal;
	fragment: Buffer;
}) {
	const clock = strobeClock({ text, values, frameRate });
	const lut = lumaTexture({ text });
	const body = fragment
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/varying\s+highp\s+vec2\s+uv0\s*;/, "")
		.replace(/\bintensityY\b/g, "intensity")
		.replace(
			/texture2D\(inputImageTexture, uv0\)/g,
			"expose(inputImageTexture,vUv)"
		);
	const source = `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform float progress;
#define texture2D texture
#define gl_FragColor pixel
vec4 expose(sampler2D image, vec2 uv){
 vec4 value=texture(image,uv);
 vec3 exposed=pow(pow(value.rgb,vec3(2.2))*exp2(progress),vec3(1./(2.2*1.02)));
 return vec4(roundEven(min(exposed,vec3(1.))*255.)/255., value.a);
}
${body}`;
	return openMaterialSession({
		width,
		height,
		signal,
		clock,
		pixels: [lut, new Uint8Array(4)],
		material: {
			source,
			uniforms: { intensityR: 0.01 },
			direct: true,
			screenQuad: true,
			textures: [
				{ name: "lutY", width: lut.length / 4, height: 1 },
				{ name: "lutR", width: 1, height: 1 },
			],
		},
	});
}
