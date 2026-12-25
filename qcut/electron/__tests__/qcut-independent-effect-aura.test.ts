// @vitest-environment node
import { describe, it, expect } from "vitest";
import { auraGraph } from "../qcut-independent-effect/aura-graph.js";

function options() {
	return {
		width: 480,
		height: 640,
		maskWidth: 128,
		maskHeight: 176,
		noiseWidth: 125,
		noiseHeight: 125,
		values: [undefined] as (number | undefined)[],
		script: Buffer.from(
			'inputImageTextureLast solverTex setFloat("range", 7 * intensity)'
		),
		shaders: [
			Buffer.from(
				"uniform sampler2D bgMask,inputImageTextureLast;void main(){gl_FragColor=texture2D(inputImageTextureLast,vUv);}"
			),
			Buffer.from(
				"uniform sampler2D noiseTex,sourceTex1;uniform int imageWidth;uniform int imageHeight;uniform float uTime;void main(){gl_FragColor=texture2D(sourceTex1,vUv);}"
			),
			Buffer.from(
				"uniform sampler2D solverTex,bgMask;void main(){gl_FragColor=texture2D(solverTex,vUv);}"
			),
		],
	};
}
describe("portrait aura feedback", () => {
	it("tracks the composite and two half-size images on separate frames", () => {
		const graph = auraGraph(options());
		const [motion, solver, energy, flow, output] = graph.passes;
		expect(graph.history.map((entry) => entry.source)).toEqual([5, 3, 4]);
		expect(motion.history?.inputImageTextureLast).toEqual({ cache: 0, age: 1 });
		expect(solver.history).toEqual({
			sourceTex1: { cache: 1, age: 1 },
			solverTex: { cache: 2, age: 1 },
		});
		expect([energy.width, energy.height, flow.width, flow.height]).toEqual([
			240, 320, 240, 320,
		]);
		expect([motion.width, motion.height, solver.width, solver.height]).toEqual([
			360, 640, 360, 640,
		]);
		expect([
			motion.inputs.bgMask,
			output.inputs.bgMask,
			solver.inputs.noiseTex,
		]).toEqual([-1, -1, -2]);
		expect(solver.source).toContain("imageWidth=240");
		expect(solver.source).toContain("imageHeight=320");
	});
	it("repeats both cold and warm frames without changing predecessors and resets on seek", () => {
		const graph = auraGraph(options());
		const solverOffset = graph.passes[1].clockSlot * 32;
		const draw = (change: number, seconds: number) =>
			graph.historyTiming({ change, seconds, duration: 4 });
		const cold = draw(0, 0);
		expect(cold.readFloatLE(solverOffset + 4)).toBe(0);
		expect(cold.readFloatLE(solverOffset + 8)).toBe(3.5);
		expect(draw(1, 0)).toEqual(cold);
		const next = draw(2, 1 / 24);
		expect(next.readFloatLE(solverOffset)).toBe(Math.fround(0.041667));
		expect(next.readFloatLE(solverOffset + 4)).toBe(1);
		expect(draw(1, 1 / 24)).toEqual(next);
		expect(draw(0, 0)).toEqual(cold);
	});
	it("keeps both intensity limits and rejects invalid material", () => {
		const template = options();
		for (const intensity of [0, 1]) {
			const graph = auraGraph({ ...template, values: [intensity] });
			const frame = graph.historyTiming({
				change: 2,
				seconds: 0.5,
				duration: 1,
			});
			expect(frame.readFloatLE(graph.passes[1].clockSlot * 32 + 8)).toBe(
				7 * intensity
			);
		}
		for (const broken of [
			{ values: [Number.NaN] },
			{ maskWidth: 0 },
			{ noiseHeight: 1.5 },
			{ script: Buffer.alloc(0) },
			{ shaders: template.shaders.slice(1) },
		]) {
			expect(() => auraGraph({ ...template, ...broken })).toThrow();
		}
	});
});
