// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sequenceNames } from "../qcut-independent-effect/sequence-stream.js";

describe("material sequence files", () => {
	const profile = { prefix: "light.", frames: 3, digits: 4, startIndex: 9 };
	it("includes a verified unnumbered lead frame before the numbered sequence", () => {
		const first = { prefix: "A_", frames: 3, unnumberedFirst: true };
		expect(sequenceNames({ profile: first })).toEqual([
			"A_.png",
			"A_0.png",
			"A_1.png",
		]);
		expect(
			sequenceNames({ profile: { ...first, startIndex: 9, digits: 2 } })
		).toEqual(["A_.png", "A_09.png", "A_10.png"]);
		for (const override of [
			{ prefix: "../B" },
			{ frames: 1 },
			{ frames: NaN },
			{ singleFile: true },
			{ fileNumbers: [1, 2, 3] },
			{ numberWidths: [1, 2, 3] },
		]) {
			expect(() =>
				sequenceNames({ profile: { ...first, ...override } })
			).toThrow(/lead frame/);
		}
	});
	it("retains default PNG names across digit boundaries", () => {
		expect(sequenceNames({ profile })).toEqual([
			"light.0009.png",
			"light.0010.png",
			"light.0011.png",
		]);
	});
	it("resolves irregular source numbering without accepting arbitrary filenames", () => {
		const mixed = {
			prefix: "dyj",
			frames: 3,
			startIndex: 9,
			numberWidths: [2, 3, 2],
		};
		expect(sequenceNames({ profile: mixed })).toEqual([
			"dyj09.png",
			"dyj010.png",
			"dyj11.png",
		]);
		for (const numberWidths of [
			[2, 2],
			[1, 0, 2],
			[1, 2.5, 2],
			[2, 128, 2],
		])
			expect(() =>
				sequenceNames({ profile: { ...mixed, numberWidths } })
			).toThrow("widths");
	});
	it("reuses the verified texture loader for unnumbered single sprites", () => {
		const image = { singleFile: true, frames: 1, prefix: "hat_red" };
		expect(sequenceNames({ profile: image })).toEqual(["hat_red.png"]);
		expect(sequenceNames({ profile: { ...image, prefix: "11~1" } })).toEqual([
			"11~1.png",
		]);
		for (const invalid of [
			{ frames: 2 },
			{ prefix: "../hat" },
			{ prefix: "~/hat" },
			{ prefix: "11~1.png" },
			{ prefix: "" },
			{ startIndex: 1 },
			{ fileNumbers: [1] },
			{ numberWidths: [1] },
		]) {
			expect(() =>
				sequenceNames({ profile: { ...image, ...invalid } })
			).toThrow("Invalid static");
		}
	});
	it("supports ordered JPEG strips with repeated source frames", () => {
		expect(
			sequenceNames({
				profile: { ...profile, extension: "jpg", fileNumbers: [82, 7, 82] },
			})
		).toEqual(["light.0082.jpg", "light.0007.jpg", "light.0082.jpg"]);
	});
	it("rejects unexpected suffixes from untyped callers", () => {
		expect(() =>
			sequenceNames({ profile: { ...profile, extension: "../jpg" as "jpg" } })
		).toThrow("Invalid texture sequence format");
	});
});
