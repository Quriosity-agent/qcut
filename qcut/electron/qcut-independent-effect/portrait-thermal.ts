import { layerGraph, layerShader } from "./layer-composition.js";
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
function thermalHistory({ bytes }: { bytes: Buffer }) {
	const uniforms: Record<string, number> = { uniAlphaCurrent: 0.15 };
	const history: Record<string, { cache: number; age: number }> = {
		previous: { cache: 0, age: 1 },
	};
	let source = fragment({ bytes }).replace(
		"void main()",
		"uniform sampler2D previous;\nvoid main()"
	);
	// Each camera freezes after its first even frame. Unfilled cameras keep rendering
	// the preceding frame, and the nine held images rotate every other frame.
	for (const [j, weight] of weights.entries()) {
		const age = weights.length - j;
		uniforms["uniAlpha" + j] = weight;
		history["pass" + j] = { cache: 1, age };
		const odd = age === 1 ? "previous" : "pass" + (j + 1);
		const sample = new RegExp("texture2D\\(pass" + j + ",\\s*uv0\\)");
		if (!sample.test(source))
			throw new Error("Incomplete thermal history shader.");
		source = source.replace(
			sample,
			`(
   qClock.x<0.5 ? vec4(0.) :
   qClock.x<${2 * age - 1}. ? texture(previous,vUv) :
   qClock.y>0.5 ? texture(${odd},vUv) : texture(pass${j},vUv)
  )`
		);
	}
	return { source, uniforms, history };
}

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
	const small = { width: 180, height: 320 };
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const colors = graph.stage({
		...small,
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
	const grab = graph.stage({
		...quarter,
		source: fragment({ bytes: shaders[0] }),
		inputs: { u_albedo: colors },
		uniforms: { randValue: 0 },
	});
	// The stride-two cache samples the previous output before drawing. Delay one frame
	// so the cache holds frames 0,2,... instead of 1,3,... .
	const delayed = graph.stage({
		...quarter,
		source: layerShader({
			body: "uniform sampler2D last;void main(){pixel=texture(last,vUv);}",
		}),
		inputs: {},
		history: { last: { cache: 0, age: 1 } },
		uniforms: {},
	});
	const history = [
		{ source: grab, depth: 1, stride: 1 },
		{ source: delayed, depth: weights.length, stride: 2 },
	];
	let blurred = graph.stage({
		...small,
		inputs: { inputImageTexture: colors },
		...thermalHistory({ bytes: shaders[4] }),
		clock: ({ time }) => [time, time % 2],
	});
	for (const bytes of shaders.slice(2, 4)) {
		blurred = graph.stage({
			...small,
			inputs: { inputImageTexture: blurred },
			source: fragment({ bytes }),
			uniforms: { imageWidth: 720, imageHeight: 1280, blurStep: 5 },
		});
	}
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
	let frame = 0;
	function historyTiming({
		seconds,
		duration,
		change,
	}: {
		seconds: number;
		duration: number;
		change: number;
	}) {
		if (change === 0) frame = 0;
		if (change === 2) frame++;
		return graph.timing({ seconds, duration, time: frame });
	}
	return { ...graph, history, historyTiming };
}
