// @vitest-environment node
import { describe, it, expect } from "vitest";
import { cameraPath } from "../qcut-independent-effect/camera-path.js";
import { rewindPlan } from "../qcut-independent-effect/rewind.js";
import { createSweep } from "../qcut-independent-effect/sweep.js";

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
		"kind": "ad-camera",
		"frame": 92,
		"expected": [
			0, 41, 82, 175, 216, 2, 111, 152, 188, 156, 185, 48, 105, 214, 122, 84,
			100, 141, 93, 134, 175,
		],
		"values": [0.72, 0.23, 0.81, 0.34],
	},
	{
		"kind": "rewind-view",
		"frame": 32,
		"expected": [
			141, 31, 62, 146, 63, 62, 64, 105, 112, 126, 55, 96, 182, 77, 90, 149,
			149, 190, 123, 164, 182,
		],
		"values": [0.72],
	},
] as const;
describe("seekable sweep effects", () => {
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
		const draw = createSweep(settings);
		const out = draw(args);
		for (const [j, p] of positions.entries())
			expect(Math.abs(out[p] - expected[j])).toBeLessThanOrEqual(1);
		draw({ input, seconds: 0 });
		expect(draw(args)).toEqual(out);
		for (const index of values.keys()) {
			const adjusted = values.map((v, i) => (i === index ? 0 : v));
			const changed = createSweep({ ...settings, values: adjusted });
			expect(changed(args)).not.toEqual(out);
		}
	});
	it.each(samples)("preserves the input and alpha on odd-sized $kind images", ({
		kind,
	}) => {
		const bytes = input.slice(0, 13 * 17 * 4);
		for (let i = 3; i < bytes.length; i += 4) bytes[i] = i % 251;
		const before = bytes.slice();
		const out = createSweep({ kind, width: 13, height: 17 })({
			input: bytes,
			seconds: 1.42,
		});
		expect(out.length).toBe(bytes.length);
		expect(bytes).toEqual(before);
		for (let i = 3; i < bytes.length; i += 4) expect(out[i]).toBe(bytes[i]);
	});
	it("returns to the first image on a three second loop", () => {
		const draw = createSweep({ kind: "ad-camera", width, height });
		expect(draw({ input, seconds: 0 })).toEqual(input);
		expect(draw({ input, seconds: 0.75 })).not.toEqual(input);
		expect(draw({ input, seconds: 3.75 })).toEqual(
			draw({ input, seconds: 0.75 })
		);
	});
	it("retains the input outside the shifted camera layer", () => {
		const draw = createSweep({
			kind: "ad-camera",
			width,
			height,
			values: [0.5, 0, 1, 0.5],
		});
		const out = draw({ input, seconds: 0 });
		expect(out.slice(0, 64)).toEqual(input.slice(0, 64));
		expect(out.slice(64, 128)).not.toEqual(input.slice(64, 128));
	});
	it("rejects invalid frames before processing", () => {
		const kind = "ad-camera";
		expect(() => createSweep({ width: 0, height, kind })).toThrow(RangeError);
		const draw = createSweep({ width, height, kind });
		expect(() => draw({ input, seconds: -1 })).toThrow(RangeError);
		expect(() => draw({ input, seconds: Number.NaN })).toThrow(RangeError);
		expect(() => draw({ input: input.slice(1), seconds: 0 })).toThrow(
			RangeError
		);
	});
});

it("keeps all shutter samples centered on a stationary camera segment", () => {
	const { poses } = rewindPlan({ width: 480, height: 640 });
	for (const seconds of [0.125, 0.25, 0.5, 0.63]) {
		const samples = poses({ seconds });
		expect(samples).toHaveLength(6);
		for (const { x, y } of samples) expect([x, y]).toEqual([0.5, 0.5]);
	}
});
it("distinguishes a constant point from a returning Bezier arc", () => {
	const point = {
		start: 0.43,
		end: 0.43,
		a: 0.43,
		b: 0.43,
		y: 0.6,
		finishY: 0.6,
	};
	const stationary = cameraPath({ ...point, controlY: [0.6, 0.6] });
	expect(stationary({ factor: 0.92 })).toEqual({ x: 0.43, y: 0.6 });
	const vertical = cameraPath({ ...point, controlY: [0.8, 0.8] });
	expect(vertical({ factor: 0.5 }).y).toBeGreaterThan(0.7);
	const horizontal = cameraPath({ ...point, a: 0.8, b: 0.8 });
	expect(horizontal({ factor: 0.5 }).x).toBeGreaterThan(0.6);
});
