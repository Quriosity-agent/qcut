// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	tapeClock,
	analogTapeGraph,
} from "../qcut-independent-effect/face-analog-tape.js";
import {
	grainSettings,
	colorGrainGraph,
} from "../qcut-independent-effect/seek-analog.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

const hd = { width: 1080, height: 1920, frameRate: 24 };
const buffers = Array.from({ length: 15 }, () => Buffer.from("void main(){}"));
describe("analog camera materials", () => {
	it("uses the packaged spread when the blur slider is absent", () => {
		const implicit = grainSettings({ values: [] });
		expect(implicit.spread).toEqual([1.7, 1.6]);
		expect(implicit.edge).toBe(360);
		const min = grainSettings({ values: [0, 0, 0, 0, 0, 0, 0] });
		expect(min).toMatchObject({
			edge: 720,
			strength: 0,
			filter: 0,
			intensity: 0,
			noise: 0,
			spread: [0, 0],
		});
		expect(min.time({ seconds: 8 })).toBe(0);
	});
	it("holds the noise texture between animation steps and repeats every ten seconds", () => {
		const { time } = grainSettings({ values: [0.5, 0.15] });
		expect(time({ seconds: 0.1 })).toBe(0);
		expect(time({ seconds: 0.13 })).toBeCloseTo(1 / 9.001, 8);
		expect(time({ seconds: 10.13 })).toBe(time({ seconds: 0.13 }));
	});
	it("uses a square grain target independently of an odd viewport", () => {
		const dims = { width: 481, height: 641 };
		const graph = layerGraph(dims);
		colorGrainGraph({
			...dims,
			graph,
			values: [0.5, 0.15, 0.6],
			coverage: 0,
			shaders: buffers.slice(0, 8),
		});
		expect(graph.passes[0]).toMatchObject({ width: 240, height: 320 });
		expect(graph.passes[2].inputs).toMatchObject({
			myfilter: -2,
			faceTexture: 0,
		});
		expect(graph.passes[3]).toMatchObject({ width: 211, height: 211 });
	});
	it("reproduces the tape raster size across repeated previews, seeks and independent sessions", () => {
		const clock = tapeClock({ ...hd, size: 0.1 });
		const frame = (index: number) => clock({ seconds: index / 24 }).slice(6);
		expect([frame(0), frame(3), frame(1), frame(2), frame(0)]).toEqual([
			[915, 1627],
			[894, 1590],
			[909, 1616],
			[881, 1567],
			[915, 1627],
		]);
		expect(clock({ seconds: 0 })[0]).toBe(0.2);
		expect(clock({ seconds: 1 / 24 })[0]).toBe(0.241667);
		expect(tapeClock({ ...hd, size: 0.1 })({ seconds: 600 })).toEqual(
			clock({ seconds: 600 })
		);
	});
	it("keeps tiny tape targets non-empty and handles explicit zero separately", () => {
		expect(
			tapeClock({ ...hd, width: 1, height: 2 })({ seconds: 2 }).slice(6)
		).toEqual([1, 1]);
		expect(tapeClock({ ...hd, size: 0 })({ seconds: 0 }).slice(6)).toEqual([
			1079, 1919,
		]);
		expect(tapeClock(hd)({ seconds: 0 }).slice(6)).toEqual([385, 685]);
	});
	it("uses delay for the weight decay and strength for the quarter-resolution gain", () => {
		const graph = layerGraph(hd);
		analogTapeGraph({
			...hd,
			graph,
			values: [0, 0, 0, 0, 0, 0],
			coverage: 0,
			shaders: buffers,
		});
		const passes = graph.passes;
		expect(passes).toHaveLength(17);
		expect(passes.slice(0, 2).every((p) => p.clockSize)).toBe(true);
		expect(passes[7].uniforms.uniAlpha).toBe(0);
		expect(passes[9].uniforms).toMatchObject({ u_Delay: 0.8, u_Strength: 1 });
		expect(passes[13]).toMatchObject({
			width: 270,
			height: 480,
			uniforms: { u_Delay: 0.5, u_Strength: 1.5 },
		});
		expect(passes[14].uniforms.u_Strength).toBe(4);
		expect(passes[15].uniforms.u_EdgeStrength).toBe(0);
		expect(passes[16].inputs).toEqual({
			u_InputTex0: 8,
			u_InputTex1: 16,
			u_MaskTex: 0,
			oriTex: 8,
		});
	});
});
