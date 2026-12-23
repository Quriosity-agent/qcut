import { describe, expect, test } from "vitest";
import {
	createMotion,
	type MotionKind,
} from "../qcut-independent-effect/motion.js";

const width = 250;
const height = 200;
const input = new Uint8Array(width * height * 4);
for (let y = 0; y < height; y++)
	for (let x = 0; x < width; x++)
		input.set([x, y, x + y, 255], (y * width + x) * 4);

const probes: { kind: MotionKind; frame: number; pixel: number[] }[] = [
	{ kind: "ghost-zoom", frame: 1, pixel: [29, 37, 65] },
	{ kind: "ghost-zoom", frame: 8, pixel: [30, 38, 67] },
	{ kind: "ghost-zoom", frame: 16, pixel: [13, 27, 39] },
	{ kind: "chromatic-zoom", frame: 7, pixel: [62, 34, 45] },
	{ kind: "chromatic-zoom", frame: 16, pixel: [12, 26, 38] },
	{ kind: "swing", frame: 1, pixel: [10, 30, 39] },
	{ kind: "swing", frame: 7, pixel: [22, 30, 51] },
	{ kind: "swing", frame: 8, pixel: [12, 26, 38] },
	{ kind: "vertical-roll", frame: 1, pixel: [12, 41, 53] },
	{ kind: "vertical-roll", frame: 27, pixel: [12, 26, 38] },
];

describe("Independent motion effects", () => {
	test.each([
		{
			settings: { kind: "chromatic-zoom" },
			frame: 7,
			x: 248,
			y: 72,
			rgb: [179, 80, 23],
		},
		{
			settings: { kind: "chromatic-zoom", value: 0.74 },
			frame: 4,
			x: 244,
			y: 72,
			rgb: [177, 80, 20],
		},
		{
			settings: { kind: "swing" },
			frame: 17,
			x: 248,
			y: 0,
			rgb: [230, 5, 235],
		},
		{
			settings: { kind: "swing", secondaryValue: 0.21 },
			frame: 17,
			x: 236,
			y: 0,
			rgb: [222, 5, 227],
		},
	] as const)("keeps unsent material defaults for $settings at frame $frame", ({
		settings,
		frame,
		x,
		y,
		rgb,
	}) => {
		const output = new Uint8Array(input.length);
		const draw = createMotion({ ...settings, width, height });
		draw({ input, output, seconds: frame / 13 });
		const at = (x + y * width) * 4;
		for (const [i, expected] of rgb.entries())
			expect(Math.abs(output[at + i] - expected)).toBeLessThanOrEqual(1);
	});
	test.each(probes)("matches $kind at 30 fps, frame $frame", ({
		kind,
		frame,
		pixel,
	}) => {
		const output = new Uint8Array(input.length);
		const run = createMotion({
			kind,
			width,
			height,
			value: 1,
			secondaryValue: kind === "chromatic-zoom" ? 0.33 : undefined,
		});
		run({ input, output, seconds: frame / 30 });
		const p = 4 * (26 * width + 12);
		for (const [index, expected] of pixel.entries())
			expect(Math.abs(output[p + index] - expected)).toBeLessThanOrEqual(1);
		expect(output[p + 3]).toBe(255);
	});
	test("swing keeps the scale on tick 15 and returns to the source on tick 16", () => {
		const draw = createMotion({ kind: "swing", width, height, value: 0.5 });
		const output = new Uint8Array(input.length);
		for (const tick of [15, 16, 15]) {
			draw({ input, output, seconds: (tick + 0.2) / 37.5 });
			expect(output[0]).toBe(tick === 15 ? 6 : 0);
		}
	});
	test("a ghost zoom can be sought directly with an independent range", () => {
		const mild = createMotion({
			kind: "ghost-zoom",
			width,
			height,
			value: 0.33,
			secondaryValue: 0,
		});
		const strong = createMotion({
			kind: "ghost-zoom",
			width,
			height,
			value: 0.33,
			secondaryValue: 1,
		});
		const output = new Uint8Array(input.length);
		mild({ input, output, seconds: 0 });
		const first = output[0];
		strong({ input, output, seconds: 0 });
		expect(output[0]).toBeGreaterThan(first);
		mild({ input, output, seconds: 0 });
		expect(output[0]).toBe(first);
	});
});
