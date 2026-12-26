// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	detailCamera,
	faceAnchor,
} from "../qcut-independent-effect/detail-camera.js";
import { layerPath } from "../qcut-independent-effect/layer-path.js";
import { FOLLOW_PROFILES } from "../qcut-independent-effect/follow-presets.js";

const face = { x: 0.25, y: 0.25, width: 0.25, height: 0.5, roll: 0.6 };
const center = { x: 0.5, y: 0.5 };

describe("video face camera", () => {
	it("keeps the detail shaders out of the image detector profiles", () => {
		const pushes = FOLLOW_PROFILES.filter((entry) => entry.layout === "push");
		expect(pushes).toHaveLength(1);
		for (const profile of pushes) {
			expect(profile.shaders).toHaveLength(2);
			expect(profile.requiresMatte).toBe(false);
			for (const asset of profile.shaders) {
				expect(asset.size).toBeGreaterThan(0);
				expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
			}
		}
	});
	it("eases through loss and keeps crowd mode latched until the next cycle", () => {
		const step = faceAnchor();
		const start = step({ time: 0, faces: [face] });
		expect(start).toEqual({ x: 0.375, y: 0.625 });
		expect(step({ time: 2, faces: [] })).toEqual({
			x: Math.fround(0.3875),
			y: Math.fround(0.6125),
		});
		expect(step({ time: 1, faces: [face, face, face] })).toEqual(start);
		step({ time: 10, faces: [face, face, face, face] });
		expect(step({ time: 11, faces: [face] }).x).toBeGreaterThan(0.39);
		expect(step({ time: 89, faces: [face] })).toEqual(start);
		expect(step({ time: 0, faces: [] })).toEqual(center);
	});
	it("preserves the linear search miss below the last spatial key", () => {
		const points = [
			[0, 0],
			[10, 0],
			[0, 0],
			[10, 0],
		];
		const key = { axis: 0, progress: 1 - 1e-9 };
		const binary = layerPath({ points, dimensions: 2 });
		const linear = layerPath({ points, dimensions: 2, fullRangeOnMiss: true });
		expect(binary(key)).toBeGreaterThan(9.99);
		expect(linear(key)).toBeLessThan(0.001);
		expect(linear({ axis: 0, progress: 1 })).toBe(10);
		expect(linear({ axis: 0, progress: 0.5 })).toBe(
			binary({ axis: 0, progress: 0.5 })
		);
	});
	it("samples 33 inverse transforms over two frames and reads exposure only at the leading edge", () => {
		const seen: number[] = [];
		const tracks = {
			scale: ({ time }: { time: number }) => {
				seen.push(time);
				return 200;
			},
			posX: () => 50,
			posY: () => 50,
			rotate: () => 0,
			exposure: ({ time }: { time: number }) => time,
		};
		const lens = detailCamera({
			width: 1080,
			height: 1920,
			values: [1, 1, 1],
			tracks,
		});
		lens.update({ seconds: 2, faces: [] });
		expect(seen).toHaveLength(33);
		expect(seen[0]).toBeCloseTo(30);
		expect(seen.at(-1)).toBeCloseTo(32);
		expect(lens.exposure()[0]).toBeCloseTo(30);
		expect(lens.matrices()).toHaveLength(297);
		expect(Array.from(lens.matrices().slice(0, 9))).toEqual([
			0.5, 0, 0, 0, 0.5, 0, 270, 480, 1,
		]);
	});
	it("keeps the crop in bounds for a face at the side when zoom is disabled", () => {
		const tracks = {
			scale: () => 210,
			posX: () => 148,
			posY: () => 20,
			rotate: () => 60,
			exposure: () => 0,
		};
		const lens = detailCamera({
			width: 640,
			height: 480,
			values: [0, 0, 0],
			tracks,
		});
		lens.update({ seconds: 1, faces: [face] });
		expect(lens.screen).toEqual([1440, 1080]);
		expect(Array.from(lens.matrices().slice(0, 9))).toEqual([
			1, 0, 0, 0, 1, 0, 0, 0, 1,
		]);
	});
});
