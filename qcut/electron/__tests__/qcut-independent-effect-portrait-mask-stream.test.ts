// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CAMERA_PORTRAITS } from "../qcut-independent-effect/camera-portrait-presets.js";
import { PORTRAIT_ERASERS } from "../qcut-independent-effect/portrait-eraser-presets.js";
import { portraitMaskStream } from "../qcut-independent-effect/portrait-mask-stream.js";
import { PORTRAIT_STROBE } from "../qcut-independent-effect/portrait-strobe-presets.js";

const first = { width: 2, height: 2 };
const mask = {
	...first,
	orientation: "top-left" as const,
	bytes: Uint8Array.of(125, 0, 0, 20),
};
const empty = { ...mask, bytes: new Uint8Array(4) };
describe("portrait matte uploads", () => {
	it("preserves the eraser texture across missing subjects but clears the ordinary matte", () => {
		const eraser = portraitMaskStream({ first, profile: PORTRAIT_ERASERS[0] });
		const ordinary = portraitMaskStream({ first, profile: PORTRAIT_STROBE[0] });
		if (!eraser || !ordinary) throw new Error("Missing portrait streams.");
		for (const plane of [eraser, ordinary]) {
			plane.update({ mask });
			expect(plane.data.readUInt32LE()).toBe(0x7d7d7d7d);
			expect(plane.data.readUInt32LE(12)).toBe(0x14141414);
			plane.update({ mask: empty });
		}
		expect(eraser.data.readUInt32LE()).toBe(0x7d7d7d7d);
		expect(ordinary.data.some(Boolean)).toBe(false);
	});
	it("converts primary camera masks once and rejects dimension, length and orientation changes", () => {
		const profile = CAMERA_PORTRAITS[0];
		expect(portraitMaskStream({ profile })).toBe(undefined);
		const plane = portraitMaskStream({ first, profile });
		if (!plane) throw new Error("Missing camera stream.");
		expect(() => plane.update({ mask })).toThrow();
		const bottom = { ...mask, orientation: "bottom-left" as const };
		plane.update({ mask: bottom });
		expect(plane.data.readUInt32LE(4)).toBe(0x14141414);
		expect(plane.data.readUInt32LE(8)).toBe(0x7d7d7d7d);
		expect(() => plane.update({ mask: { ...bottom, width: 1 } })).toThrow();
		expect(() =>
			plane.update({ mask: { ...bottom, bytes: new Uint8Array(2) } })
		).toThrow();
	});
});
