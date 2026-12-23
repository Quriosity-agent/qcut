// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	renderShutter,
	type ShutterKind,
} from "../qcut-independent-effect/shutter.js";

function band({
	kind,
	seconds,
	duration = 3,
}: {
	kind: ShutterKind;
	seconds: number;
	duration?: number;
}) {
	const horizontal = kind.startsWith("horizontal");
	const input = new Uint8Array(300 * 4).fill(255);
	const result = renderShutter({
		kind,
		width: horizontal ? 1 : 300,
		height: horizontal ? 300 : 1,
		input,
		seconds,
		duration,
	});
	return result.filter((_, index) => index % 4 === 0);
}

describe("opening and closing apertures", () => {
	it.each([
		"horizontal-open",
		"vertical-open",
	] as const)("places the two antialiased edges in %s", (kind) => {
		const line = band({ kind, seconds: 0.6 });
		expect([...line.slice(119, 122)]).toEqual([0, 176, 255]);
		expect([...line.slice(177, 180)]).toEqual([255, 190, 0]);
	});
	it.each([
		"horizontal-close",
		"vertical-close",
	] as const)("reverses the aperture in %s", (kind) => {
		const line = band({ kind, seconds: 0.6 });
		expect([...line.slice(28, 31)]).toEqual([0, 204, 255]);
		expect([...line.slice(269, 272)]).toEqual([255, 144, 0]);
	});
	it("distinguishes sequence clocks at a native floating point boundary", () => {
		const clock = { seconds: 0.8, duration: 3.025 };
		expect(band({ ...clock, kind: "horizontal-open" })[110]).toBe(0);
		expect(band({ ...clock, kind: "vertical-open" })[110]).toBe(208);
	});
	it("uses the three-second minimum and stretches longer clips", () => {
		const options = { kind: "horizontal-open" as const, seconds: 0.6 };
		const short = band({ ...options, duration: 1 });
		expect(short).toEqual(band(options));
		expect(short).toEqual(band({ ...options, seconds: 1.2, duration: 6 }));
	});
	it("clips with an end-exclusive duration and keeps source buffers independent", () => {
		const input = new Uint8Array([10, 20, 30, 255]);
		const request = {
			input,
			width: 1,
			height: 1,
			kind: "vertical-open" as const,
			duration: 3,
		};
		const start = renderShutter({ ...request, seconds: 0 });
		expect([...start]).toEqual([0, 0, 0, 255]);
		expect(renderShutter({ ...request, seconds: 3 })).toEqual(input);
		expect(renderShutter({ ...request, seconds: -1 })).toEqual(input);
		expect([...input]).toEqual([10, 20, 30, 255]);
	});
	it("rejects invalid dimensions, duration, timestamps and buffers", () => {
		const options = {
			kind: "horizontal-open" as const,
			input: new Uint8Array(4),
			width: 1,
			height: 1,
			seconds: 0,
			duration: 3,
		};
		for (const extra of [
			{ width: 0 },
			{ height: -1 },
			{ duration: 0 },
			{ duration: Infinity },
			{ seconds: Number.NaN },
			{ output: new Uint8Array(8) },
		]) {
			expect(() => renderShutter({ ...options, ...extra })).toThrow(RangeError);
		}
	});
});
