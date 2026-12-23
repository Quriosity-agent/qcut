// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createChannel } from "../qcut-independent-effect/channel.js";

const width = 25,
	height = 21;
const input = Uint8Array.from(
	{ length: width * height * 4 },
	(_, i) => ((i % 7) * 18 + i * 23) % 255
);
const args = { input, seconds: 0.12 };

describe("defocus, sharpen and chromatic glitch", () => {
	it.each([
		{ kind: "defocus", sample: [2, 43, 84, 28, 175, 2, 240, 177, 116] },
		{ kind: "strong-sharpen", sample: [0, 0, 8, 0, 238, 0, 255, 255, 63] },
		{ kind: "rgb-glitch-ii", sample: [0, 41, 157, 1, 128, 2, 240, 183, 114] },
	] as const)("applies all three $kind controls without affecting alpha", ({
		kind,
		sample,
	}) => {
		const draw = createChannel({
			kind,
			width,
			height,
			values: [0.72, 0.23, 0.81],
		});
		const out = draw(args);
		expect([0, 1, 2, 65, 128, 229, 705, 849, 1002].map((i) => out[i])).toEqual(
			sample
		);
		expect(out.every((value, i) => i % 4 !== 3 || value === input[i])).toBe(
			true
		);
	});
	it("keeps the focus point sharp and softens detail at the corners", () => {
		const draw = createChannel({ kind: "defocus", width, height });
		const out = draw(args);
		const center = Math.floor((width * height) / 2) * 4;
		expect(out.slice(center, center + 4)).toEqual(
			input.slice(center, center + 4)
		);
		expect(out.slice(0, 4)).not.toEqual(input.slice(0, 4));
		const bypass = createChannel({
			kind: "defocus",
			width,
			height,
			values: [0, 1, 1],
		});
		expect(bypass(args)).toEqual(input);
	});
	it("leaves neutral chromatic controls independent of sharpness", () => {
		const settings = { kind: "strong-sharpen", width, height } as const;
		const neutral = createChannel({ ...settings, values: [0, 0.5, 0.5] });
		const sharp = createChannel({ ...settings, values: [1, 0.5, 0.5] });
		expect(neutral(args)).toEqual(input);
		expect(sharp(args)).not.toEqual(input);
		const flat = new Uint8Array(input.length).fill(120);
		expect(sharp({ ...args, input: flat })).toEqual(flat);
	});
	it("restores both moving bands when seeking back across a phase boundary", () => {
		const draw = createChannel({ kind: "rgb-glitch-ii", width, height });
		const first = draw(args);
		expect(draw({ input, seconds: 0.5 })).not.toEqual(first);
		expect(draw(args)).toEqual(first);
	});
});
