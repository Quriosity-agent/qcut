// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createPulse } from "../qcut-independent-effect/pulse.js";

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
		"kind": "shake-flash",
		"frame": 73,
		"expected": [
			135, 202, 134, 184, 234, 148, 255, 227, 199, 150, 205, 154, 250, 222, 179,
			224, 183, 247, 219, 252, 204,
		],
		"values": [0.72, 0.23, 0.81, 0.34],
	},
	{
		"kind": "vertical-pulse",
		"frame": 54,
		"expected": [
			24, 76, 101, 175, 232, 48, 228, 233, 127, 52, 92, 110, 213, 218, 113, 208,
			120, 165, 139, 182, 189,
		],
		"values": [0.72, 0.23, 0.81, 0.34],
	},
] as const;
describe("seekable pulse effects", () => {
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
		const draw = createPulse(settings);
		const out = draw(args);
		for (const [j, p] of positions.entries())
			expect(Math.abs(out[p] - expected[j])).toBeLessThanOrEqual(1);
		draw({ input, seconds: 0 });
		expect(draw(args)).toEqual(out);
		for (const index of values.keys()) {
			const adjusted = values.map((v, i) => (i === index ? 0 : v));
			const changed = createPulse({ ...settings, values: adjusted });
			expect(changed(args)).not.toEqual(out);
		}
	});
	it.each(samples)("preserves the input and alpha on odd-sized $kind images", ({
		kind,
	}) => {
		const bytes = input.slice(0, 13 * 17 * 4);
		for (let i = 3; i < bytes.length; i += 4) bytes[i] = i % 251;
		const before = bytes.slice();
		const out = createPulse({ kind, width: 13, height: 17 })({
			input: bytes,
			seconds: 1.42,
		});
		expect(out.length).toBe(bytes.length);
		expect(bytes).toEqual(before);
		for (let i = 3; i < bytes.length; i += 4) expect(out[i]).toBe(bytes[i]);
	});
	it("restores neutral frames after the flash and respects zero controls", () => {
		const kind = "shake-flash";
		const draw = createPulse({ width, height, kind });
		const args = { input, seconds: 0.3 };
		expect(draw(args)).not.toEqual(input);
		expect(draw({ input, seconds: 1 })).toEqual(input);
		expect(
			createPulse({ kind, width, height, values: [0.3, 0, 0, 0] })(args)
		).toEqual(input);
	});
	it("loops the vertical pulse at 38 ticks", () => {
		const draw = createPulse({ width, height, kind: "vertical-pulse" });
		const args = { input, seconds: 10 / 16 };
		expect(draw(args)).not.toEqual(input);
		expect(draw({ input, seconds: 48 / 16 })).toEqual(draw(args));
	});
	it("rejects invalid frames before processing", () => {
		const kind = "shake-flash";
		expect(() => createPulse({ width: 0, height, kind })).toThrow(RangeError);
		const draw = createPulse({ width, height, kind });
		expect(() => draw({ input, seconds: -1 })).toThrow(RangeError);
		expect(() => draw({ input, seconds: Number.NaN })).toThrow(RangeError);
		expect(() => draw({ input: input.slice(1), seconds: 0 })).toThrow(
			RangeError
		);
	});
});
