import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function glowBlur({
	graph,
	session,
	mask,
	x,
	y,
	input,
	radius,
	threshold,
}: {
	graph: LayerGraph;
	session: { width: number; height: number };
	mask: Buffer;
	x: Buffer;
	y: Buffer;
	input: number;
	radius: number;
	threshold: (frame: FrameTime) => number;
}) {
	const width = Math.min(240, session.width);
	const height =
		session.width <= 240
			? session.height
			: Math.max(1, Math.floor((session.height / session.width) * width));
	const size = (radius * 240) / 360;
	let layer = graph.stage({
		width,
		height,
		source: fragment({ bytes: mask, replace: { u_Threshold: "qClock.x" } }),
		inputs: { u_InputTexture: input },
		uniforms: { u_GlowChannels: 0, u_Delta: 0.075 },
		clock: (f) => [threshold(f)],
	});
	// The glow cameras use mirrored sampler wrap in addition to the material edge flag.
	for (const bytes of [x, y]) {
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
				u_Radius: size,
				u_MaxRadius: 15,
				u_Sigma: 2 * (size / 2.4) ** 2,
				u_edgeMode: 1,
			},
		});
	}
	return layer;
}
