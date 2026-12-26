// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	createChalkReader,
	chalkPositions,
} from "../qcut-independent-effect/chalk-outline.js";
import { spriteStream } from "../qcut-independent-effect/contour-sprites.js";

const upright = { maskWidth: 128, maskHeight: 224 };
describe("crayon contour processing", () => {
	it.each([
		{
			x: 4,
			y: 0,
			level: 1,
			points: 32,
			start: [8, 2],
			minX: 7,
			minY: 2,
			maxX: 17,
			maxY: 12,
		},
		{
			x: 7,
			y: 0,
			level: 1,
			points: 32,
			start: [12, 2],
			minX: 11,
			minY: 2,
			maxX: 21,
			maxY: 12,
		},
		{
			x: 64,
			y: 64,
			level: 1,
			points: 32,
			start: [87, 86],
			minX: 86,
			minY: 86,
			maxX: 96,
			maxY: 96,
		},
		{
			x: 64,
			y: 64,
			level: 255,
			points: 40,
			start: [86, 85],
			minX: 85,
			minY: 85,
			maxX: 97,
			maxY: 97,
		},
		{
			x: 0,
			y: 0,
			level: 255,
			points: 36,
			start: [3, 2],
			minX: 2,
			minY: 2,
			maxX: 13,
			maxY: 13,
		},
		{
			x: 4,
			y: 6,
			level: 1,
			points: 34,
			start: [8, 10],
			minX: 7,
			minY: 10,
			maxX: 18,
			maxY: 20,
		},
	])("rounds then dilates coverage $level at ($x, $y)", ({
		x,
		y,
		level,
		points,
		start,
		...bounds
	}) => {
		const reader = createChalkReader(upright);
		const mask = new Uint8Array(128 * 224);
		mask[y * 128 + x] = level;
		const contours = reader.read({ mask });
		expect(contours).toHaveLength(1);
		expect(contours[0]).toMatchObject(bounds);
		expect(contours[0].points).toHaveLength(points * 2);
		expect(contours[0].points.slice(0, 2)).toEqual(start);
		mask.fill(0);
		expect(reader.read({ mask })).toEqual([]);
	});
	it.each([
		upright,
		{ maskWidth: 256, maskHeight: 128 },
		{ maskWidth: 128, maskHeight: 256 },
		{ maskWidth: 128, maskHeight: 128 },
	])("preserves both edge subjects at $maskWidth × $maskHeight", ({
		maskWidth,
		maskHeight,
	}) => {
		const { width, height, read } = createChalkReader({
			maskWidth,
			maskHeight,
		});
		const mask = new Uint8Array(maskWidth * maskHeight);
		mask[0] = 255;
		mask[mask.length - 1] = 255;
		const contours = read({ mask });
		expect(contours).toHaveLength(2);
		expect(contours[0].minY).toBeGreaterThan(contours[1].maxY);
		const { slots, bytes } = spriteStream({
			capacity: 64,
			stride: 5,
			vertexBody: "",
		});
		const params = { contours, width, height, slots, size: 0.03 };
		const { count, length } = chalkPositions(params);
		expect(length).toBe(35);
		expect(count).toBe(38);
		expect(slots[0]).toBeLessThan(slots[3]);
		expect(slots[1]).toBeLessThan(slots[4]);
		expect(slots[2]).toBe(1.5);
		expect(bytes.readFloatLE(5 * 4)).toBe(slots[5]);
		expect(
			chalkPositions({ ...params, slots: slots.subarray(0, 14) }).count
		).toBe(2);
		expect(chalkPositions({ ...params, contours: [] })).toEqual({
			length: 0,
			count: 0,
		});
	});
	it("validates the mask before allocating or tracing", () => {
		for (const maskWidth of [0, NaN, 129, 144.5, 272]) {
			expect(() => createChalkReader({ maskWidth, maskHeight: 128 })).toThrow(
				RangeError
			);
		}
		const { read } = createChalkReader(upright);
		expect(() => read({ mask: new Uint8Array(128) })).toThrow(RangeError);
	});
});
