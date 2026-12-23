// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createSignal } from "../qcut-independent-effect/signal.js";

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
		"kind": "ripple-rgb",
		"frame": 25,
		"expected": [
			1, 42, 82, 175, 216, 3, 164, 199, 116, 8, 40, 111, 153, 168, 94, 191, 105,
			140, 95, 147, 121,
		],
		"values": [0.72, 0.23, 0.81],
	},
	{
		"kind": "band-split",
		"frame": 72,
		"expected": [
			5, 69, 140, 173, 221, 15, 164, 209, 92, 8, 51, 100, 153, 198, 76, 196, 92,
			114, 93, 134, 175,
		],
		"values": [0.72, 0.23, 0.81],
	},
	{
		"kind": "neon-glitch",
		"frame": 55,
		"expected": [
			106, 179, 93, 98, 171, 117, 181, 129, 99, 128, 82, 99, 155, 153, 98, 155,
			100, 116, 146, 187, 69,
		],
		"values": [0.72],
	},
	{
		"kind": "edge-glitch",
		"frame": 89,
		"expected": [
			0, 41, 82, 164, 216, 2, 169, 204, 119, 3, 44, 85, 157, 167, 208, 194, 109,
			150, 93, 134, 175,
		],
		"values": [0.72, 0.23, 0.81],
	},
	{
		"kind": "analog-70",
		"frame": 30,
		"expected": [
			0, 37, 96, 60, 81, 154, 138, 141, 233, 131, 16, 130, 173, 85, 73, 85, 160,
			156, 121, 104, 126,
		],
		"values": [0.72],
	},
] as const;
describe("seekable signal effects", () => {
	it.each(
		samples
	)("matches sampled $kind reference pixels and responds to every slider", ({
		kind,
		frame,
		expected,
		values,
	}) => {
		const args = { input, seconds: frame / 24 };
		const settings = { width, height, kind, values };
		const draw = createSignal(settings);
		const out = draw(args);
		for (const [j, p] of positions.entries())
			expect(Math.abs(out[p] - expected[j])).toBeLessThanOrEqual(1);
		draw({ input, seconds: 0 });
		expect(draw(args)).toEqual(out);
		for (const index of values.keys()) {
			const adjusted = values.map((v, i) => (i === index ? 0 : v));
			const changed = createSignal({ ...settings, values: adjusted });
			expect(changed(args)).not.toEqual(out);
		}
	});
	it.each(samples)("preserves the input and alpha on odd-sized $kind images", ({
		kind,
	}) => {
		const bytes = input.slice(0, 13 * 17 * 4);
		for (let i = 3; i < bytes.length; i += 4) bytes[i] = i % 251;
		const before = bytes.slice();
		const out = createSignal({ kind, width: 13, height: 17 })({
			input: bytes,
			seconds: 1.42,
		});
		expect(out.length).toBe(bytes.length);
		expect(bytes).toEqual(before);
		for (let i = 3; i < bytes.length; i += 4) expect(out[i]).toBe(bytes[i]);
	});
	it("keeps ripple neutral at zero power", () => {
		const draw = createSignal({
			width,
			height,
			kind: "ripple-rgb",
			values: [0.5, 0, 0.8],
		});
		expect(draw({ input, seconds: 0.25 })).toEqual(input);
	});
	it("rejects invalid frames before processing", () => {
		const kind = "edge-glitch";
		expect(() => createSignal({ width: 0, height, kind })).toThrow(RangeError);
		const draw = createSignal({ width, height, kind });
		expect(() => draw({ input, seconds: -1 })).toThrow(RangeError);
		expect(() => draw({ input, seconds: Number.NaN })).toThrow(RangeError);
		expect(() => draw({ input: input.slice(1), seconds: 0 })).toThrow(
			RangeError
		);
	});
});
