// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { radialPass } from "../qcut-independent-effect/layer-radial.js";
import {
	isTyndall,
	tyndallLevels,
} from "../qcut-independent-effect/layer-tyndall.js";
import { LAYER_TYNDALL_PRESETS } from "../qcut-independent-effect/layer-tyndall-presets.js";

describe("Tyndall rotation and focus", () => {
	it("retains the authored unadjusted glow and mask values", () => {
		const profile = LAYER_TYNDALL_PRESETS[0];
		expect(isTyndall(profile.kind)).toBe(true);
		expect(profile.clips[0]).toMatchObject({
			width: 1080,
			height: 1080,
			fps: 30,
			frames: 90,
		});
		const levels = tyndallLevels({ values: [] });
		expect(levels).toMatchObject({
			texture: 1,
			filter: 0.3,
			overlay: 0.2,
			ray: 55,
			spin: 2,
			mask: 0.48,
			size: 1,
		});
		expect(levels.threshold).toBeCloseTo(200 / 255, 8);
	});
	it("does not clip the extraction threshold at white and preserves explicit zero", () => {
		const levels = tyndallLevels({
			values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84, 0.33],
		});
		expect(levels.threshold).toBeCloseTo(288 / 255, 7);
		expect(levels.filter).toBeCloseTo(0.306, 7);
		expect(levels.overlay).toBeCloseTo(0.068, 7);
		expect(levels.mask).toBeCloseTo(2.52, 7);
		expect(
			Object.values(tyndallLevels({ values: [0, 0, 0, 0, 0, 0, 0] }))
		).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
	});
	it("holds input coverage on the rotation pass only", () => {
		const size = { width: 128, height: 72 };
		const graph = layerGraph(size);
		const options = {
			...size,
			graph,
			bytes: Buffer.from("uniform float u_intensity;void main(){}"),
			layer: 0,
			amount: () => 55,
			quality: 0.15,
		};
		radialPass({ ...options, mode: 1 });
		radialPass({
			...options,
			mode: 3,
			blurAlpha: false,
			border: 1,
			amount: () => 2,
			quality: 0.1,
		});
		expect(graph.passes[0].uniforms).toMatchObject({
			u_blurAlpha: 1,
			u_borderType: 0,
			u_quality: 15,
		});
		expect(graph.passes[1].uniforms).toMatchObject({
			u_blurAlpha: 0,
			u_borderType: 1,
			u_quality: 10,
		});
		const data = graph.timing({ seconds: 0, time: 0, duration: 3 });
		expect(data.readFloatLE(0)).toBeCloseTo(0.275, 7);
		expect(data.readFloatLE(32)).toBeCloseTo(0.01, 7);
	});
});
