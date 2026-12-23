// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createPlateClock } from "../qcut-independent-effect/plate.js";
import {
	layerSpeed,
	layerVideoClock,
} from "../qcut-independent-effect/layer-session.js";
import { trackValue } from "../qcut-independent-effect/layer-keys.js";
import { LAYER_DISTORTION_PRESETS } from "../qcut-independent-effect/layer-distortion-presets.js";

describe("layer time and video displacement", () => {
	it("samples the same side of a narrow curve step on long timelines", () => {
		const speed = layerSpeed({ speed: 0.72 });
		expect(speed).toBe(1.58);
		const time = ((Math.round((2425 / 24) * 1e6) / 1e6) * speed) % 3;
		const sample = trackValue({
			keys: [{ start: 0, end: 1.168438, from: 0, to: -0.22 }],
			time,
		});
		expect(sample).toBeCloseTo(-0.12717846, 7);
		expect(layerSpeed({ initialSpeed: 0.6 })).toBe(0.6);
	});
	it("keeps the last two video steps on the same side of native half-frame boundaries", () => {
		const profile = LAYER_DISTORTION_PRESETS.find(
			(p) => p.kind === "error-dialog"
		)?.clips[0];
		if (!profile) throw new Error("Missing dialog layer.");
		const draw = layerVideoClock({ clip: profile, timing: {}, frameRate: 24 });
		const retimed = layerVideoClock({
			clip: profile,
			timing: { initialSpeed: 1.8007 },
			frameRate: 24,
		});
		expect(retimed({ seconds: 39 / 24 }).index).toBe(86);
		expect(retimed({ seconds: 79 / 24 }).index).toBe(87);
		expect(() =>
			layerVideoClock({
				clip: { ...profile, playableFrames: 90 },
				timing: {},
				frameRate: 24,
			})
		).toThrow(/duration/);
		for (const [seconds, index] of [
			[2.995, 86],
			[2.8923656, 86],
			[2.8885656, 85],
			[2.29053, 68],
			[0.8860416, 25],
			[3, 0],
			[0, 0],
		]) {
			expect(draw({ seconds }).index).toBe(index);
		}
	});
	it("uses a single priming frame across mask loops with non-integer speed", () => {
		const profile = LAYER_DISTORTION_PRESETS.find(
			(p) => p.kind === "glass-reflection"
		)?.clips[0];
		if (!profile) throw new Error("Missing reflection mask.");
		const draw = createPlateClock({
			profile,
			frameRate: 24,
			value: 0.72,
			primeOnce: true,
		});
		for (const [frame, index] of [
			[1, 1],
			[46, 1],
			[47, 2],
			[45, 73],
			[46, 1],
			[0, 0],
		])
			expect(draw({ seconds: frame / 24 }).index).toBe(index);
	});
});
