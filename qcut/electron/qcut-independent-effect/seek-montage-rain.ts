import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import {
	openLayerSession,
	type LayerSession,
	layerSpeed,
} from "./layer-session.js";

function rainTime({ seconds, speed }: { seconds: number; speed?: number }) {
	return (Math.round(seconds * 1e6) / 1e6) * layerSpeed({ speed });
}

export function rainFrame({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	const frame = Math.floor(rainTime({ seconds, speed }) * 60);
	// The decoder primes the first cycle only. Quantize before wrapping to preserve exact ticks.
	return frame < 240 ? Math.max(0, frame - 1) : frame % 240;
}
export function rainGraph({
	width,
	height,
	values,
	stages: [x, y, drop, fxaa],
}: Pick<LayerSession, "width" | "height" | "values"> & {
	stages: readonly Buffer[];
}) {
	const [
		size = 0,
		texture = 1,
		blur = 0,
		speed,
		noise = 1,
		intensity = 0,
		range = 0,
	] = values;

	const graph = layerGraph({ width, height });
	const u_ScreenParams = [width, height, 1 / width, 1 / height];
	const gain = ({ seconds, duration }: FrameTime) =>
		Math.max(
			0,
			Math.min(
				1,
				(Math.max(3, duration) - Math.round(seconds * 1e6) / 1e6) / 0.3
			)
		);
	const plan = { graph, width, height, layer: 0, x, y };
	const smooth = gaussianPass({
		...plan,
		strength: intensity * 100,
		maximum: intensity * 100,
	});
	const soft = gaussianPass({
		...plan,
		strength: (f) => blur * 30 * gain(f),
		maximum: blur * 30,
	});
	const wet = graph.stage({
		source: fragment({ bytes: drop }),
		inputs: { _MainTex: -2, inputTexture: smooth },
		uniforms: { sizeIntensity: 1 + 0.5 * size, u_ScreenParams },
	});
	const layer = graph.stage({
		vertex: topDownQuad,
		source: fragment({
			bytes: fxaa,
			replace: { u_time: "qClock.x", u_effectIntensity: "qClock.y" },
		}),
		inputs: {
			inputTexture: wet,
			oriTexture: soft,
			printTexture: -1,
			u_albedoTexture: 0,
		},
		uniforms: {
			u_ScreenParams,
			noiseIntensity: noise,
			textureIntensity: texture,
			rangeIntensity: 1 - range,
			u_feather: 0.2,
		},
		clock: (f) => [rainTime({ seconds: f.seconds, speed }), gain(f)],
	});
	graph.stage(sourceOverStage({ layer, flipRenderedY: true }));
	return graph;
}
export function openRain(session: LayerSession) {
	const {
		values: [, , , speed],
	} = session;
	const graph = rainGraph({ ...session, stages: materialStages(session) });
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "Prints.png", rounding: "floor" },
		video: ({ seconds }) => [rainFrame({ seconds, speed })],
		timing: { duration: 4, speed },
	});
}
