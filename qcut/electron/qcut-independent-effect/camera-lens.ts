import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function cameraLens({
	graph,
	input,
	lens,
	horizontal,
	vertical,
	screen,
	size,
	brightness,
	strength,
	clock,
	intermediate,
}: {
	graph: LayerGraph;
	input: number;
	lens: Buffer;
	horizontal: Buffer;
	vertical: Buffer;
	screen: number[];
	size: number;
	brightness: number;
	strength: number;
	clock: (f: FrameTime) => number[];
	intermediate?: { width: number; height: number };
}) {
	if (screen.length !== 2 && screen.length !== 4)
		throw new Error("Invalid camera screen.");
	const display: Record<string, number[]> =
		screen.length === 4 ? { u_ScreenParams: screen } : { u_ScreenSize: screen };
	const replace = { u_SizeScale: "qClock.x" };
	const source = fragment({ bytes: lens, replace });
	let layer = input;
	for (const u_Angle of [0, 60, -60]) {
		layer = graph.stage({
			...(u_Angle === 60 ? {} : intermediate),
			source,
			inputs: { u_Albedo: layer },
			uniforms: { u_Size: size, u_Bright: brightness, u_Angle, ...display },
			clock,
		});
	}
	for (const [bytes, u_Angle] of [
		[horizontal, 0],
		[vertical, 90],
	] as const) {
		layer = graph.stage({
			...(u_Angle === 90 ? intermediate : {}),
			source: fragment({ bytes, replace }),
			inputs: { u_InputTex: layer },
			uniforms: {
				u_Angle,
				u_Strength: strength,
				...(screen.length === 4
					? { u_ScreenParams: screen }
					: { u_ScreenSize: [...screen, 0, 0] }),
			},
			clock,
		});
	}
	return layer;
}
