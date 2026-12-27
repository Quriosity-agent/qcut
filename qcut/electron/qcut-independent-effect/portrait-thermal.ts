import { withFeedback } from "./portrait-feedback.js";
import { heldTrail, trailSize } from "./portrait-held-trail.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Thermal {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	gradient: boolean;
}

const weights = [0.05, 0.06, 0.07, 0.08, 0.09, 0.11, 0.12, 0.13, 0.14];
export function portraitThermalGraph({
	width,
	height,
	values,
	shaders,
	script,
	gradient,
}: Thermal) {
	const [alpha = 1, how = 0.8011000156402588] = values;
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		![alpha, how].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
		shaders.length !== 6 ||
		!script.toString("utf8").includes("self.frameNum = 2")
	)
		throw new RangeError("Invalid thermal portrait inputs.");
	const graph = layerGraph({ width, height });
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const colors = graph.stage({
		...trailSize,
		source: fragment({ bytes: shaders[1] }),
		inputs: {
			inputImageTexture: 0,
			mattingImageTexture: -1,
			...(gradient ? { colTexture: -3 } : {}),
		},
		uniforms: gradient
			? {}
			: {
					u_AlbedoColor1: [210 / 255, 63 / 255, 53 / 255, 1],
					u_AlbedoColor2: [248 / 255, 227 / 255, 182 / 255, 1],
					u_AlbedoColor3: [83 / 255, 195 / 255, 97 / 255, 1],
				},
	});
	const { blurred, history } = heldTrail({
		graph,
		colors,
		capture: quarter,
		materials: [shaders[0], shaders[4], shaders[2], shaders[3]],
		weights,
		current: 0.15,
		blurStep: 5,
	});
	const output = fragment({ bytes: shaders[5] })
		.replace("varying float mysinTime;", "#define mysinTime qClock.x")
		.replace("varying float mycosTime;", "#define mycosTime qClock.y");
	graph.stage({
		inputs: {
			tuoweiTexture: blurred,
			oriTexture: 0,
			maskTexture: -1,
			filiterTexture: -2,
		},
		uniforms: {
			alpha,
			how,
			light: gradient ? 1.5 : 1.6,
			width: 0.3,
			height: 1,
		},
		source: output,
		clock: ({ seconds }) => [Math.sin(-seconds), Math.cos(seconds)],
	});
	return withFeedback({ graph, history });
}
