// @vitest-environment node
import { describe, expect, it } from "vitest";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { camcorderLowPass } from "../qcut-independent-effect/seek-camcorder.js";
import {
	grainClock,
	grainControls,
	isGrain,
} from "../qcut-independent-effect/seek-grain.js";
import { SEEK_GRAIN_PRESETS } from "../qcut-independent-effect/seek-grain-presets.js";

const landscape = { width: 320, height: 180 };
describe("color grain", () => {
	it("requires replay to reuse the first timestamp in a grain interval", () => {
		const profile = independentEffectProfile(SEEK_GRAIN_PRESETS[0]);
		expect(isGrain(profile.kind)).toBe(true);
		expect(retainedHistoryFrames({ profile })).toBe(1);
		const clock = grainClock({ frequency: 1 });
		expect(
			[0.5, 0.8, 0.2, 1.25, 0.9, 9.99, 10, 10.125].map(
				(seconds) => clock({ seconds })[0]
			)
		).toEqual([0.5, 0.5, 0.5, 1.25, 0.9, 9.99, 0, 0]);
	});
	it("distinguishes the startup material from explicit zero and catalog settings", () => {
		expect(grainControls({ ...landscape, values: [] })).toMatchObject({
			grain: 17.5,
			frequency: 1,
			blurX: 3.9,
			blurY: 3.3,
			filter: 1,
			overlay: 1,
			strength: 1.3125,
			sharpness: 4,
			step: 2,
		});
		expect(
			grainControls({ ...landscape, values: [0, 0, 0, 0, 0] })
		).toMatchObject({
			grain: 0,
			frequency: 3,
			blurX: 0,
			blurY: 0,
			scale: 1,
			filter: 0,
			overlay: 0,
			strength: 0,
			step: 0,
			sharpness: 0,
		});
		const params = grainControls({
			...landscape,
			values: [0.7, 0.7, 0.25, 0.65, 0.7],
		});
		expect(params.frequency).toBeCloseTo(21.9);
		expect(params.scale).toBe(1.5);
		expect(params.overlay).toBeCloseTo(0.42);
	});
	it("matches sampled sharpening, blur and noise across orientations", () => {
		const values = [0.72, 0.34, 0.64, 0.42, 0.48];
		const params = grainControls({ ...landscape, values });
		expect(params.overlay).toBeCloseTo(0.432);
		expect(params.grain).toBe(0.34);
		expect(params.scale).toBeCloseTo(2.28);
		expect(params.strength).toBeCloseTo(0.4725);
		expect(params.warp).toBeCloseTo(0.504);
		expect(params.step).toBeCloseTo(1.008);
		expect(params.sharpness).toBeCloseTo(1.512);
		expect(
			grainControls({ width: 480, height: 640, values }).strength
		).toBeCloseTo(0.7875);
		expect(grainControls({ width: 160, height: 160, values }).strength).toEqual(
			params.strength
		);
	});
	it("uses microsecond timestamps before quantizing the grain rate", () => {
		const clock = grainClock({ frequency: 3 });
		const held = Array.from(
			{ length: 26 },
			(_, frame) => clock({ seconds: frame / 24 })[0]
		);
		expect(held[8]).toBe(0);
		expect(held[9]).toBe(0.375);
		expect(held[15]).toBe(0.375);
		expect(held[16]).toBe(0.666667);
		expect(held[24]).toBe(1);
	});
	it("keeps axis-specific blur values and a vertical-only option", () => {
		const materials = Array.from({ length: 4 }, () =>
			Buffer.from("void main(){}")
		);
		for (const verticalOnly of [false, true]) {
			const graph = layerGraph(landscape);
			camcorderLowPass({
				...landscape,
				materials,
				graph,
				layer: 0,
				blur: 3.9,
				verticalBlur: 3.3,
				step: 2,
				sharpness: 4,
				verticalOnly,
			});
			expect(graph.passes.slice(0, -2).map((p) => p.uniforms.blurSize)).toEqual(
				verticalOnly ? [3.3] : [3.9, 3.3]
			);
		}
	});
});
