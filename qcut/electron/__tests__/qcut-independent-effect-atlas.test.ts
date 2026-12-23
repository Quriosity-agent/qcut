// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ATLAS_SEQUENCES } from "../qcut-independent-effect/atlas-presets.js";
import { createSequenceBlend } from "../qcut-independent-effect/sequence.js";
import {
	SEQUENCE_PRESETS,
	type SequencePreset,
} from "../qcut-independent-effect/sequence-presets.js";

function sample({
	width,
	height,
	profile,
}: {
	width: number;
	height: number;
	profile: Pick<
		SequencePreset,
		"flipY" | "rotate" | "counterClockwise" | "stretchTexture"
	>;
}) {
	const frame = Uint8Array.from(
		[1, 2, 3, 4, 5, 6].flatMap((value) => [value * 20, 0, 0, 255])
	);
	const input = new Uint8Array(width * height * 4);
	const draw = createSequenceBlend({
		width,
		height,
		profile: { ...profile, blend: "normal", textureWidth: 3, textureHeight: 2 },
	});
	return [...draw({ input, frame })].filter((_, i) => i % 4 === 0);
}
describe("sequence atlas mapping", () => {
	it("rotates only when the target orientation calls for it", () => {
		const profile = { rotate: "portrait" as const };
		expect(sample({ width: 3, height: 2, profile })).toEqual([
			20, 40, 60, 80, 100, 120,
		]);
		expect(sample({ width: 2, height: 3, profile })).toEqual([
			80, 20, 100, 40, 120, 60,
		]);
		expect(
			sample({
				width: 2,
				height: 3,
				profile: { ...profile, counterClockwise: true },
			})
		).toEqual([60, 120, 40, 100, 20, 80]);
	});
	it("uses the opposite row origin when requested", () => {
		expect(sample({ width: 3, height: 2, profile: { flipY: true } })).toEqual([
			80, 100, 120, 20, 40, 60,
		]);
	});
	it("distinguishes stretched texture coordinates from a center crop", () => {
		expect(
			sample({ width: 3, height: 1, profile: { stretchTexture: true } })
		).toEqual([50, 70, 90]);
		expect(sample({ width: 1, height: 2, profile: {} })).toEqual([40, 100]);
		expect(
			sample({ width: 2, height: 2, profile: { stretchTexture: true } })
		).toEqual([25, 55, 85, 115]);
		expect(sample({ width: 2, height: 2, profile: {} })).toEqual([
			30, 50, 90, 110,
		]);
	});
	it("clips channels against adjusted alpha only for masked overlays", () => {
		const draw = ({ alphaFirst }: { alphaFirst: boolean }) =>
			createSequenceBlend({
				profile: {
					textureWidth: 1,
					textureHeight: 1,
					blend: "normal",
					alphaFirst,
				},
				width: 1,
				height: 1,
				secondaryValue: 0.5,
			});
		const pixel = {
			input: Uint8Array.of(0, 0, 0, 33),
			frame: Uint8Array.of(120, 40, 10, 128),
		};
		expect([...draw({ alphaFirst: false })(pixel)]).toEqual([60, 20, 5, 33]);
		expect([...draw({ alphaFirst: true })(pixel)]).toEqual([64, 40, 10, 33]);
	});
	it("registers distinct assets with the matching controls", () => {
		expect(ATLAS_SEQUENCES.length).toBeGreaterThan(0);
		for (const profile of ATLAS_SEQUENCES) {
			expect(
				SEQUENCE_PRESETS.filter(
					(x) => x.kind === profile.kind || x.effectId === profile.effectId
				)
			).toEqual([profile]);
			expect(profile.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(profile.size).toBeLessThan(15 * 1024 * 1024);
		}
		expect(ATLAS_SEQUENCES.find((x) => x.kind === "movie-mood")?.slider).toBe(
			""
		);
		expect(
			ATLAS_SEQUENCES.find((x) => x.kind === "electric-vortex")?.secondarySlider
		).toBeUndefined();
		expect(
			ATLAS_SEQUENCES.find((x) => x.kind === "mist")?.secondarySlider
		).toBe("effects_adjust_background_animation");
	});
});
