// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isLoupe,
	loupeControls,
	loupePosition,
} from "../qcut-independent-effect/layer-loupe.js";
import { LAYER_LOUPE_PRESETS } from "../qcut-independent-effect/layer-loupe-presets.js";
describe("double loupe", () => {
	it("keeps the loaded blur until a slider event sets it to zero", () => {
		const [preset] = LAYER_LOUPE_PRESETS;
		expect(isLoupe(preset.kind)).toBe(true);
		expect(isLoupe("fullscreen-switch")).toBe(false);
		expect(preset.textures.map((p) => p.name)).toEqual([
			"loupe2.png",
			"target.png",
			"defaultMask.png",
		]);
		expect(loupeControls({ values: [] })).toMatchObject({
			x: 1,
			y: 1,
			size: 1,
			radius: 100,
			zoom: 1.1,
			shadow: 0.5,
			ring: 1,
			background: 1,
		});
		expect(
			loupeControls({
				values: [
					preset.defaultValue,
					preset.secondaryDefault,
					...preset.extraControls.map((p) => p.defaultValue),
				],
			}).radius
		).toBe(0);
	});
	it("offsets both rings around the top-left origin before the crop", () => {
		const control = loupeControls({
			values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84, 0.33, 0.56, 0.61],
		});
		expect(control).toMatchObject({
			radius: 96,
			ring: 0.56,
			shadow: 0.33,
			background: 0.61,
		});
		expect(control.zoom).toBeCloseTo(1.51856, 6);
		for (const scale of [0.6, 0.9]) {
			const [x, y, s] = loupePosition({
				control,
				x: 0.296875,
				y: 0.790625,
				scale,
			});
			expect(x).toBeCloseTo(-0.563828125, 7);
			expect(y).toBeCloseTo(0.24875, 7);
			expect(s).toBeCloseTo(scale * 0.84, 7);
		}
	});
	it("preserves zero, reversal and the two upper bounds", () => {
		const off = loupeControls({ values: Array(9).fill(0) });
		expect(off).toMatchObject({
			speed: 0,
			x: -2,
			y: -2,
			size: 0,
			radius: 0,
			ring: 0,
			shadow: 0,
			background: 0,
		});
		expect(loupeControls({ values: Array(9).fill(1) })).toMatchObject({
			x: 3.25,
			y: 3,
			size: 2,
			radius: 200,
			zoom: 1.6,
		});
	});
});
