import { describe, expect, it } from "vitest";
import { applyPortraitAlpha } from "../qcut-independent-effect/portrait-alpha.js";
import type { Portrait } from "../qcut-independent-effect/portrait-assets.js";
import { PORTRAIT_PROFILES } from "../qcut-independent-effect/portrait-presets.js";

const straight = [1, 128, 255, 128];
const byte = [0, 64, 128, 128];
const nearest = [1, 64, 128, 128];

function apply({ kind, layout }: { kind: Portrait["kind"]; layout?: string }) {
	const profile = PORTRAIT_PROFILES.find(
		(p) =>
			p.kind === kind && (!layout || ("layout" in p && p.layout === layout))
	);
	if (!profile) throw new Error("Missing portrait alpha fixture");
	const pixels = Array.from({ length: 4 }, () => Buffer.from(straight));
	applyPortraitAlpha({ profile, pixels });
	return pixels.map((pixel) => [...pixel]);
}

describe("portrait texture alpha", () => {
	it("premultiplies only the final camera plate with byte rounding", () => {
		const result = [straight, straight, straight, byte];
		expect(apply({ kind: "portrait-digital" })).toEqual(result);
		expect(apply({ kind: "portrait-camera", layout: "reversal" })).toEqual(
			result
		);
	});
	it("converts all of the paper layers with byte rounding", () => {
		const result = [byte, byte, byte, byte];
		expect(apply({ kind: "portrait-collage", layout: "torn" })).toEqual(result);
		expect(apply({ kind: "portrait-lumi", layout: "paper-cut" })).toEqual(
			result
		);
	});
	it("preserves the ink palette and uses nearest rounding for paint", () => {
		expect(apply({ kind: "portrait-stroke", layout: "ink" })).toEqual([
			straight,
			straight,
			straight,
			nearest,
		]);
		expect(apply({ kind: "portrait-stroke", layout: "chant" })).toEqual([
			nearest,
			nearest,
			nearest,
			nearest,
		]);
	});
	it("keeps straight color in all electric mask textures", () => {
		expect(apply({ kind: "portrait-voltage" })).toEqual([
			straight,
			straight,
			straight,
			straight,
		]);
	});
});
