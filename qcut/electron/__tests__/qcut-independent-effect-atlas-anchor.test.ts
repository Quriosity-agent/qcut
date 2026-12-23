// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ATLAS_SEQUENCES } from "../qcut-independent-effect/atlas-presets.js";
import { createSequenceBlend } from "../qcut-independent-effect/sequence.js";
import type { SequencePreset } from "../qcut-independent-effect/sequence-presets.js";

function rows({
	width,
	height,
	anchor,
}: {
	width: number;
	height: number;
	anchor: SequencePreset["anchor"];
}) {
	const frame = Uint8Array.from(
		[20, 60, 100, 140].flatMap((value) => [value, 0, 0, 255])
	);
	const input = new Uint8Array(width * height * 4).fill(7);
	const draw = createSequenceBlend({
		width,
		height,
		profile: { anchor, blend: "normal", textureWidth: 2, textureHeight: 2 },
	});
	const output = draw({ input, frame });
	expect([...output].filter((_, i) => i % 4 === 3).every((v) => v === 7)).toBe(
		true
	);
	return [...output].filter((_, i) => i % 4 === 0);
}
describe("anchored atlas sampling", () => {
	it("crops the upper half for landscape but keeps portraits centred", () => {
		expect(rows({ width: 2, height: 1, anchor: "landscapeTop" })).toEqual([
			20, 60,
		]);
		expect(rows({ width: 1, height: 2, anchor: "landscapeTop" })).toEqual([
			40, 120,
		]);
	});
	it("pins the bottom edge and clears no input rows outside the overlay", () => {
		expect(rows({ width: 2, height: 1, anchor: "bottom" })).toEqual([100, 140]);
		expect(rows({ width: 2, height: 3, anchor: "bottom" })).toEqual([
			7, 7, 20, 60, 100, 140,
		]);
	});
	it("applies squared intensity only to the double-scaled screen pass", () => {
		const draw = createSequenceBlend({
			profile: {
				textureWidth: 1,
				textureHeight: 1,
				blend: "screen",
				opacitySquared: true,
			},
			width: 1,
			height: 1,
			secondaryValue: 0.5,
		});
		expect([
			...draw({
				input: Uint8Array.of(0, 0, 0, 44),
				frame: Uint8Array.of(120, 80, 40, 128),
			}),
		]).toEqual([30, 20, 10, 44]);
	});
	it("keeps one-based file numbers separate from the playback clock", () => {
		expect(ATLAS_SEQUENCES.find((v) => v.kind === "disco")?.startIndex).toBe(1);
		expect(
			ATLAS_SEQUENCES.find((v) => v.kind === "sparks")?.startIndex
		).toBeUndefined();
	});
});
