// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { deepGlow } from "../qcut-independent-effect/layer-footage-glow.js";
import {
	layerCycle,
	layerVideoClock,
} from "../qcut-independent-effect/layer-session.js";
import { isStars } from "../qcut-independent-effect/layer-stars.js";
import { LAYER_STARS_PRESETS } from "../qcut-independent-effect/layer-stars-presets.js";

describe("fluorescent sky", () => {
	it("matches the square plate and trims only the composition loop", () => {
		const effect = LAYER_STARS_PRESETS[0];
		expect(isStars(effect.kind)).toBe(true);
		const clip = effect.clips[0];
		expect(clip).toMatchObject({
			frames: 90,
			fps: 30,
			width: 500,
			height: 500,
			packed: false,
		});
		const duration = layerCycle(effect);
		expect(duration).toBe(2.99999);
		const at = layerVideoClock({ clip, timing: { duration }, frameRate: 24 });
		expect(at({ seconds: 0 }).index).toBe(0);
		expect(at({ seconds: 3 }).index).toBe(0);
		expect(at({ seconds: 0 }).index).toBe(0);
	});
	it("separates highlight threshold smoothing from the blur radius", () => {
		const size = { width: 320, height: 180 };
		const stages = Array.from({ length: 5 }, () =>
			Buffer.from("uniform float u_mult;void main(){}")
		);
		for (const smooth of [undefined, 0.77]) {
			const graph = layerGraph(size);
			const output = deepGlow({
				...size,
				graph,
				layer: 0,
				stages,
				threshold: 0.39,
				thresholdSmooth: smooth,
				radius: 80,
				exposure: 1.49,
			});
			expect(graph.passes[0].uniforms).toMatchObject({
				u_threshold: 0.39,
				u_thresholdSmooth: smooth ?? 0,
			});
			expect(graph.passes[output - 1].inputs).toMatchObject({
				u_thresholdTex: 1,
				u_blurTex: 29,
			});
		}
		expect(() =>
			deepGlow({
				...size,
				graph: layerGraph(size),
				layer: 0,
				stages,
				thresholdSmooth: Number.NaN,
			})
		).toThrow(/glow/);
	});
});
