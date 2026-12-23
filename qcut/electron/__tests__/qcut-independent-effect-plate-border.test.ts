// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { selectPlateSource } from "../qcut-independent-effect/plate-variants.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";
import {
	createPlateClock,
	compositePlate,
} from "../qcut-independent-effect/plate.js";
function preset({ kind }: { kind: string }) {
	const entry = PLATE_PRESETS.find((p) => p.kind === kind);
	if (!entry) throw new Error("Missing plate");
	return entry;
}
describe("frame decorations", () => {
	it("uses a separate scale for each frame asset", () => {
		const profile = preset({ kind: "silk-frame" });
		expect(selectPlateSource({ profile, width: 3, height: 4 }).zoom).toBe(1);
		expect(selectPlateSource({ profile, width: 16, height: 9 }).zoom).toBe(
			1.02
		);
		expect(selectPlateSource({ profile, width: 9, height: 16 }).zoom).toBe(
			1.05
		);
		expect(profile.extraControls?.[0]?.key).toBe(
			"effects_adjust_background_animation"
		);
	});
	it("matches sampled native half-frame choices and terminal holds", () => {
		for (const kind of ["lantern-frame", "spring-prayer", "labour-day"]) {
			const profile = preset({ kind });
			const clock = createPlateClock({ profile, frameRate: 12 });
			expect(
				[1, 5, 7, 9, 19, 21, 23, 25, 33, 43, 45].map(
					(i) => clock({ seconds: i / 12 }).index
				)
			).toEqual([1, 11, 17, 22, 47, 52, 57, 62, 82, 18, 23]);
			const last = createPlateClock({ profile, frameRate: 24, value: 0.781 });
			expect(last({ seconds: 43 / 24 }).index).toBe(89);
		}
	});
	it("uses additive blending without changing the input alpha", () => {
		const input = new Uint8Array([128, 158, 44, 61]);
		const plate = new Uint8Array([129, 26, 11, 255]);
		expect([
			...compositePlate({
				input,
				plate,
				blend: "add",
				packed: false,
				opacity: 1,
			}),
		]).toEqual([255, 184, 55, 61]);
		expect([...input]).toEqual([128, 158, 44, 61]);
	});
	it("uses the packed frame opacity before compositing", () => {
		const yuv = new Uint8Array(48).fill(95);
		yuv.fill(128, 32);
		const sample = createPlateSampler({
			width: 4,
			height: 4,
			textureWidth: 8,
			textureHeight: 4,
			packed: true,
			channelGain: 0,
		});
		expect(sample({ yuv })).toEqual(new Uint8Array(64));
	});
	it("flips the spring bubble row order, with authored fades", () => {
		const yuv = new Uint8Array(24).fill(128);
		yuv.fill(16, 0, 8);
		yuv.fill(235, 8, 16);
		const profile = preset({ kind: "spring-bubbles" });
		const sample = createPlateSampler({
			...profile,
			width: 4,
			height: 4,
			textureWidth: 4,
			textureHeight: 4,
		});
		const pixels = sample({ yuv });
		expect(pixels[0]).toBeGreaterThan(240);
		expect(pixels.at(-4)).toBeLessThan(10);
		const clock = createPlateClock({ profile, frameRate: 25 });
		expect(clock({ seconds: 0 }).opacity).toBe(0);
		expect(clock({ seconds: 0.4 }).opacity).toBe(1);
		expect(clock({ seconds: 2.96 }).opacity).toBe(0);
	});
});
