import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface GlowQuality {
	width: number;
	horizontal: number;
	maximumRadius: number;
}
export function glowBlur({
	quality = { width: 240, horizontal: 1, maximumRadius: 15 },
	graph,
	session,
	mask,
	x,
	y,
	input,
	radius,
	threshold,
}: {
	quality?: GlowQuality;
	graph: LayerGraph;
	session: { width: number; height: number };
	mask: Buffer;
	x: Buffer;
	y: Buffer;
	input: number;
	radius: number;
	threshold: (frame: FrameTime) => number;
}) {
	const width = Math.min(quality.width, session.width);
	const height =
		session.width <= quality.width
			? session.height
			: Math.max(1, Math.floor((session.height / session.width) * width));
	const size = (radius * quality.width) / 360;
	let layer = graph.stage({
		width,
		height,
		source: fragment({ bytes: mask, replace: { u_Threshold: "qClock.x" } }),
		inputs: { u_InputTexture: input },
		uniforms: { u_GlowChannels: 0, u_Delta: 0.075 },
		clock: (f) => [threshold(f)],
	});
	// The glow cameras use mirrored sampler wrap in addition to the material edge flag.
	for (const [bytes, radius] of [
		[x, size * quality.horizontal],
		[y, size],
	] as const) {
		layer = graph.stage({
			width,
			height,
			source: fragment({ bytes }).replace(
				/texture2D\(u_InputTexture, (\w+)\)/g,
				"texture2D(u_InputTexture, 1.-abs(mod($1,2.)-1.))"
			),
			inputs: { u_InputTexture: layer },
			uniforms: {
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				u_Radius: radius,
				u_MaxRadius: quality.maximumRadius,
				u_Sigma: 2 * (size / 2.4) ** 2,
				u_edgeMode: 1,
			},
		});
	}
	return layer;
}
type Channel = (frame: FrameTime) => number;
export function bloom({
	graph,
	session,
	stages: [mask, x, y, blend],
	input,
	radius,
	threshold,
	intensity,
	quality,
}: {
	graph: LayerGraph;
	session: { width: number; height: number };
	stages: readonly Buffer[];
	quality?: GlowQuality;
	input: number;
	radius: number;
	threshold: Channel;
	intensity: Channel;
}) {
	const layer = glowBlur({
		quality,
		graph,
		session,
		mask,
		x,
		y,
		input,
		radius,
		threshold,
	});
	return graph.stage({
		source: fragment({
			bytes: blend,
			replace: { u_Threshold: "qClock.x", u_Intensity: "qClock.y" },
		}),
		inputs: { u_InputTexture: input, u_BlurTexture: layer },
		uniforms: {
			u_GlowChannels: 0,
			u_ShowMode: 2,
			u_ColorA: [0, 0, 0],
			u_ColorB: [1, 1, 1],
			u_Combine: 1,
		},
		clock: (f) => [threshold(f), intensity(f)],
	});
}
