// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { selectPlateSource } from "../qcut-independent-effect/plate-variants.js";
import { discZoom } from "../qcut-independent-effect/plate-overlay.js";
import { plateTemperature } from "../qcut-independent-effect/plate-temperature.js";
import { rescalePlate } from "../qcut-independent-effect/plate-sampler.js";

describe("video texture and underlay composition", () => {
	it("uses independent video lengths for the two meteor crops", () => {
		const profile = PLATE_PRESETS.find((x) => x.kind === "meteor");
		if (!profile) throw new Error("Missing meteor effect");
		expect(
			selectPlateSource({ profile, width: 1280, height: 720 }).frames
		).toBe(78);
		expect(
			selectPlateSource({ profile, width: 720, height: 1280 }).frames
		).toBe(76);
	});
	it("keeps the neutral setting exact and alters only RGB at the extremes", () => {
		const bytes = Uint8Array.of(100, 100, 100, 32, 80, 80, 80, 42);
		const frame = bytes.subarray(4);
		plateTemperature({ color: 0.5 })({ frame });
		expect([...frame]).toEqual([80, 80, 80, 42]);
		plateTemperature({ color: 1 })({ frame });
		expect(frame[0]).toBeGreaterThan(frame[2]);
		expect(frame[3]).toBe(42);
		expect([...bytes.subarray(0, 4)]).toEqual([100, 100, 100, 32]);
		const cool = Uint8Array.of(98, 98, 98, 164);
		plateTemperature({ color: 0 })({ frame: cool });
		expect(cool[2]).toBeGreaterThan(cool[0]);
	});
	it("interpolates the disc background independently of the texture clock", () => {
		expect(discZoom({ time: 0 })).toEqual(0.83);
		expect(discZoom({ time: 2 })).toBeCloseTo(0.88, 3);
		expect(discZoom({ time: 2.35 })).toBeGreaterThan(0.99);
		expect(discZoom({ time: 3 })).toBe(1.01);
	});
	it("samples every channel at the center of each target pixel", () => {
		const bitmap = Uint8Array.of(10, 20, 30, 40, 110, 120, 130, 140);
		const frame = rescalePlate({
			bitmap,
			textureWidth: 2,
			textureHeight: 1,
			width: 1,
			height: 1,
			scale: 1,
		});
		expect([...frame]).toEqual([60, 70, 80, 90]);
	});
});
