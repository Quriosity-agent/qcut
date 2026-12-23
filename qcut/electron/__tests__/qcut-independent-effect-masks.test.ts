// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	circleTime,
	inkLayout,
} from "../qcut-independent-effect/seek-masks.js";
import { sequenceFrameIndex } from "../qcut-independent-effect/sequence.js";
import { sequenceNames } from "../qcut-independent-effect/sequence-stream.js";
import {
	illuminantMatrix,
	temperatureMatrix,
} from "../qcut-independent-effect/plate-temperature.js";

describe("offset and discontinuous texture sequences", () => {
	it.each([
		[0, 116],
		[44, 202],
		[164, 181],
		[644, 93],
		[1044, 106],
		[1324, 141],
		[1484, 198],
		[2084, 88],
		[3284, 127],
	])("keeps the sampled circle mask at portrait frame %d", (frame, mask) => {
		expect(circleTime({ seconds: frame / 24, speed: 0.72 }).mask).toBe(mask);
	});
	it("rejects negative start positions", () => {
		expect(() =>
			sequenceFrameIndex({
				seconds: 1,
				startOffset: -1,
				profile: { frames: 9, fps: 24 },
			})
		).toThrow();
	});
	it("allows numbered gaps and rejects invalid file numbers", () => {
		const profile = { frames: 3, prefix: "ink", digits: 2 };
		expect(
			sequenceNames({ profile: { ...profile, fileNumbers: [2, 4, 5] } })
		).toEqual(["ink02.png", "ink04.png", "ink05.png"]);
		expect(sequenceNames({ profile: { ...profile, startIndex: 7 } })).toEqual([
			"ink07.png",
			"ink08.png",
			"ink09.png",
		]);
		for (const fileNumbers of [
			[1, 2],
			[0, -1, 2],
			[2, 0.5, 3],
			[1, 2, Number.NaN],
		])
			expect(() =>
				sequenceNames({ profile: { ...profile, fileNumbers } })
			).toThrow();
	});
	it.each([
		[1920, 1080, 4, 0],
		[640, 480, 2, 0],
		[720, 720, 0, 0],
		[480, 640, 1, -0.05],
		[1080, 1920, 3, -0.08],
	])("keeps the printed border and writing registered at %dx%d", (width, height, choice, offset) => {
		expect(inkLayout({ width, height })).toMatchObject({ choice, offset });
	});
	it("distinguishes fixed Kelvin white points from the slider curve", () => {
		const matrix = illuminantMatrix({ kelvin: 10500, tint: -0.2 });
		expect(matrix.flat().every(Number.isFinite)).toBe(true);
		expect(matrix).not.toEqual(
			temperatureMatrix({ temperature: -1, tint: -0.2 })
		);
		for (const kelvin of [-1, 0, 1, 1e6, Number.NaN])
			expect(() => illuminantMatrix({ kelvin })).toThrow();
	});
});
