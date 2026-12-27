import { layerShader, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export const trailSize = { width: 180, height: 320 };

function heldSamples({
	bytes,
	weights,
	current,
}: {
	bytes: Buffer;
	weights: readonly number[];
	current: number;
}) {
	const uniforms: Record<string, number> = { uniAlphaCurrent: current };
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
			throw new Error("Incomplete portrait history shader.");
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

export function heldTrail({
	graph,
	colors,
	capture,
	materials,
	current,
	weights,
	blurStep,
}: {
	graph: LayerGraph;
	colors: number;
	capture: { width: number; height: number };
	materials: readonly Buffer[];
	current: number;
	weights: readonly number[];
	blurStep: number;
}) {
	if (materials.length !== 4 || weights.length !== 9)
		throw new Error("Incomplete portrait history material.");
	const [grabShader, mixShader, blurX, blurY] = materials;
	const grab = graph.stage({
		...capture,
		source: fragment({ bytes: grabShader }),
		inputs: { u_albedo: colors },
		uniforms: { randValue: 0 },
	});
	// The stride-two cache samples the previous output before drawing. Delay one frame
	// so the cache holds frames 0,2,... instead of 1,3,... .
	const delayed = graph.stage({
		...capture,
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
		...trailSize,
		inputs: { inputImageTexture: colors },
		...heldSamples({ bytes: mixShader, weights, current }),
		clock: ({ time }) => [time, time % 2],
	});
	for (const bytes of [blurX, blurY]) {
		blurred = graph.stage({
			...trailSize,
			inputs: { inputImageTexture: blurred },
			source: fragment({ bytes }),
			uniforms: { imageWidth: 720, imageHeight: 1280, blurStep },
		});
	}
	return { blurred, history };
}
