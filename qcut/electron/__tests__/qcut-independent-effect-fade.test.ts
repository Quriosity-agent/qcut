import { describe, expect, test } from "vitest";
import {
	type FadeOptions,
	renderFade,
} from "../qcut-independent-effect/fade.js";

const source = new Uint8Array([100, 200, 240, 255]);
const base = {
	variant: "fade-in",
	width: 1,
	height: 1,
	input: source,
	duration: 4,
	seconds: 0,
} satisfies FadeOptions;

function pixel({ ...patch }: Partial<FadeOptions>) {
	return Array.from(renderFade({ ...base, ...patch }));
}

function stepEdge() {
	const width = 256;
	const height = 144;
	const input = new Uint8Array(width * height * 4);
	for (let i = 0; i < input.length; i += 4) {
		input[i + 1] = (i / 4) % width < width / 2 ? 0 : 255;
		input[i + 3] = 255;
	}
	return { width, height, input };
}

describe("Fade timing", () => {
	test("black fades use a quadratic source gain", () => {
		expect(pixel({})).toEqual([0, 0, 0, 255]);
		expect(pixel({ seconds: 0.855 })).toEqual([25, 50, 60, 255]);
		expect(pixel({ variant: "fade-out", seconds: 2.145 })).toEqual([
			25, 50, 60, 255,
		]);
		expect(pixel({ variant: "fade-out", seconds: 3.5 })).toEqual([
			0, 0, 0, 255,
		]);
		expect(pixel({ seconds: 3.5 })).toEqual(Array.from(source));
	});

	test("white opening reaches white from black, then restores color", () => {
		const variant = "white-in";
		expect(pixel({ variant, seconds: 0 })).toEqual([0, 0, 0, 255]);
		expect(pixel({ variant, seconds: 0.6 })).toEqual([85, 85, 85, 255]);
		expect(pixel({ variant, seconds: 1.8 })).toEqual([255, 255, 255, 255]);
		expect(pixel({ variant, seconds: 2.2 })).toEqual([203, 237, 250, 255]);
		expect(pixel({ variant, seconds: 3 })).toEqual(Array.from(source));
	});

	test("speed controls elapsed time independently of clip length", () => {
		const quarter = [25, 50, 60, 255];
		expect(pixel({ seconds: 1.71, speed: 0, duration: 6 })).toEqual(quarter);
		expect(pixel({ seconds: 0.4275, speed: 1, duration: 1 })).toEqual(quarter);
		expect(pixel({ seconds: 0.855, speed: 0.33 })).toEqual([25, 50, 59, 255]);
	});

	test("only [0,duration) is active", () => {
		for (const seconds of [-1, 0.5, 1]) {
			expect(pixel({ seconds, duration: 0.5 })).toEqual(Array.from(source));
		}
		expect(pixel({ duration: 0 })).toEqual(Array.from(source));
	});
});

describe("Spatial masks", () => {
	test("opening softens the top edge, closing softens the bottom", () => {
		const frame = stepEdge();
		const top = 127 * 4 + 1;
		const bottom = ((frame.height - 1) * frame.width + 127) * 4 + 1;
		const opening = renderFade({ ...base, ...frame, seconds: 1.9 });
		const closing = renderFade({
			...base,
			...frame,
			variant: "fade-out",
			seconds: 0.2,
		});
		expect(opening[top]).toBe(106);
		expect(opening[bottom]).toBe(0);
		expect(closing[top]).toBe(0);
		expect(closing[bottom]).toBe(106);
		expect(frame.input[bottom]).toBe(0);
	});

	test("the central blur matches the native edge profile within one level", () => {
		const frame = stepEdge();
		const image = renderFade({
			...base,
			...frame,
			variant: "fade-out",
			seconds: 8 / 24,
		});
		const native = [1, 11, 27, 54, 85, 170, 201, 228, 244, 254];
		for (const [index, value] of native.entries()) {
			const pos = (frame.width * 120 + 123 + index) * 4 + 1;
			expect(Math.abs(image[pos] - value)).toBeLessThanOrEqual(1);
		}
	});
});

test("invalid layouts, clocks and slider values fail before rendering", () => {
	for (const patch of [
		{ width: 0 },
		{ height: 1.5 },
		{ input: new Uint8Array(3) },
		{ duration: -1 },
		{ speed: -0.1 },
		{ speed: 1.1 },
		{ seconds: Number.NaN },
		{ speed: Number.POSITIVE_INFINITY },
	]) {
		expect(() => pixel(patch)).toThrow(RangeError);
	}
});

test("white-in retains single-precision levels around half-byte ties", () => {
	for (const [index, input, expected] of [
		[45, 63, 245],
		[48, 75, 227],
		[54, 95, 197],
		[60, 207, 227],
	]) {
		const image = renderFade({
			variant: "white-in",
			width: 1,
			height: 1,
			duration: 4,
			seconds: index / 24,
			speed: 0.33,
			input: new Uint8Array([input, input, input, 255]),
		});
		expect(image[0]).toBe(expected);
	}
});
