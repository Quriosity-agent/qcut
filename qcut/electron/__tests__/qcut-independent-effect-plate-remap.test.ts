// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	createPlateClock,
	compositePlate,
} from "../qcut-independent-effect/plate.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";

function preset({ kind }: { kind: string }) {
	const result = PLATE_PRESETS.find((item) => item.kind === kind);
	if (!result) throw new Error("Missing plate preset");
	return result;
}
describe("video texture random access", () => {
	it("reconstructs priming across fractional wraps in either seek direction", () => {
		const frameRate = 12;
		const profile = preset({ kind: "shattered-glass" });
		const sequential = createPlateClock({ profile, value: 1 });
		const reference = Array.from({ length: 300 }, (_, j) =>
			sequential({ seconds: j / frameRate })
		);
		const seek = createPlateClock({ profile, frameRate, value: 1 });
		for (const j of [268, 267, 266, 2, 149, 61, 283, 0, 270, 18]) {
			expect(seek({ seconds: j / frameRate })).toEqual(reference[j]);
		}
	});
	it("handles arbitrary seeks for precomposed, packed and looping footage", () => {
		for (const profile of PLATE_PRESETS) {
			const value = 0.72,
				frameRate = 23.976;
			const sequential = createPlateClock({ profile, value });
			const reference = Array.from({ length: 175 }, (_, j) =>
				sequential({ seconds: j / frameRate })
			);
			const seek = createPlateClock({ profile, frameRate, value });
			for (const j of [173, 5, 127, 44, 45, 46, 112, 1, 80, 72, 0]) {
				expect(seek({ seconds: j / frameRate })).toEqual(reference[j]);
			}
		}
	});
	it("distinguishes the edit list duration from the nominal frame rate", () => {
		const profile = preset({ kind: "crystal-spin" });
		expect(profile.fps).toBeCloseTo(91000 / 3034);
		const draw = createPlateClock({ profile, frameRate: 24 });
		expect([30, 58].map((j) => draw({ seconds: j / 24 }).index)).toEqual([
			36, 71,
		]);
	});
	it("preserves the original fireworks clock and the two-sided layer fade", () => {
		const draw = createPlateClock({
			profile: preset({ kind: "fireworks" }),
			frameRate: 24,
		});
		expect(draw({ seconds: 3 }).index).toBe(84);
		expect(draw({ seconds: 0 }).opacity).toBe(0);
		expect(draw({ seconds: 1 }).opacity).toBe(1);
		expect(draw({ seconds: 3 }).opacity).toBeCloseTo(0.45, 2);
	});
	it("allows a zero-speed star plate to freeze", () => {
		const draw = createPlateClock({
			profile: preset({ kind: "starlight" }),
			frameRate: 24,
			value: 0,
		});
		expect(draw({ seconds: 301.2 })).toEqual({ index: 0, opacity: 0 });
	});
});
describe("precomposed video texture", () => {
	it("keeps the intermediate texture rounding separate from its final 101 percent transform", () => {
		const shape = {
			width: 10,
			height: 5,
			textureWidth: 16,
			textureHeight: 8,
			packed: false,
		};
		const yuv = new Uint8Array(192).fill(128);
		for (let j = 0; j < 128; j++) yuv[j] = j % 2 === 0 ? 16 : 235;
		const single = createPlateSampler({ ...shape, zoom: 1.01 })({ yuv });
		const double = createPlateSampler({ ...shape, precompose: true })({ yuv });
		expect(double).not.toEqual(single);
		expect(double).toHaveLength(200);
		expect(() => createPlateSampler({ ...shape, zoom: Number.NaN })).toThrow();
	});
	it("preserves black under color dodge and clamps white", () => {
		const input = Uint8Array.of(0, 80, 119, 213),
			plate = Uint8Array.of(255, 85, 255, 255);
		const result = compositePlate({
			input,
			plate,
			packed: false,
			opacity: 1,
			blend: "color-dodge",
		});
		expect([...result]).toEqual([0, 120, 255, 213]);
	});
	it("applies grain exposure before lighten blending", () => {
		const input = Uint8Array.of(5, 150, 120, 72),
			plate = Uint8Array.of(60, 80, 205, 255);
		const result = compositePlate({
			input,
			plate,
			packed: true,
			opacity: 1,
			blend: "lighten",
			gain: 1.5,
		});
		expect([...result]).toEqual([90, 150, 255, 72]);
	});
});
