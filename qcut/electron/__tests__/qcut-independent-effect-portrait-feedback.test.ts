// @vitest-environment node
import { describe, it, expect } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { withFeedback } from "../qcut-independent-effect/portrait-feedback.js";
import { phantomBuffer } from "../qcut-independent-effect/portrait-phantom.js";

describe("portrait feedback", () => {
	it("keeps identical frames, advances once, and clears state after a seek", () => {
		const graph = layerGraph({ width: 480, height: 640 });
		const src = graph.stage({
			source: "",
			inputs: {},
			uniforms: {},
			clock: ({ time }) => [time],
		});
		const { historyTiming } = withFeedback({
			graph,
			history: [{ source: src, depth: 1, stride: 1 }],
		});
		const frames = [0, 2, 1, 2, 1, 0, 1, 2].map((change) => {
			const buf = historyTiming({ seconds: 0, duration: 10, change });
			return buf.readFloatLE(graph.passes[0].clockSlot * 32);
		});
		expect(frames).toEqual([0, 1, 1, 2, 2, 0, 0, 1]);
	});
	it("delays both echoes until a complete previous exposure is available", () => {
		const { stride, read } = phantomBuffer({ speed: 1 });
		expect(stride).toBe(1);
		expect([0, 1, 2, 3].map((time) => read({ time })[0])).toEqual([0, 1, 2, 2]);
	});
	it("keeps the old exposure between low speed camera swaps", () => {
		const { stride, read } = phantomBuffer({ speed: 0.35 });
		expect(stride).toBe(3);
		expect(Array.from({ length: 12 }, (_, time) => read({ time })[0])).toEqual([
			0, 0, 1, 1, 1, 2, 3, 3, 2, 3, 3, 2,
		]);
		expect(phantomBuffer({ speed: 0 }).stride).toBe(5);
	});
	it.each([
		-1,
		1.01,
		Number.NaN,
		Number.POSITIVE_INFINITY,
	])("rejects an invalid phase rate of %s", (speed) => {
		expect(() => phantomBuffer({ speed })).toThrow(RangeError);
	});
});
