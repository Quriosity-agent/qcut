// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CAMERA_PORTRAITS } from "../qcut-independent-effect/camera-portrait-presets.js";
import { PORTRAIT_DISTURBANCE } from "../qcut-independent-effect/portrait-disturbance-presets.js";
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
	it("holds the disturbance plate across absent samples and replaces it on reacquisition", () => {
		const profile = PORTRAIT_DISTURBANCE[0];
		const plane = portraitMaskStream({ first, profile });
		if (!plane) throw new Error("Missing disturbance matte.");
		plane.update({ mask: empty });
		expect(plane.data.some(Boolean)).toBe(false);
		plane.update({ mask });
		for (let i = 0; i < 13; i++) plane.update({ mask: empty });
		expect(plane.data.readUInt32LE()).toBe(0x7d7d7d7d);
		const fresh = { ...mask, bytes: Uint8Array.of(0, 99, 10, 0) };
		plane.update({ mask: fresh });
		expect(plane.data.readUInt32LE()).toBe(0);
		expect(plane.data.readUInt32LE(4)).toBe(0x63636363);
		const reset = portraitMaskStream({ first, profile });
		expect(reset?.data.some(Boolean)).toBe(false);
	});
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
