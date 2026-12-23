// @vitest-environment node
import { describe, expect, it } from "vitest";
import { surfacePasses } from "../qcut-independent-effect/seek-surface.js";

const shaders = Array.from({ length: 6 }, (_, index) =>
	Buffer.from(`uniform float stage${index};`)
);
const defaults = { shaders, width: 1920, height: 1080, values: [] };

describe("surface blur", () => {
	it("fans out the shared low pass before recombining edges over the input", () => {
		const passes = surfacePasses(defaults);
		expect(passes.map(({ inputs }) => inputs)).toEqual([
			{ inputImageTexture: 0 },
			{ inputImageTexture: 1 },
			{ inputImageTexture: 2 },
			{ inputImageTexture: 3 },
			{ inputImageTexture: 4, firstBlurTexture: 3 },
			{ inputImageTexture: 4, firstBlurTexture: 3 },
			{ inputImageTexture: 1, inputImageTexture1: 6, oriImageTexture: 5 },
			{ original: 0, rendered: 7 },
		]);
		for (const [i, slot] of [0, 1, 2, 3, 4, 4, 5].entries())
			expect(passes[i].source).toContain(`stage${slot};`);
		for (const stage of passes) {
			expect(stage.width).toBeUndefined();
			expect(stage.height).toBeUndefined();
		}
	});

	it.each([
		{ width: 1080, height: 1920, w: 720, h: 1280 },
		{ width: 1920, height: 1080, w: 1280, h: 720 },
		{ width: 1001, height: 500, w: 1441.44, h: 720 },
		{ width: 820, height: 820, w: 720, h: 720 },
	])("retains independent sampling grids for $width × $height", ({
		width,
		height,
		w,
		h,
	}) => {
		const graph = surfacePasses({ ...defaults, width, height });
		expect(graph[0].uniforms.inputWidth).toBeCloseTo(w, 6);
		expect(graph[0].uniforms.inputHeight).toBeCloseTo(h, 6);
		for (const index of [1, 2, 3, 5])
			expect(graph[index].uniforms).toMatchObject({
				imageWidth: Math.trunc(w),
				imageHeight: Math.trunc(h),
			});
		expect(graph[4].uniforms).toMatchObject({
			imageWidth: 720,
			imageHeight: 1280,
		});
	});

	it("keeps omitted controls separate from explicit zeroes", () => {
		const graph = surfacePasses(defaults);
		expect(graph[0].uniforms.radius).toBeCloseTo(4.0005);
		expect(graph[1].uniforms).toMatchObject({ blurRadius: 1, blurStep: 0.7 });
		expect(graph[3].uniforms).toMatchObject({ blurRadius: 2, blurStep: 0.7 });
		expect(graph[4].uniforms.sharpness).toBe(2.5);
		expect(graph[5].uniforms.sharpness).toBe(5);
		const zero = surfacePasses({ ...defaults, values: [0, 0] });
		expect(zero[0].uniforms).toMatchObject({ radius: 0.001, T: 25 });
		expect(zero[4].uniforms.sharpness).toBe(0);
		expect(zero[5].uniforms.sharpness).toBe(5);
		expect(Object.values(zero[6].uniforms)).toEqual([0, 0, 0, 0, 0, 0]);
	});

	it("uses separate radius and detail controls at non-default values", () => {
		const graph = surfacePasses({ ...defaults, values: [0.72, 0.34] });
		expect(graph[0].uniforms.radius).toBeCloseTo(5.76028, 6);
		expect(graph[0].uniforms.T).toBe(25);
		expect(graph[4].uniforms.blurStep).toEqual([1.4 * 0.34, 0]);
		expect(graph[4].uniforms.sharpness).toBeCloseTo(1.7);
		expect(graph[6].uniforms.strengthW).toBeCloseTo(10 * Math.sqrt(0.67));
		const maximum = surfacePasses({ ...defaults, values: [1, 1] });
		expect(maximum[0].uniforms.radius).toBe(8);
		expect(maximum[6].uniforms).toEqual({
			strengthW: 10,
			strengthB: 10,
			alphaB: 2.5,
			widthB: 0.7,
			alphaW: 5,
			widthW: 1,
		});
	});

	it.each([NaN, Infinity, -0.01, 1.01])("rejects invalid input %s", (value) => {
		for (const values of [[value], [undefined, value]])
			expect(() => surfacePasses({ ...defaults, values })).toThrow(RangeError);
		expect(() => surfacePasses({ ...defaults, width: value })).toThrow(
			RangeError
		);
	});

	it("rejects incomplete material and empty sampling grids", () => {
		expect(() =>
			surfacePasses({ ...defaults, shaders: shaders.slice(1) })
		).toThrow(/six surface blur shaders/);
		expect(() => surfacePasses({ ...defaults, height: 0 })).toThrow(RangeError);
	});
});
