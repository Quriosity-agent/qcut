// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	betamaxCapture,
	betamaxControls,
	betamaxGraph,
	betamaxIndex,
} from "../qcut-independent-effect/portrait-betamax.js";
import { PORTRAIT_BETAMAX } from "../qcut-independent-effect/portrait-betamax-presets.js";

const size = { width: 480, height: 640 };
const [profile] = PORTRAIT_BETAMAX;
const [clip] = profile.clips;
const shaders = Array.from({ length: 10 }, () => Buffer.from("void main(){}"));
const camera = {
	...size,
	clip,
	shaders,
	values: [0.7, 0.65, 0.25, 0.4, 0.55, 0.6],
};

describe("betamax sampling", () => {
	it("rounds both resize operations before truncating the three texture sizes", () => {
		expect(betamaxControls(camera)).toMatchObject({
			luma: { width: 492, height: 549 },
			chroma: { width: 181, height: 536 },
			target: { width: 382, height: 438 },
		});
		expect(betamaxControls({ ...size, values: [1, 1] })).toMatchObject({
			luma: { width: 499, height: 500 },
			chroma: { width: 20, height: 480 },
			target: { width: 330, height: 330 },
		});
		expect(betamaxControls({ ...size, values: [] }).chroma.width).toBe(249);
	});
	it("keeps small inputs full-size and clamps a very long chroma axis", () => {
		const tiny = { width: 3, height: 2 };
		expect(betamaxControls({ ...tiny, values: [1, 1] })).toMatchObject({
			luma: tiny,
			chroma: tiny,
		});
		expect(
			betamaxControls({ width: 4000, height: 720, values: [1, 1] }).chroma.width
		).toBe(40);
	});
	it("starts a fresh field after a discontinuity and otherwise honors 33 ms holds", () => {
		expect(betamaxCapture({ time: 0, seconds: 0.25 })).toBe(true);
		expect(betamaxCapture({ time: 1, seconds: 0.25 })).toBe(false);
		expect(betamaxCapture({ time: 2, seconds: 0.5 })).toBe(false);
		expect(betamaxCapture({ time: 3, seconds: 0.75 })).toBe(true);
	});
	it("primes the noise footage and wraps within the pinned clip", () => {
		expect(clip).toMatchObject({
			width: 600,
			height: 600,
			fps: 15,
			frames: 90,
		});
		expect(betamaxIndex({ seconds: 0, clip })).toBe(2);
		expect(betamaxIndex({ seconds: 0.25, clip })).toBe(5);
		expect(betamaxIndex({ seconds: 5.8, clip })).toBe(0);
	});
	it("keeps the field cache upstream of the grade and clocked wave", () => {
		const graph = betamaxGraph(camera);
		expect(graph.history).toEqual([{ source: 1, depth: 1, stride: 1 }]);
		expect(graph.passes[0].history).toEqual({ previous: { cache: 0, age: 1 } });
		expect(graph.passes[5].inputs).toMatchObject({
			skinSegTex: -1,
			_MainTex: -5,
		});
		expect(graph.passes[5].uniforms.filterIntensity).toBe(0.7);
		expect(graph.passes[5].uniforms.sizeIntensity).toBe(1.2);
		expect(graph.passes.at(-1)?.inputs.original).toBe(0);
		expect(() => betamaxGraph({ ...camera, shaders: [] })).toThrow(
			/Incomplete/
		);
	});
});
