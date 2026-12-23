import { openStrobeSession } from "./seek-strobe.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { readSeekTracks } from "./seek-keyframes.js";
import type { SeekPreset } from "./seek-presets.js";

interface FlashSettings {
	profile: SeekPreset;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	fragment: Buffer;
	text: string;
}

export function flareClock({
	text,
	values,
}: {
	text: string;
	values: FlashSettings["values"];
}) {
	const tracks = readSeekTracks({ text, counts: [24, 174, 181, 155] });
	// Scene values when no adjustment event has been sent differ from slider defaults.
	const [blur = 1, displacement = 0.258, light = 1, speed = 0.33] = values;
	const period =
		0.001 +
		(speed < 0.33 ? 16 - (8 * speed) / 0.33 : 8 - (4 * (speed - 0.33)) / 0.67);
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const [slider, radius, exposure, y] = tracks({
			progress: (seconds % period) / period,
		});
		const fade = Math.min(
			1,
			Math.max(0, (Math.max(3, duration) - seconds) * 2)
		);
		const factor = slider * fade;
		return {
			shift: ((y - 540) / 1080) * factor * (0.3 + displacement),
			exposure: exposure * factor * (0.2 + light),
			radius: radius * factor * (0.3 + blur),
		};
	};
}

function flareShader({ fragment }: { fragment: Buffer }) {
	const shader = fragment
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/varying\s+highp\s+vec2\s+uv0\s*;/, "")
		.replace(/uniform\s+vec2\s+pos\s*;/, "")
		.replace(/\bu_Strength\b/g, "extraClock")
		.replace(/\bexposure\b/g, "intensity");
	return `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform float progress;
#define pos vec2(0.,progress)
#define texture2D texture
#define uv0 vUv
#define gl_FragColor pixel
#define main renderFrame
${shader}
#undef main
void main() {
 renderFrame();
 pixel=clamp(pixel,0.,1.);
 pixel+=texture(u_InputTex,vUv)*(1.-pixel.a);
}`;
}

export async function openFlashSession({
	profile,
	width,
	height,
	frameRate,
	values,
	signal,
	fragment,
	text,
}: FlashSettings) {
	if (profile.kind === "strobe")
		return openStrobeSession({
			text,
			values,
			frameRate,
			width,
			height,
			signal,
			fragment,
		});
	if (profile.kind !== "flare") throw new Error("Unsupported animation.");
	const clock = flareClock({ text, values });
	return openFrameWorker({
		file: await lumiBinary(),
		width,
		height,
		signal,
		pixels: [],
		material: {
			source: flareShader({ fragment }),
			direct: true,
			extraClock: true,
			screenQuad: true,
			uniforms: { u_Angle: 90 },
		},
		prepare: (frame) => {
			const { shift, exposure, radius } = clock(frame);
			const data = Buffer.alloc(12);
			data.writeFloatLE(shift, 0);
			data.writeFloatLE(exposure, 4);
			data.writeFloatLE(radius, 8);
			return data;
		},
	});
}
