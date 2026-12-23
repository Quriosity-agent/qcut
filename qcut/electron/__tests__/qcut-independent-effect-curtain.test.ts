// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	type CurtainKind,
	renderCurtain,
} from "../qcut-independent-effect/curtain.js";

const sample = {
	width: 1,
	height: 1,
	input: new Uint8Array([0, 212, 65, 255]),
};
const native: { kind: CurtainKind; frame: number; expected: number[] }[] = [
	{ kind: "contrast-pulse", frame: 7, expected: [3, 215, 68, 255] },
	{ kind: "grayscale-in", frame: 24, expected: [66, 172, 98, 255] },
	{ kind: "color-in", frame: 24, expected: [66, 172, 99, 255] },
	{ kind: "exposure-down", frame: 24, expected: [0, 134, 41, 255] },
	{ kind: "white-flash", frame: 3, expected: [168, 240, 190, 255] },
	{ kind: "black-flash", frame: 3, expected: [0, 42, 13, 255] },
	{ kind: "disco-flash", frame: 7, expected: [25, 237, 90, 255] },
	{ kind: "disco-color", frame: 24, expected: [61, 222, 107, 255] },
];

describe("analytic color and exposure effects", () => {
	it.each(native)("matches native $kind at frame $frame with 24 fps", ({
		kind,
		frame,
		expected,
	}) => {
		const out = renderCurtain({
			...sample,
			kind,
			seconds: frame / 24,
			value: 0.33,
		});
		expect([...out]).toEqual(expected);
	});
	it("seeks on the native 30 Hz white flash timeline, independently of output fps", () => {
		const render = ({ seconds }: { seconds: number }) =>
			renderCurtain({ ...sample, kind: "white-flash", seconds, value: 0 });
		expect([...render({ seconds: 0.15 })]).toEqual([255, 255, 255, 255]);
		expect(render({ seconds: 0.35 })).toEqual(sample.input);
		expect([...render({ seconds: 0.15 })]).toEqual([255, 255, 255, 255]);
	});
	it("holds the last state of monotonic effects beyond the nominal clip duration", () => {
		expect([
			...renderCurtain({
				...sample,
				kind: "grayscale-in",
				seconds: 5,
				value: 0,
			}),
		]).toEqual([132, 132, 132, 255]);
		expect(
			renderCurtain({ ...sample, kind: "color-in", seconds: 5, value: 0 })
		).toEqual(sample.input);
		expect([
			...renderCurtain({
				...sample,
				kind: "exposure-down",
				seconds: 5,
				value: 1,
			}),
		]).toEqual([0, 53, 16, 255]);
	});
	it("distinguishes an omitted speed from the zero slider", () => {
		const options = { ...sample, kind: "grayscale-in" as const, seconds: 2 };
		expect([...renderCurtain(options)]).toEqual([132, 132, 132, 255]);
		expect([...renderCurtain({ ...options, value: 0 })]).toEqual([
			66, 172, 98, 255,
		]);
	});
	it("reuses an output buffer without mutating input", () => {
		const output = new Uint8Array(4);
		const frame = renderCurtain({
			...sample,
			output,
			kind: "white-flash",
			seconds: 0,
		});
		expect(frame).toBe(output);
		expect([...frame]).toEqual([84, 226, 128, 255]);
		expect([...sample.input]).toEqual([0, 212, 65, 255]);
	});
	it("rejects malformed frame sizes, invalid times and out-of-range controls", () => {
		const options = { ...sample, kind: "black-flash" as const, seconds: 0 };
		for (const extra of [
			{ width: 0 },
			{ height: 1.5 },
			{ output: new Uint8Array(3) },
			{ seconds: -1 },
			{ seconds: Number.NaN },
			{ value: Infinity },
			{ value: 1.01 },
			{ value: -0.01 },
		]) {
			expect(() => renderCurtain({ ...options, ...extra })).toThrow(RangeError);
		}
	});
});
