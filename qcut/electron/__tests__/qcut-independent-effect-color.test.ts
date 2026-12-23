import { describe, expect, it } from "vitest";
import { renderColorEffect } from "../qcut-independent-effect/color.js";

const ramp = Uint8Array.from({ length: 4096 }, (_, i) => Math.floor(i / 16));
const single = {
	kind: "negative-blue",
	width: 1,
	height: 1,
	input: Uint8Array.of(0, 0, 0, 121),
	ramp,
} as const;
const frame = {
	kind: "chromatic-offset",
	width: 50,
	height: 3,
	input: Uint8Array.from({ length: 600 }, (_, i) => Math.floor(i / 4)),
} as const;

describe("RGB offsets", () => {
	it("splits red and blue, preserving the center and clamping boundaries", () => {
		const result = renderColorEffect({ ...frame, value: 1 });
		expect([...result.slice(0, 8)]).toEqual([1, 0, 0, 0, 2, 1, 0, 1]);
		expect([...result.slice(196, 200)]).toEqual([49, 49, 48, 49]);
	});
	it("uses width on both axes, with inverted Y", () => {
		const result = renderColorEffect({ ...frame, value: 0.5, secondValue: 1 });
		expect([...result.slice(200, 204)]).toEqual([0, 50, 100, 50]);
	});
	it("keeps neutral pixels and source storage independent", () => {
		const result = renderColorEffect({
			...frame,
			value: 0.5,
			secondValue: 0.5,
		});
		expect(result).toEqual(frame.input);
		expect(result.buffer).not.toBe(frame.input.buffer);
	});
});

describe("negative color ramps", () => {
	it("advances the phase by the speed slider and wraps on a full turn", () => {
		const fast = { ...single, value: 1 };
		expect([...renderColorEffect({ ...fast, seconds: 5 / 26 })]).toEqual([
			128, 128, 128, 121,
		]);
		expect([...renderColorEffect({ ...fast, seconds: 5 })]).toEqual([
			0, 0, 0, 121,
		]);
		expect([
			...renderColorEffect({ ...fast, seconds: 5 / 26, value: 0 }),
		]).toEqual([32, 32, 32, 121]);
	});
	it("indexes by luminance and supports zero amount", () => {
		const red = { ...single, input: Uint8Array.of(255, 0, 0, 21) };
		expect([...renderColorEffect(red)]).toEqual([76, 76, 76, 21]);
		expect(renderColorEffect({ ...red, secondValue: 0 })).toEqual(red.input);
	});
	it("rejects invalid frames, ramps, sliders, and time", () => {
		expect(() => renderColorEffect({ ...single, width: 2 })).toThrow(
			RangeError
		);
		expect(() =>
			renderColorEffect({ ...single, ramp: new Uint8Array(1024) })
		).toThrow("color ramp");
		expect(() => renderColorEffect({ ...single, seconds: Infinity })).toThrow(
			RangeError
		);
		expect(() => renderColorEffect({ ...single, secondValue: 1.01 })).toThrow(
			RangeError
		);
		expect(() => renderColorEffect({ ...single, value: NaN })).toThrow(
			RangeError
		);
	});
});
