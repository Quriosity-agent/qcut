// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	blurKernel,
	directionPass,
	gaussianPass,
} from "../qcut-independent-effect/layer-blur.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	countdownTwoTiming,
	countExit,
	filmLayout,
	metalScale,
} from "../qcut-independent-effect/layer-countdown.js";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import { imageIndex } from "../qcut-independent-effect/layer-session.js";
import { fragment } from "../qcut-independent-effect/seek-graph.js";

describe("Lumi countdown passes", () => {
	it.each([
		[12, 12],
		[1596, 12],
		[1656, 0],
		[1668, 13],
		[2604, 13],
	])("preserves the accumulated countdown II loop offset at frame %i", (frame, expected) => {
		const time = compositionTime({
			elapsed: frame / 24,
			cycle: countdownTwoTiming.duration,
			speed: 1,
		});
		expect(imageIndex({ time, span: 3, fps: 25, frames: 75, loop: true })).toBe(
			expected
		);
	});
	it.each([
		{ amount: 30, samples: 13.26, scale: 0.5 },
		{ amount: 90, samples: 36.3, scale: 0.5 },
		{ amount: 100, samples: 39.6, scale: 0.5 },
		{ amount: 101, samples: 52.675, scale: 0.25 },
		{ amount: 201, samples: 84.1, scale: 0.125 },
	])("keeps the native kernel band at $amount", ({
		amount,
		samples,
		scale,
	}) => {
		const plan = blurKernel({ amount });
		expect(plan.samples).toBeCloseTo(samples);
		expect(plan.scale).toBe(scale);
	});
	it("selects the directional quality curve before computing sample distance", () => {
		const { samples, scale } = blurKernel({
			amount: 40,
			quality: 0.25,
			direction: true,
		});
		expect(samples).toBeCloseTo((30 * 0.78) / Math.sqrt(10));
		expect(scale).toBe(0.7);
		expect(() => blurKernel({ amount: Number.NaN })).toThrow(/strength/);
	});
	it("floors nonintegral downsample targets with a one-pixel lower bound", () => {
		const dimensions = { width: 129, height: 1 };
		const graph = layerGraph(dimensions);
		directionPass({
			graph,
			...dimensions,
			bytes: Buffer.from(""),
			layer: 0,
			amount: 40,
			angle: 90,
		});
		expect(graph.passes[0]).toMatchObject({ width: 90, height: 1 });
		expect(graph.passes[1].uniforms.u_stepX).toBeLessThan(0);
	});
	it("resizes a single pair of Gaussian targets at both scale thresholds", () => {
		const size = { width: 1080, height: 1920 };
		const graph = layerGraph(size);
		const plan = {
			graph,
			...size,
			layer: 0,
			x: Buffer.from(""),
			y: Buffer.from(""),
			strength: ({ time }: { time: number }) => time * 101,
		};
		expect(gaussianPass({ ...plan, maximum: 0 })).toBe(0);
		expect(graph.passes).toHaveLength(0);
		expect(gaussianPass({ ...plan, maximum: 303 })).toBe(4);
		expect(graph.passes).toHaveLength(4);
		for (const stage of graph.passes.slice(0, 3))
			expect(stage).toMatchObject({ width: 540, height: 960, clockSize: true });
		const timing = ({ time }: { time: number }) =>
			graph.timing({ seconds: time, duration: 4, time });
		for (const [time, width, height] of [
			[0, 540, 960],
			[1, 270, 480],
			[2, 135, 240],
			[0.5, 540, 960],
		]) {
			const frame = timing({ time });
			for (const offset of [0, 32, 64]) {
				expect(frame.readFloatLE(offset + 24)).toBe(width);
				expect(frame.readFloatLE(offset + 28)).toBe(height);
			}
			expect(frame.readFloatLE(96)).toBe(time * 101);
		}
	});
	it("maps the film clip and UV fit together", () => {
		expect(filmLayout({ aspect: 9 / 16 })).toEqual({ clip: 3, fit: "fill" });
		expect(filmLayout({ aspect: 16 / 9 })).toEqual({ clip: 4, fit: "fit" });
		expect(filmLayout({ aspect: 1.85 })).toEqual({ clip: 4, fit: "fill" });
	});
	it("applies the late zoom and staggered blur fade", () => {
		expect(countExit({ time: 1.42 })).toBeGreaterThan(0);
		expect(countExit({ time: 1.42, start: 1.466667 })).toBe(0);
		expect(metalScale({ time: 1, aspect: 1 })).toBe(0.75);
		expect(metalScale({ time: 1.8, aspect: 9 / 16 })).toBe(3);
		expect(metalScale({ time: 2, aspect: 16 / 9, size: 1 })).toBe(3);
	});
	it("routes single-target fragment output and vector clocks", () => {
		const source = fragment({
			bytes: Buffer.from(
				"uniform highp vec4 tint; void main(){gl_FragData [0]=tint;}"
			),
			replace: { tint: "qClock" },
		});
		expect(source).toContain("pixel=tint");
		expect(source).toContain("#define tint (qClock)");
	});
});
