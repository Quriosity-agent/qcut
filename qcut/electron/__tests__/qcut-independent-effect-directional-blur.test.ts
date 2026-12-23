// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	createDirectionalBlur,
	type DirectionalBlurKind,
} from "../qcut-independent-effect/directional-blur.js";
const width = 160,
	height = 120;
const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
	i % 4 === 3 ? i % 256 : (Math.floor(i / 4) % 17) * 15
);
function draw({
	kind,
	value,
	secondaryValue,
	seconds = 0.5,
}: {
	kind: DirectionalBlurKind;
	value?: number;
	secondaryValue?: number;
	seconds?: number;
}) {
	return createDirectionalBlur({ width, height, kind, value, secondaryValue })({
		input,
		seconds,
	});
}
describe("directional blurs", () => {
	const vectors: [DirectionalBlurKind, number[]][] = [
		["vertical-blur", [50, 65, 80, 148, 107, 110, 119]],
		["slant-blur", [56, 66, 79, 157, 140, 132, 121]],
		["blur-open", [38, 48, 61, 155, 125, 112, 125]],
		["blur-close", [13, 26, 41, 179, 87, 72, 104]],
		["motion-blur", [94, 101, 106, 132, 110, 108, 90]],
	];
	it.each(
		vectors
	)("samples the center and clamped edges of %s", (kind, expected) => {
		const original = input.slice();
		const out = draw({ kind });
		expect([0, 1, 2, 81, 1500, 12345, 19199].map((i) => out[4 * i])).toEqual(
			expected
		);
		expect(out.every((v, i) => i % 4 !== 3 || v === input[i])).toBe(true);
		expect(input.every((v, i) => v === original[i])).toBe(true);
	});
	it("keeps the packaged vertical step at either initial slider endpoint", () => {
		const kind = "vertical-blur";
		expect(draw({ kind, value: 0 })).toEqual(draw({ kind, value: 1 }));
	});
	it("distinguishes implicit motion from the explicit symmetric pass", () => {
		const kind = "motion-blur";
		expect(draw({ kind })[0]).toBe(94);
		expect(draw({ kind, value: 1 })[0]).toBe(91);
		expect(draw({ kind, secondaryValue: 0 })).toEqual(input);
	});
	it("opens and closes at complementary positions with independent speed and strength", () => {
		const kind = "blur-open";
		expect(draw({ kind, value: 1 })).toEqual(
			draw({ kind: "blur-close", value: 1 })
		);
		expect(draw({ kind, seconds: 2 })).toEqual(input);
		expect(draw({ kind, seconds: 2, value: 0 })[0]).toBe(25);
		expect(draw({ kind, secondaryValue: 0 })).toEqual(input);
	});
	it("rotates a slanted pass and accepts zero blur", () => {
		const kind = "slant-blur";
		expect(draw({ kind, value: 0 })).toEqual(input);
		expect(draw({ kind, secondaryValue: 0.75 })[0]).not.toBe(draw({ kind })[0]);
	});
	it("does not alias the scratch buffer across frames", () => {
		const render = createDirectionalBlur({ kind: "blur-open", width, height });
		const first = render({ input, seconds: 0 });
		render({ input, seconds: 1 });
		expect(first).toEqual(draw({ kind: "blur-open", seconds: 0 }));
		expect(() => render({ input: input.subarray(4), seconds: 0 })).toThrow();
	});
});
