import { dvDetail, firstTemporalDraw } from "./dv-passes.js";
import type { LayerSession } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";

export function fieldPasses({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
}): Stage[] {
	if (shaders.length !== 10)
		throw new Error("Missing interlaced camera materials.");
	const [blur, filter, sharpen, chromatic] = values;
	const [softX, softY, x, y, bloomX, bloomY, wash, grade, tint, fields] =
		shaders;
	const sampled = {
		inputWidth: width,
		inputHeight: height,
		blurSize: blur === undefined ? 3.9 : blur * 0.6,
	};
	const sourceSize = { inputWidth: 720, inputHeight: 1280 };
	const glow = { ...sourceSize, blurSize: (filter ?? 1) * 0.6 };
	const params = screenParams({ width, height });
	return [
		{
			source: fragment({ bytes: softX }),
			inputs: { inputImageTexture: 0 },
			uniforms: sampled,
		},
		{
			source: fragment({ bytes: softY }),
			inputs: { inputImageTexture: 1 },
			uniforms: blur === undefined ? { ...sampled, blurSize: 3.3 } : sampled,
		},
		...dvDetail({
			width,
			height,
			x,
			y,
			input: 2,
			step: sharpen === undefined ? 2 : sharpen * 3,
			sharpness: blur === undefined ? 4 : blur * 4.5,
		}),
		// The highlight gate is fixed at 2.09 for normalized RGB. Its bloom is always black.
		{
			source: fragment({ bytes: bloomX }),
			inputs: { inputImageTexture: 4 },
			uniforms: glow,
		},
		{
			source: fragment({ bytes: bloomY }),
			inputs: { inputImageTexture: 5 },
			uniforms: glow,
		},
		{
			source: fragment({ bytes: wash }).replace(
				"#define uv1 vUv",
				"#define uv1 vec2(vUv.x,1.-vUv.y)"
			),
			inputs: {
				inputImageTexture: 6,
				inputImageTexture2: -2,
				MaskImageTexture: -1,
			},
			uniforms: { intensity: 1.5 },
		},
		{
			source: fragment({ bytes: grade }),
			inputs: { inputImageTexture: 7, inputImageTexture2: -3 },
			uniforms: { uniAlpha1: filter ?? 0.7 },
		},
		{
			source: fragment({ bytes: tint }),
			inputs: { inputImageTexture: 8 },
			uniforms: {
				u_ScreenParams: params,
				gx: chromatic === undefined ? 2 : 4 * chromatic,
			},
		},
		{
			source: fragment({ bytes: fields, replace: { firstIn: "qClock.x" } }),
			inputs: { nowImageTexture: 9 },
			history: { lastImageTexture: { cache: 0, age: 1 } },
			uniforms: { u_ScreenParams: params, scanH: 2.8 },
		},
	];
}

export function openInterlace(session: LayerSession) {
	const first = firstTemporalDraw();
	return openGraphSession({
		...session,
		passes: fieldPasses({ ...session, shaders: materialStages(session) }),
		history: {
			frameRate: session.frameRate,
			captures: [{ source: 9, depth: 1, stride: 1 }],
		},
		clock: (frame) => [first(frame)],
	});
}
