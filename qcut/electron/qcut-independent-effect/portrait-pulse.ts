import { portraitTunnel } from "./portrait-tunnel.js";
import { glitchFlash } from "./portrait-glitch-flash.js";
import { layerAnimation } from "./layer-animation.js";
import { type FrameTime, layerGraph } from "./layer-composition.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { layerElapsed, layerSpeed, trimmedCycle } from "./layer-session.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_PULSES } from "./portrait-pulse-presets.js";

export interface PulseOptions {
	readMask?: () => { bytes: Uint8Array; width: number; height: number };
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	script: Buffer;
	shaders: readonly Buffer[];
	profile: (typeof PORTRAIT_PULSES)[number];
}
function tremor({ width, height, values, script, shaders }: PulseOptions) {
	const [intensity, background, brightness, rate] = values;
	const speed = layerSpeed({ speed: rate });
	const amount = intensity === undefined ? 1 : 10 * intensity;
	const rotation = intensity === undefined ? 1 : 2 * intensity;
	const gain = background === undefined ? 1 : 2 * background;
	const power = brightness === undefined ? 1.4 : 5.88 * brightness;
	const read = layerAnimation({ animation: script });
	const time = ({ seconds }: FrameTime) => ({
		time: layerElapsed({ seconds, speed }) % trimmedCycle,
	});
	const exposure = read({ name: "LumiExposure_77-effect0#exposure#number" });
	const angle = read({ name: "LumiMotionBlur2D_105-effect0#rotate#number" });
	const position = [0, 1].map((axis) =>
		read({ name: "LumiMotionBlur2D_105-effect0#position#vector", axis })
	);
	const graph = layerGraph({ width, height });
	const w = Math.min(240, width);
	const lit = splitChannelGlow({
		plan: { width, height, graph },
		layer: 0,
		materials: shaders,
		brightness: () => power,
		size: { width: w, height: Math.max(1, Math.floor((w * height) / width)) },
		threshold: 0.57,
		spread: 0.07,
		channels: [1, 1.2, 1.4, 1],
		mirror: true,
		dither: 0.2,
	});
	const mask = graph.stage({
		source: fragment({ bytes: shaders[6] }),
		inputs: { mask: -1, contour: 0, u_albedo: 0 },
		uniforms: { outputType: 1, maskAlpha: 0, maskColor: [1, 1, 1] },
	});
	const cutout = graph.place({
		layer: mask,
		edge: "empty",
		pose: {
			x: 539.762 / 1080,
			y: 1 - 270.371 / 1920,
			pivotX: 0.5,
			pivotY: 1 - 270 / 1920,
			angle: -0.106547,
			opacity: 0.4,
		},
	});
	const body = graph.blend({ background: lit, foreground: cutout });
	const flash = flightExposure({
		graph,
		layer: body,
		bytes: shaders[7],
		exposure: (f) => gain * exposure(time(f)),
	});
	graph.place({
		layer: flash,
		edge: "mirror",
		pose: (frame) => {
			const stamp = time(frame);
			return {
				x: 0.5 + (position[0](stamp) - 0.5) * amount,
				y: 0.85937 + (position[1](stamp) - 0.85937) * amount,
				pivotY: 0.859375,
				angle: angle(stamp) * rotation,
			};
		},
	});
	return graph;
}
export function pulseGraph(options: PulseOptions) {
	const { width, height, profile, shaders, values } = options;
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length ||
		values.some((n) => n !== undefined && !(n >= 0 && n <= 1))
	)
		throw new RangeError("Invalid portrait pulse material.");
	if (profile.layout === "tunnel") return portraitTunnel(options);
	return profile.layout === "glitch" ? glitchFlash(options) : tremor(options);
}
