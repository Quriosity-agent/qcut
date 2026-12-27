// @vitest-environment node
import { describe, expect, it } from "vitest";
import { slideMotion } from "../qcut-independent-effect/portrait-camera.js";
import { PORTRAIT_CAMERAS } from "../qcut-independent-effect/portrait-camera-presets.js";
import { defocusSettings } from "../qcut-independent-effect/portrait-defocus.js";
import {
	reversalImages,
	reversalLayout,
} from "../qcut-independent-effect/portrait-reversal.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const portrait = { width: 1080, height: 1920 };
const start = { seconds: 0, time: 0, duration: 3 };
describe("portrait camera passes", () => {
	it("selects the detector input independently of the final matte resolution", () => {
		const layouts = Object.fromEntries(
			PORTRAIT_CAMERAS.map((profile) => [
				profile.layout,
				matteOptions({ profile }),
			])
		);
		expect(layouts).toMatchObject({
			slide: { backend: "portrait", short: 128 },
			defocus: { backend: "portrait-effect", short: 360 },
			reversal: { backend: "portrait-effect", short: 360 },
		});
	});
	it("keeps the translated image continuous when the tiled axis changes", () => {
		const options = { ...portrait, frameRate: 24 };
		const horizontal = slideMotion({ ...options, values: [0.5, 0.5] });
		expect(horizontal.horizontal).toBe(true);
		expect(horizontal.position(start)).toEqual([0, 0]);
		expect(horizontal.blur(start)).toEqual([40 / 1080, 0]);
		const half = { ...start, seconds: 0.5 };
		expect(horizontal.position(half)[0]).toBeCloseTo(2.8125, 6);
		expect(horizontal.lens(half)[0]).toBeCloseTo(0.0375, 7);
		const vertical = slideMotion({ ...options, values: [0.5, 0.75] });
		expect(vertical.horizontal).toBe(false);
		expect(vertical.position(half)[1]).toBeCloseTo(2.8125, 6);
		for (const angle of [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]) {
			const motion = slideMotion({ ...options, values: [0, angle] });
			expect(Math.abs(motion.slope)).toBeLessThanOrEqual(1);
			expect(motion.position(half).every(Number.isFinite)).toBe(true);
		}
	});
	it("uses the same shake corner after seeking to the same frame", () => {
		const slide = slideMotion({ ...portrait, frameRate: 24, values: [] });
		const next = { ...start, seconds: 1 / 24 };
		expect(slide.offset(start)).toEqual([0.008, -0.008]);
		expect(slide.offset(next)).toEqual([-0.008, -0.008]);
		expect(slide.offset({ ...start, seconds: 0.5 })).toEqual([0, 0]);
		expect(slide.offset(next)).toEqual([-0.008, -0.008]);
	});
	it("distinguishes a fresh scene from zero, partial and maximum CCD adjustments", () => {
		expect(defocusSettings({ values: [] })).toMatchObject({
			samples: 97,
			speed: 0.8,
			soft: 0,
			threshold: 0.7,
			gain: 4,
			filter: 1,
		});
		expect(defocusSettings({ values: [0, 0, 0, 0, 0, 0] })).toMatchObject({
			spread: 0,
			amount: 0,
			soft: 1,
			threshold: 1,
			filter: 0,
		});
		expect(defocusSettings({ values: [0.5, 0.75] })).toMatchObject({
			samples: 60,
			spread: 0.15,
			gain: 4,
		});
		const high = defocusSettings({ values: [1, 1, 1, 1, 1, 1] });
		expect(high).toMatchObject({
			samples: 121,
			amount: 0.5,
			spread: 0,
			speed: 2,
			threshold: -0.25,
			gain: 1,
		});
		expect(high.radius).toBeGreaterThan(
			defocusSettings({ values: [0.99] }).radius
		);
	});
	it.each([
		[720, 1280, 0],
		[480, 640, 1],
		[720, 720, 2],
		[960, 720, 3],
		[1920, 1080, 4],
	])("selects only three matching frame assets at %i x %i", (width, height, index) => {
		const images = Array.from({ length: 18 }, (_, i) => i);
		const size = { width, height };
		expect(reversalLayout(size).index).toBe(index);
		const slot = 3 + 3 * index;
		expect(reversalImages({ ...size, images })).toEqual([
			0,
			1,
			2,
			slot,
			slot + 1,
			slot + 2,
		]);
	});
	it("fits the film opening separately from the full frame and rejects missing assets", () => {
		const layout = reversalLayout(portrait);
		expect(layout.image).toEqual([737.4375, 1311, 548.25, 954]);
		expect(layout.grain.slice(-2)).toEqual([180, 1609.5]);
		expect(reversalLayout({ width: 7, height: 8 }).index).toBe(2);
		expect(() => reversalImages({ ...portrait, images: [1, 2] })).toThrow(
			/plate set/
		);
	});
});
