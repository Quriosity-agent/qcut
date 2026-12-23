// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createLens } from "../qcut-independent-effect/lens.js";

const width = 32,
	height = 32;
const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
	i % 4 === 3 ? 255 : ((i % 7) * 18 + i * 23) % 255
);
const positions = [
	0, 1, 2, 128, 129, 130, 236, 237, 238, 1584, 1585, 1586, 1832, 1833, 1834,
	3352, 3353, 3354, 4092, 4093, 4094,
];
// RGB values from the reference renderer on the same 24 fps pattern.
const samples = [
	{
		"kind": "bubble-lens",
		"frame": 28,
		"expected": [
			18, 59, 87, 159, 206, 18, 175, 195, 107, 35, 56, 92, 163, 183, 95, 185,
			97, 138, 102, 143, 160,
		],
		"values": [0.72, 0.23],
	},
	{
		"kind": "hex-lens",
		"frame": 21,
		"expected": [
			95, 179, 158, 174, 230, 102, 226, 229, 117, 152, 124, 152, 214, 218, 117,
			220, 120, 157, 168, 199, 173,
		],
		"values": [0.72, 0.23, 0.81, 0.34],
	},
] as const;
describe("seekable lens effects", () => {
	it.each(
		samples
	)("matches sampled $kind reference pixels and responds to every slider", ({
		kind,
		frame,
		expected,
		values,
	}) => {
		const args = { input, seconds: frame / 24, duration: 4 };
		const settings = { width, height, kind, values };
		const draw = createLens(settings);
		const out = draw(args);
		for (const [j, p] of positions.entries())
			expect(Math.abs(out[p] - expected[j])).toBeLessThanOrEqual(1);
		draw({ input, seconds: 0 });
		expect(draw(args)).toEqual(out);
		for (const index of values.keys()) {
			const adjusted = values.map((v, i) =>
				i === index ? (i === 3 ? 1 : 0) : v
			);
			const changed = createLens({ ...settings, values: adjusted });
			expect(changed(args)).not.toEqual(out);
		}
	});
	it.each(samples)("preserves the input and alpha on odd-sized $kind images", ({
		kind,
	}) => {
		const bytes = input.slice(0, 13 * 17 * 4);
		for (let i = 3; i < bytes.length; i += 4) bytes[i] = i % 251;
		const before = bytes.slice();
		const out = createLens({ kind, width: 13, height: 17 })({
			input: bytes,
			seconds: 1.42,
		});
		expect(out.length).toBe(bytes.length);
		expect(bytes).toEqual(before);
		for (let i = 3; i < bytes.length; i += 4) expect(out[i]).toBe(bytes[i]);
	});
	it.each(samples)("uses the minimum native three-second clock for $kind", ({
		kind,
	}) => {
		const draw = createLens({ kind, width, height });
		const args = { input, seconds: 0.31 };
		expect(draw({ ...args, duration: 0.5 })).toEqual(
			draw({ ...args, duration: 3 })
		);
		expect(draw({ ...args, duration: 4 })).not.toEqual(
			draw({ ...args, duration: 3 })
		);
		expect(() => draw({ ...args, duration: 0 })).toThrow(RangeError);
	});
	it("respects the zero-size and reversed lens controls", () => {
		const settings = { width, height, kind: "hex-lens" } as const;
		const zero = createLens({ ...settings, values: [0, 1, 1, 0] });
		const reverse = createLens({ ...settings, values: [1, 1, 1, 1] });
		expect(zero({ input, seconds: 0 })).toEqual(input);
		expect(reverse({ input, seconds: 0.49 })).toEqual(input);
		expect(reverse({ input, seconds: 2.99 })).not.toEqual(input);
	});
	it("rejects invalid frames before processing", () => {
		const kind = "hex-lens";
		expect(() => createLens({ width: 0, height, kind })).toThrow(RangeError);
		const draw = createLens({ width, height, kind });
		expect(() => draw({ input, seconds: -1 })).toThrow(RangeError);
		expect(() => draw({ input, seconds: Number.NaN })).toThrow(RangeError);
		expect(() => draw({ input: input.slice(1), seconds: 0 })).toThrow(
			RangeError
		);
	});
});
