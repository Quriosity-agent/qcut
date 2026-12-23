import { describe, expect, test } from "vitest";
import {
	createWarp,
	renderWarp,
	type WarpKind,
} from "../qcut-independent-effect/warps.js";

const width = 250;
const height = 200;
const input = new Uint8Array(width * height * 4);
for (let y = 0; y < height; y++)
	for (let x = 0; x < width; x++)
		input.set([x, y, x + y, 255], (y * width + x) * 4);

const options = { width, height, input };

// A horizontal/vertical ramp makes subpixel movement observable without an image fixture.
const probes: {
	kind: WarpKind;
	value: number;
	frame: number;
	pixel: number[];
	x?: number;
	y?: number;
}[] = [
	{ kind: "fisheye", value: 0.77, frame: 0, pixel: [42, 45, 87] },
	{ kind: "wide-angle", value: 0.45, frame: 0, pixel: [14, 27, 42] },
	{ kind: "gentle-zoom", value: 0.33, frame: 3, pixel: [22, 33, 55] },
	{ kind: "lens-zoom", value: 0.33, frame: 30, pixel: [60, 57, 117] },
	{ kind: "lens-zoom", value: 0.33, frame: 57, pixel: [9, 24, 33] },
	{ kind: "light-shake", value: 0.15, frame: 14, pixel: [11, 26, 38] },
	{ kind: "tremble", value: 0.15, frame: 14, pixel: [11, 26, 38] },
	{
		kind: "ripple",
		value: 0.33,
		frame: 7,
		pixel: [120, 33, 153],
		x: 120,
		y: 40,
	},
	{ kind: "swing-ii", value: 0.33, frame: 0, pixel: [54, 19, 73] },
	{ kind: "swing-ii", value: 0.33, frame: 5, pixel: [49, 34, 83] },
];

describe("Independent geometric effects", () => {
	test.each([
		{
			settings: { kind: "wide-angle" },
			frame: 0,
			x: 248,
			y: 0,
			rgb: [233, 12, 245],
		},
		{
			settings: { kind: "lens-zoom" },
			frame: 14,
			x: 248,
			y: 0,
			rgb: [199, 39, 239],
		},
		{
			settings: { kind: "lens-zoom", value: 0.74 },
			frame: 8,
			x: 248,
			y: 0,
			rgb: [201, 37, 239],
		},
		{
			settings: { kind: "lens-zoom", secondaryValue: 0.21 },
			frame: 1,
			x: 44,
			y: 0,
			rgb: [47, 3, 50],
		},
	] as const)("keeps unsent material defaults for $settings at frame $frame", ({
		settings,
		frame,
		x,
		y,
		rgb,
	}) => {
		const output = new Uint8Array(input.length);
		const draw = createWarp({ ...settings, width, height });
		draw({ input, output, seconds: frame / 13 });
		const at = (x + y * width) * 4;
		for (const [i, expected] of rgb.entries())
			expect(Math.abs(output[at + i] - expected)).toBeLessThanOrEqual(1);
	});
	test.each(probes)("matches $kind at 20 fps, frame $frame", ({
		kind,
		frame,
		value,
		pixel,
		x = 12,
		y = 26,
	}) => {
		const output = new Uint8Array(input.length);
		const secondaryValue =
			kind === "lens-zoom"
				? 0.3
				: kind === "light-shake" || kind === "tremble"
					? 0.33
					: undefined;
		renderWarp({
			...options,
			output,
			kind,
			value,
			secondaryValue,
			seconds: frame / 20,
		});
		const p = 4 * (y * width + x);
		for (const [index, expected] of pixel.entries())
			expect(Math.abs(output[p + index] - expected)).toBeLessThanOrEqual(1);
		expect(output[p + 3]).toBe(255);
	});
	test("uses the shake translation clock independent of angular speed", () => {
		const run = createWarp({
			kind: "light-shake",
			width,
			height,
			value: 1,
			secondaryValue: 0,
		});
		const output = new Uint8Array(input.length);
		const p = (100 * width + 125) * 4;
		for (const seconds of [0.7, 0.69, 0.7]) {
			run({ input, output, seconds });
			expect(output[p + 1]).toBe(98);
			expect(output[p]).toBe(seconds === 0.7 ? 122 : 128);
		}
	});
	test("zero zoom range leaves an odd RGBA frame unchanged", () => {
		const color = Uint8Array.from({ length: 7 * 11 * 4 }, (_, i) => i % 256);
		for (const kind of ["gentle-zoom", "lens-zoom"] as const) {
			const output = new Uint8Array(color.length);
			renderWarp({
				input: color,
				output,
				kind,
				width: 7,
				height: 11,
				value: 1,
				secondaryValue: 0,
				seconds: 0.21,
			});
			expect(output).toEqual(color);
		}
	});
	test("centered lens maps preserve singleton inputs", () => {
		for (const kind of ["wide-angle", "fisheye", "ripple"] as const) {
			const output = new Uint8Array(4);
			const input = new Uint8Array([3, 12, 90, 143]);
			renderWarp({
				input,
				output,
				kind,
				width: 1,
				height: 1,
				value: 0.9,
				seconds: 0.8,
			});
			expect(output).toEqual(input);
		}
	});
});
