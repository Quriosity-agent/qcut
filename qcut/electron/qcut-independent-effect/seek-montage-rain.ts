import { refractDrops } from "./seek-rain-refraction.js";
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

// FXAA compares two second derivatives. Reassociating the center tap can
// swap the chosen edge and move the refraction sample across a highlight.
function fusedEdge({ axis }: { axis: string }) {
	const taps: string[] = [];
	const shape = axis.replace(
		/abs\(\(-2\.0\) \* (\w+) \+ (\w+|\(\w+ \+ \w+\))\)/g,
		(_tap, value: string, pair: string) => {
			taps.push(`abs(fma(-2.,${value},${pair}))`);
			return "tap";
		}
	);
	if (shape !== "((tap * 2.0 + tap) + tap)")
		throw new Error("Invalid rain FXAA derivative.");
	const [center, left, right] = taps;
	return `(fma(${center},2.,${left})+${right})`;
}
export function rainEdges({ source }: { source: string }) {
	const pattern = /(bool \w+ = )(\(\(abs\(\(-2\.0\)[^;\n]+?) >= ([^;\n]+);/;
	const match = pattern.exec(source);
	if (!match) throw new Error("Missing rain FXAA edge directions.");
	const [, declaration, horizontal, vertical] = match;
	return source.replace(
		pattern,
		`${declaration}${fusedEdge({ axis: horizontal })} >= ${fusedEdge({ axis: vertical })};`
	);
}
export function rainGraph({
	width,
	height,
	values,
	stages,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	stages: readonly Buffer[];
}) {
	const [x, y] = stages;
	const fxaa = stages.at(-1);
	if (stages.length < 3 || !fxaa) throw new Error("Missing rain materials.");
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
	const wet = refractDrops({
		graph,
		layer: smooth,
		size,
		screen: u_ScreenParams,
	});
	const layer = graph.stage({
		vertex: topDownQuad,
		source: rainEdges({
			source: fragment({
				bytes: fxaa,
				replace: { u_time: "qClock.x", u_effectIntensity: "qClock.y" },
			}),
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
