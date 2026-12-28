// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	ORBIT_FACE,
	orbitMotion,
} from "../qcut-independent-effect/head-orbit.js";

const initial = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -40];
const camera = [0, -1, 0, 1, 0, 0, 0, 0, 1, 3, 5, -30];

describe("tracked head orbit", () => {
	it("keeps size, speed, range and vertical shift in material order", () => {
		expect([
			ORBIT_FACE.slider,
			ORBIT_FACE.secondarySlider,
			...(ORBIT_FACE.extraControls ?? []).map(({ key }) => key),
		]).toEqual([
			"effects_adjust_size",
			"effects_adjust_speed",
			"effects_adjust_range",
			"effects_adjust_vertical_shift",
		]);
		const step = orbitMotion({ initial, values: [] });
		const frame = step({ camera: initial, seconds: 0 });
		expect(frame[0]).toBeCloseTo(1.4145, 5);
		expect(frame[3]).toBeCloseTo(3.5 * Math.cos(1.5), 5);
		expect(frame[7]).toBeCloseTo(3.5 * Math.sin(1.5), 5);
	});

	it("applies offsets in current face space and cancels the preceding rotation", () => {
		const step = orbitMotion({ initial, values: [1, 0, 0.2, 1] });
		const first = step({ camera, seconds: 0 });
		expect(first[1]).toBeCloseTo(-2.3, 5);
		expect(first[3]).toBeCloseTo(0, 5);
		expect(first[7]).toBeCloseTo(7, 5);
		expect(Array.from(first.slice(12))).toEqual([0, 0, -40]);
		const second = step({ camera, seconds: 0.25 });
		expect(second[0]).toBeCloseTo(2.3, 5);
		expect(second[1]).toBe(0);
		expect(Array.from(second.slice(12))).toEqual([3, 5, -30]);
	});

	it("hides an empty frame, holds the base through loss and resets on rewind", () => {
		const step = orbitMotion({ initial, values: [0, 0, 0, 0.5] });
		step({ seconds: 0, camera });
		expect(step({ seconds: 0.25 })).toEqual(new Float32Array(15));
		const recovered = step({ camera: initial, seconds: 0.5 });
		expect(Array.from(recovered.slice(12))).toEqual([3, 5, -30]);
		const reset = step({ camera, seconds: 0 });
		expect(Array.from(reset.slice(12))).toEqual([0, 0, -40]);
		expect(reset[1]).toBeCloseTo(-0.69, 5);
	});

	it("rejects invalid controls and camera inputs before rendering", () => {
		for (const value of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => orbitMotion({ initial, values: [1, 0, value] })).toThrow(
				RangeError
			);
		}
		const step = orbitMotion({ initial, values: [] });
		expect(() => step({ camera: [1], seconds: 0 })).toThrow(RangeError);
	});
});
