// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	focusSquare,
	photoClock,
} from "../qcut-independent-effect/face-photo.js";
import { PHOTO_FACE } from "../qcut-independent-effect/face-photo-presets.js";

const animation = Buffer.from(`local ae_keyframes={
 ["AE_Transform_77-trs#opacity#number"]={
   {{0,0,1,1},{1,1.04},{{100},{0}},{6417},{2}},
   {{0,0,1,1},{1.04,1.4},{{0},{100}},{6417},{2}}
 },
 ["AE_Transform_76-trs#opacity#number"]={
   {{.33333333,0,.66666667,1},{1,1.04},{{0},{80}},{6417},{0}},
   {{.33333333,0,.66666667,1},{1.04,1.36},{{80},{0}},{6417},{0}}
 }
}`);

describe("simulated camera", () => {
	it("keeps grid, blur and shutter controls in package order", () => {
		expect([
			PHOTO_FACE.slider,
			PHOTO_FACE.secondarySlider,
			...(PHOTO_FACE.extraControls ?? []).map((v) => v.key),
		]).toEqual(
			["blur", "range", "intensity", "texture", "speed", "size"].map(
				(key) => "effects_adjust_" + key
			)
		);
		expect(PHOTO_FACE.requiresMatte).toBe(false);
		expect(PHOTO_FACE.images.map((v) => v.width)).toEqual([
			960, 960, 540, 960, 540, 326,
		]);
	});
	it("uses the compact detector's integer span for each 1080×1920 focus plane", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 240, y: 320 }));
		points[0] = { x: 120, y: 270 };
		points[32] = { x: 327, y: 270 };
		points[46] = { x: 225, y: 208 };
		const frame = { sample: { points }, width: 480, height: 640 };
		const pose = focusSquare(frame);
		expect(pose.x).toBeCloseTo(672 / 1440);
		expect(pose.y).toBeCloseTo(0.675);
		expect(pose.scaleX).toBeCloseTo((326 * 4 * (0.5 + (2 * 72) / 168)) / 1080);
		expect(pose.scaleY).toBeCloseTo((326 * 4 * (0.5 + (2 * 72) / 168)) / 1920);
	});
	it("hides a missing slot and limits only the horizontal center", () => {
		const canvas = { width: 480, height: 640 };
		expect(focusSquare(canvas)).toEqual({ scale: 0 });
		for (const x of [0, 480]) {
			const points = Array.from({ length: 106 }, () => ({ x, y: 16 }));
			expect(focusSquare({ ...canvas, sample: { points } })).toMatchObject({
				x: x === 0 ? 0.1 : 0.9,
				y: 0.975,
			});
		}
	});
	it("holds the background through the shutter and resumes after looping", () => {
		const frame = photoClock({ animation, speed: 1 });
		const duration = 5;
		expect(frame({ seconds: 0.51, duration }).capture).toBe(true);
		expect(frame({ seconds: 0.625, duration })).toMatchObject({
			capture: false,
			opacity: 0,
		});
		expect(frame({ seconds: 0.52, duration }).flash).toBeCloseTo(0.8);
		expect(frame({ seconds: 0.71, duration }).capture).toBe(true);
		expect(frame({ seconds: 2.125, duration }).capture).toBe(false);
	});
	it("uses the host preroll minimum and the clip end for the last 300 ms", () => {
		const frame = photoClock({ animation });
		expect(frame({ seconds: 1.75, duration: 2 }).fade).toBe(1);
		expect(frame({ seconds: 2.65, duration: 2.7 }).fade).toBeCloseTo(0.5);
		expect(frame({ seconds: 95 / 24, duration: 4 }).fade).toBeCloseTo(
			1 / 7.2,
			5
		);
		expect(frame({ seconds: 6.4, duration: 8 }).fade).toBe(1);
		expect(frame({ seconds: 8, duration: 8 }).fade).toBe(0);
	});
	it("rejects a clip missing either authored opacity track", () => {
		expect(() =>
			photoClock({ animation: Buffer.from("local ae_keyframes = {}") })
		).toThrow();
	});
});
