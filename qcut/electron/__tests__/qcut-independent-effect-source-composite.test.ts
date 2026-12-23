// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	finishComposite,
	sourceComposite,
} from "../qcut-independent-effect/source-composite.js";

describe("layer output over the live input", () => {
	it("quantizes coverage separately before combining destination alpha", () => {
		const input = Uint8Array.of(21, 18, 18, 128, 21, 18, 18, 80);
		const output = Uint8Array.of(133, 149, 157, 128, 3, 7, 9, 80);
		expect(
			Array.from(finishComposite({ input, output, coverage: "source-alpha" }))
		).toEqual([83, 88, 92, 160, 20, 18, 19, 97]);
	});
	it("preserves additive color in premultiplied data and clamps only after blending", () => {
		const input = Uint8Array.of(200, 80, 90, 255, 12, 13, 14, 15);
		const output = Uint8Array.of(224, 10, 11, 128, 33, 44, 55, 255);
		expect(
			Array.from(finishComposite({ input, output, coverage: "premultiplied" }))
		).toEqual([255, 50, 56, 255, 33, 44, 55, 255]);
	});
	it("checks both frame lengths", () => {
		expect(() =>
			finishComposite({
				input: new Uint8Array(4),
				output: new Uint8Array(8),
				coverage: "source-alpha",
			})
		).toThrow();
		expect(() =>
			finishComposite({
				input: new Uint8Array(3),
				output: new Uint8Array(3),
				coverage: "source-alpha",
			})
		).toThrow();
	});
	it("keeps input bytes intact if a renderer returns an aliased view", async () => {
		const input = Uint8Array.of(255, 0, 0, 128);
		const renderer = sourceComposite({
			session: {
				draw: (frame) => frame.input.subarray(),
				close: async () => {},
			},
			coverage: "source-alpha",
		});
		const result = await renderer.draw({ input, seconds: 0, duration: 1 });
		expect(Array.from(input)).toEqual([255, 0, 0, 128]);
		expect(Array.from(result)).toEqual([255, 0, 0, 160]);
		await renderer.close();
	});
});
