// @vitest-environment node
import { expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	filmGrain,
	grainTime,
} from "../qcut-independent-effect/layer-grain.js";

it("retains grain phase at three seconds, across seeks and at the end of a long shot", () => {
	const plan = { width: 320, height: 180 };
	const graph = layerGraph(plan);
	const bytes = Buffer.from(
		"uniform float u_seed; void main(){gl_FragColor=vec4(u_seed);}"
	);
	filmGrain({
		...plan,
		graph,
		bytes,
		scale: 0.2,
		intensity: 0.01,
		channelGain: 0.5,
		combine: 3,
	});
	expect(graph.passes[0].uniforms).toMatchObject({
		factor1: [1414 / 1000, 0.18, 0.42],
		u_combine: 3,
		u_intensityR: 0.5,
		u_intensityG: 0.5,
		u_intensityB: 0.5,
	});
	const seed = ({ seconds }: { seconds: number }) =>
		graph.timing({ seconds, time: seconds % 3, duration: 120 }).readFloatLE();
	expect(seed({ seconds: 3 })).toBe(Math.fround(0.3));
	expect(seed({ seconds: 2729 / 24 })).toBe(11.370833396911621);
	expect(seed({ seconds: 1 / 24 })).toBe(Math.fround(0.0041667));
	expect(grainTime({ seconds: 77 / 24 })).toBe(3.208333);
});
