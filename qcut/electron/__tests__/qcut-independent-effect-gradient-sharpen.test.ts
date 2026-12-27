// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	faceGradientGraph,
	gradientMotion,
} from "../qcut-independent-effect/face-gradient.js";
import {
	sharpFlashMotion,
	sharpFlashRate,
} from "../qcut-independent-effect/face-sharp-flash.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { edgeSharpen } from "../qcut-independent-effect/seek-edge-pass.js";

const size = { width: 480, height: 640 };
const at = { time: 0.25, seconds: 0.25, duration: 2 };
const shader = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
describe("gradient displacement timing", () => {
	it("uses independent displacement and glow defaults until a rate is supplied", () => {
		const missing = gradientMotion({ values: [] })(at);
		expect(missing[0]).toBe(64);
		expect(missing[1]).toBeCloseTo(2.276836, 5);
		expect(missing[2]).toBeCloseTo(0.364206, 5);
		const panel = gradientMotion({ values: [0.7, 0.3, 0.3, 0.33] })(at);
		expect(panel[1]).toBeCloseTo(1.593786, 5);
		expect(panel[2]).toBeCloseTo(0.27322, 5);
	});
	it("freezes at zero rate, caps taps and respects the actual clip duration", () => {
		const freeze = gradientMotion({ values: [1, 0.3, 0.6, 0] });
		expect(freeze({ ...at, seconds: 20, duration: 20 })).toEqual([
			64, 2.5, 0.6,
		]);
		const slow = gradientMotion({ values: [1, 0.3, 1, 0.01] });
		expect(slow({ ...at, seconds: 10, duration: 10 })[2]).toBeCloseTo(0.5, 5);
		const fast = gradientMotion({ values: [1, 0.3, 1, 1] });
		expect(fast({ ...at, seconds: 5, duration: 10 })[2]).toBeCloseTo(0, 5);
		expect(fast({ ...at, seconds: 5, duration: 20 })[2]).toBeCloseTo(0.5, 4);
		expect(fast(at)[2]).toBeCloseTo(0.8214, 5);
	});
	it("keeps the gradient on a short-side target and runs the glow at half size", () => {
		const graph = layerGraph(size);
		faceGradientGraph({
			...size,
			graph,
			coverage: 0,
			values: [1, 0.3],
			shaders: Array.from({ length: 7 }, () => shader),
		});
		expect(graph.passes.map((p) => p.width ?? size.width)).toEqual([
			480, 180, 180, 480, 480, 240, 240, 240, 240, 480,
		]);
		expect(graph.passes[1].uniforms.u_Strength).toBeCloseTo(38.4);
		expect(graph.passes[3].uniforms.u_YScale).toBe(0.32);
		expect(() =>
			faceGradientGraph({
				...size,
				graph,
				coverage: 0,
				values: [],
				shaders: [],
			})
		).toThrow("Invalid gradient mask");
	});
});

describe("tracked sharp flash", () => {
	it("preserves both speed breakpoints and the uninitialized material rate", () => {
		expect(sharpFlashRate({})).toBe(1);
		for (const [speed, expected] of [
			[0, 0],
			[0.1, 0.344353],
			[0.33, 1.136364],
			[0.4, 1.492537],
			[0.5, 1.746937],
			[0.75, 2.373468],
			[1, 3],
		]) {
			expect(sharpFlashRate({ speed })).toBeCloseTo(expected, 5);
		}
		expect(() => sharpFlashRate({ speed: NaN })).toThrow(RangeError);
		expect(() =>
			sharpFlashMotion({ ...size, scripts: [], values: [] })
		).toThrow("Missing flash animation");
	});
	it("can sharpen a mask with a shorter edge kernel without changing the unmasked pass", () => {
		for (const masked of [true, false]) {
			const graph = layerGraph(size);
			const last = edgeSharpen({
				...size,
				graph,
				materials: [shader, shader, shader],
				layer: 0,
				samples: 16,
				quantity: 4.2,
				...(masked ? { faceMask: -1, edgeSamples: 16 } : {}),
			});
			expect(last).toBe(6);
			expect(graph.passes[1].uniforms.GLOWSAMPLE).toBe(masked ? 16 : 30);
			expect(graph.passes[3].uniforms.GLOWSAMPLE).toBe(16);
			expect(graph.passes[5].inputs.faceTex).toBe(masked ? -1 : undefined);
		}
	});
});
