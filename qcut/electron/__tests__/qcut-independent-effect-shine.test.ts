// @vitest-environment node
import { describe, expect, it } from "vitest";
import { discSampling } from "../qcut-independent-effect/layer-disc-blur.js";
import {
	envelopeAssets,
	isShine,
} from "../qcut-independent-effect/layer-shine.js";
import { LAYER_SHINE_PRESETS } from "../qcut-independent-effect/layer-shine-presets.js";

describe("changing the disc aperture", () => {
	it("uses the sampled radius on a small canvas without rescaling", () => {
		const v = discSampling({ width: 128, height: 72, amount: 15 });
		expect(v).toEqual({
			core: 3,
			edge: 5,
			linear: 1,
			radius: 1.5,
			intensity: 0.1875,
			extent: [128, 72, 128, 72],
		});
	});
	it("restores full size as the opening settles and retains fractional screen dimensions", () => {
		const sample = ({ amount }: { amount: number }) =>
			discSampling({ width: 1080, height: 1920, amount });
		const { extent, radius } = sample({ amount: 15 });
		expect(radius).toBeCloseTo(7.564516129, 7);
		expect(extent.slice(2)).toEqual([364, 646]);
		expect(extent[1] / extent[0]).toBeCloseTo(16 / 9, 10);
		expect(sample({ amount: 0 })).toMatchObject({
			core: 0,
			edge: 0,
			linear: 0,
			radius: 0,
			extent: [1080, 1920, 1080, 1920],
		});
	});
	it("bounds the aperture, sampling and quality settings", () => {
		for (const amount of [-1, 81, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => discSampling({ width: 200, height: 300, amount })).toThrow(
				RangeError
			);
		}
		expect(() =>
			discSampling({ width: 1, height: 1, amount: 80, quality: 1.01 })
		).toThrow(RangeError);
	});
});
describe("the two packed envelope layers", () => {
	it("matches the shape of the seal, paper and backdrop independently", () => {
		for (const [aspect, expected] of [
			["9_16", { image: -6, page: 3, stamp: 5 }],
			["1_1", { image: -1, page: 0, stamp: 4 }],
			["5.8", { image: -5, page: 2, stamp: 7 }],
			["3_4", { image: -4, page: 1, stamp: 6 }],
		] as const)
			expect(
				envelopeAssets({ paper: aspect, seal: aspect, backdrop: aspect })
			).toEqual(expected);
		expect(
			envelopeAssets({ paper: "1_1", seal: "16_9", backdrop: "16_9" })
		).toEqual({ image: -6, page: 0, stamp: 4 });
		expect(() =>
			envelopeAssets({ paper: "missing", seal: "1_1", backdrop: "1_1" })
		).toThrow(/aspect/);
	});
	it("keeps texture and movie dependencies local and hash pinned", () => {
		for (const profile of LAYER_SHINE_PRESETS) {
			expect(isShine(profile.kind)).toBe(true);
			for (const asset of [
				profile.animation,
				profile.fragment,
				...profile.stages,
				...profile.textures,
				...("clips" in profile
					? profile.clips
					: profile.streams.flatMap((s) => s.strips)),
			]) {
				expect(asset.sha256).toMatch(/^[0-9a-f]{64}$/);
				expect(asset.size).toBeGreaterThan(0);
			}
			if ("clips" in profile) {
				expect(profile.clips).toHaveLength(8);
				for (const clip of profile.clips)
					expect(clip).toMatchObject({ packed: true, frames: 72, fps: 24 });
			} else expect(profile.streams[0].strips[0].frames).toBe(90);
		}
		expect(isShine("film-mount")).toBe(false);
	});
});
