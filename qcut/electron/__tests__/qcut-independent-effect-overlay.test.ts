// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	createSequenceBlend,
	sequenceFrameIndex,
} from "../qcut-independent-effect/sequence.js";
import { OVERLAY_SEQUENCES } from "../qcut-independent-effect/overlay-sequences.js";
import { SEQUENCE_PRESETS } from "../qcut-independent-effect/sequence-presets.js";

describe("overlay playback", () => {
	it("truncates the atlas frame rate before seeking", () => {
		const profile = {
			frames: 48,
			fps: 30,
			integerFps: true,
			initialSpeed: 0.5,
		};
		expect(sequenceFrameIndex({ profile, seconds: 1 })).toBe(15);
		expect(sequenceFrameIndex({ profile, seconds: 1.5, value: 0.72 })).toBe(22);
		expect(() =>
			sequenceFrameIndex({ profile, seconds: 1, duration: Number.NaN })
		).toThrow();
	});
	it("rounds the seek clock before stretching without dropping exact boundaries", () => {
		const profile = { frames: 120, fps: 25, stretch: true };
		expect(sequenceFrameIndex({ profile, seconds: 0.5, duration: 4 })).toBe(15);
		expect(
			sequenceFrameIndex({ profile, seconds: 1.25, duration: 2, value: 0.72 })
		).toBe(78);
		expect(
			sequenceFrameIndex({
				profile,
				seconds: 23 / 12,
				duration: 2,
				value: 0.72,
			})
		).toBe(1);
	});
	it("distinguishes a held final frame from a repeating overlay", () => {
		const profile = { frames: 80, fps: 20 };
		expect(sequenceFrameIndex({ profile, seconds: 6 })).toBe(40);
		expect(
			sequenceFrameIndex({ profile: { ...profile, hold: true }, seconds: 6 })
		).toBe(79);
	});
	it("stretches opening sequences after the native three-second minimum", () => {
		const profile = { frames: 120, fps: 30, stretch: true };
		expect(
			[undefined, 2, 3, 6].map((duration) =>
				sequenceFrameIndex({ profile, duration, seconds: 1.5 })
			)
		).toEqual([60, 60, 60, 30]);
	});
	it("uses the source alpha when multiplying premultiplied noise", () => {
		const draw = createSequenceBlend({
			profile: { textureWidth: 1, textureHeight: 1, blend: "multiply" },
			width: 1,
			height: 1,
		});
		const input = Uint8Array.of(50, 100, 200, 77);
		expect([
			...draw({ input, frame: Uint8Array.of(0, 128, 255, 255) }),
		]).toEqual([0, 50, 200, 77]);
		expect([...draw({ input, frame: Uint8Array.of(0, 64, 128, 128) })]).toEqual(
			[25, 75, 200, 77]
		);
	});
	it("registers each localized asset once without inventing controls", () => {
		expect(OVERLAY_SEQUENCES.length).toBeGreaterThan(0);
		for (const item of OVERLAY_SEQUENCES) {
			expect(
				SEQUENCE_PRESETS.filter(
					(row) => row.kind === item.kind || row.effectId === item.effectId
				)
			).toEqual([item]);
			expect(item.secondarySlider).toBeUndefined();
			expect(item.size).toBeLessThan(15 * 1024 * 1024);
		}
		expect(
			OVERLAY_SEQUENCES.find((row) => row.kind === "square-in")?.slider
		).toBe("");
		expect(
			OVERLAY_SEQUENCES.find((row) => row.kind === "spotlight")?.slider
		).toBe("effects_adjust_speed");
	});
});
