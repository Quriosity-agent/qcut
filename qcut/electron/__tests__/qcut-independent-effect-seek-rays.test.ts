// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rayClock, rayStages } from "../qcut-independent-effect/seek-rays.js";
import { SEEK_RAYS_PRESETS } from "../qcut-independent-effect/seek-rays-presets.js";

const [preset] = SEEK_RAYS_PRESETS;
const shaders = [preset.fragment, ...preset.stages].map(() =>
	Buffer.from("void main(){}")
);
describe("radial particle burst", () => {
	it("pins the crop and extension vertices as well as all four fragment programs", () => {
		const pins = [preset.fragment, ...preset.stages];
		expect(pins.filter(({ file }) => file.endsWith(".vert"))).toHaveLength(2);
		expect(pins.filter(({ file }) => file.endsWith(".frag"))).toHaveLength(4);
		for (const pin of pins) {
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
		}
	});
	it("eases the zoom separately from the radius and holds the endpoint", () => {
		const at = (seconds: number) => rayClock({ seconds, values: [] });
		expect(at(0)).toEqual([0.5, 0.4, 10]);
		expect(at(1)).toEqual([1.25, 0.9625, 5]);
		expect(at(2)).toEqual([2, 1, 0]);
		expect(at(180)).toEqual(at(2));
		expect(at(1)).toEqual([1.25, 0.9625, 5]);
		expect(rayClock({ seconds: 1, values: [0, 0] })[2]).toBe(0);
		expect(rayClock({ seconds: 1.25, values: [1, 1] })).toEqual([2, 1, 0]);
	});
	it.each([
		{ width: 1920, height: 1080 },
		{ width: 1080, height: 1920 },
		{ width: 128, height: 72 },
		{ width: 321, height: 181 },
	])("preserves the alternating target grid on $width x $height", ({
		width,
		height,
	}) => {
		const passes = rayStages({ width, height, values: [1, 0, 0, 1], shaders });
		expect(passes).toHaveLength(8);
		const expanded = {
			width: Math.floor(width * 1.2),
			height: Math.floor(height * 1.2),
		};
		for (const [index, pass] of passes.entries()) {
			if (index < 5)
				expect(pass).toMatchObject(
					index % 2 === 0 ? expanded : { width, height }
				);
			for (const input of Object.values(pass.inputs))
				expect(input).toBeLessThanOrEqual(index);
		}
		expect(passes[6].vertex).toContain("1. - corner.y");
		expect(passes[6].uniforms.center).toEqual([0, 1]);
		expect(passes[7].inputs).toEqual({ sourceImage: 0, noiseImage: 7 });
	});
	it("refuses incomplete pinned stages", () => {
		expect(() =>
			rayStages({
				width: 320,
				height: 180,
				values: [],
				shaders: shaders.slice(1),
			})
		).toThrow("Incomplete");
	});
});
