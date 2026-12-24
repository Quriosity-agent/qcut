// @vitest-environment node
import { keyedPlateFrame } from "../qcut-independent-effect/layer-video.js";
import { describe, expect, it } from "vitest";
import {
	isPrism,
	nearestPlate,
} from "../qcut-independent-effect/layer-prism.js";
import { LAYER_PRISM_PRESETS } from "../qcut-independent-effect/layer-prism-presets.js";

describe("rainbow flash overlay", () => {
	const { clips } = LAYER_PRISM_PRESETS[0];
	it("chooses the closest encoded aspect in source order", () => {
		expect(isPrism("rainbow-strobe")).toBe(true);
		expect(isPrism("color-lights")).toBe(false);
		expect(nearestPlate({ width: 620, height: 640, clips })).toBe(clips[0]);
		expect(nearestPlate({ width: 1920, height: 1080, clips })).toBe(clips[1]);
		expect(nearestPlate({ width: 1080, height: 1920, clips })).toBe(clips[2]);
		expect(
			nearestPlate({
				width: 3,
				height: 2,
				clips: [clips[0], { ...clips[0], width: 1400 }],
			})
		).toBe(clips[0]);
		expect(() => nearestPlate({ width: 1, height: 1, clips: [] })).toThrow();
		expect(() => nearestPlate({ width: 1, height: 0, clips })).toThrow();
	});
	it("floors the remapped video clock and primes only the first traversal", () => {
		const clip = clips[1];
		expect(
			keyedPlateFrame({ seconds: 0, sourceTime: 0.0147, rate: 1, clip })
		).toBe(0);
		expect(
			keyedPlateFrame({ seconds: 1 / 6, sourceTime: 0.1637, rate: 1, clip })
		).toBe(3);
		expect(
			keyedPlateFrame({ seconds: 1 / 6, sourceTime: 0.1637, rate: 2, clip })
		).toBe(8);
		expect(
			keyedPlateFrame({ seconds: 1.66, sourceTime: 1.665, rate: 2, clip })
		).toBe(9);
		expect(
			keyedPlateFrame({ seconds: 3 + 1 / 6, sourceTime: 0.1637, rate: 1, clip })
		).toBe(4);
	});
});
