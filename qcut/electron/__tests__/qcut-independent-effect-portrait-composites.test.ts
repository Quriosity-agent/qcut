// @vitest-environment node
import { describe, it, expect } from "vitest";
import { primedClipFrame } from "../qcut-independent-effect/clip-clock.js";
import {
	collageGraph,
	collageTime,
} from "../qcut-independent-effect/portrait-collage.js";
import { PORTRAIT_COLLAGES } from "../qcut-independent-effect/portrait-collage-presets.js";
import { rayFrame } from "../qcut-independent-effect/portrait-rays.js";
import { matteSampler } from "../qcut-independent-effect/matte-resize.js";
import { createStripReader } from "../qcut-independent-effect/matte-strip.js";
import { portraitLayout } from "../qcut-independent-effect/vision-session.js";

describe("portrait composite clocks", () => {
	it.each([
		{
			fps: 24,
			indices: [
				[0, 0],
				[2, 1],
				[71, 70],
				[72, 0],
				[141, 69],
				[142, 0],
				[144, 2],
				[213, 0],
				[284, 71],
				[285, 0],
				[294, 9],
				[355, 0],
				[497, 71],
				[511, 13],
			],
		},
		{
			fps: 30,
			indices: [
				[10, 7],
				[87, 69],
				[89, 0],
				[99, 8],
				[177, 71],
				[178, 0],
				[192, 12],
				[266, 71],
				[276, 7],
			],
		},
		{
			fps: 4,
			indices: [
				[2, 11],
				[8, 47],
				[12, 0],
				[24, 1],
				[60, 4],
				[72, 6],
				[84, 6],
				[118, 68],
			],
		},
	])("matches the captured spotlight plate across seeks at $fps fps", ({
		fps,
		indices,
	}) => {
		for (const [frame, index] of indices.toReversed()) {
			expect(rayFrame({ frameRate: fps, seconds: frame / fps })).toBe(index);
		}
	});
	it("holds the final tear instead of replaying its first sheet", () => {
		expect(collageTime({ seconds: 0.5199998 })).toBe(0.52);
		expect(collageTime({ seconds: 12.5 })).toBe(3);
		expect(() =>
			collageGraph({
				width: 480,
				height: 640,
				shaders: [],
				profile: PORTRAIT_COLLAGES[0],
				script: Buffer.alloc(0),
			})
		).toThrow(/material/);
	});
	it("rejects invalid presentation clocks before sampling", () => {
		const position = () => ({ lap: 0, offset: 1 });
		for (const n of [0, -1, Number.NaN, Infinity]) {
			expect(() =>
				primedClipFrame({ seconds: 0, frameRate: n, period: 1, position })
			).toThrow(RangeError);
		}
		expect(() => rayFrame({ seconds: -0.1, frameRate: 30 })).toThrow(
			RangeError
		);
	});
});
describe("video mask layout and contour strips", () => {
	it.each([
		[1080, 1920, 288, 512],
		[1920, 1080, 512, 288],
		[480, 640, 288, 384],
		[800, 1104, 288, 400],
		[514, 1070, 288, 592],
		[200, 900, 288, 1296],
	])("sizes a %ix%i video mask before starting the worker", (width, height, mw, mh) => {
		const layout = portraitLayout({ width, height, short: 360, video: true });
		expect(layout.input).toEqual({ width, height });
		expect(layout.mask).toEqual({ width: mw, height: mh });
		expect(layout.sample).toBeUndefined();
	});
	it("rejects unbounded mask aspects before allocation", () => {
		expect(() =>
			portraitLayout({ width: 4096, height: 20, short: 360, video: true })
		).toThrow(RangeError);
	});
	it("reuses the sample buffer without retaining a previous mask", () => {
		const sample = matteSampler({
			input: { width: 4, height: 4 },
			output: { width: 2, height: 2 },
		});
		const mask = Uint8Array.from({ length: 16 }, (_, i) => i);
		const resized = sample({ mask });
		expect([...resized]).toEqual([3, 5, 11, 13]);
		expect(sample({ mask: mask.fill(0) })).toBe(resized);
		expect([...resized]).toEqual([0, 0, 0, 0]);
		expect(() => sample({ mask: new Uint8Array(17) })).toThrow(RangeError);
	});
	it("closes disconnected silhouettes without drawing bridges or stale vertices", () => {
		const read = createStripReader({
			width: 128,
			height: 228,
			expand: 4,
			radius: 1.536,
			smooth: 3,
		});
		const bytes = new Uint8Array(128 * 228);
		for (let y = -35; y <= 35; y++) {
			const edge = Math.round(20 * Math.sqrt(1 - (y / 35) ** 2));
			for (const center of [30, 98]) {
				const origin = (y + 90) * 128 + center;
				bytes.fill(255, origin - edge, origin + edge + 1);
			}
		}
		const slots = new Float32Array(16384 * 5);
		const count = read({ bytes, slots });
		expect(count).toBeGreaterThan(4);
		const stops = [];
		for (let i = 0; i < count; i++) if (slots[i * 5 + 4] === 0) stops.push(i);
		expect(stops).toHaveLength(2);
		expect(stops[1]).toBe(count - 1);
		expect(slots.slice(5 * stops[0], 5 * stops[0] + 4)).toEqual(
			slots.slice(0, 4)
		);
		expect(slots.slice(0, 5 * count).every(Number.isFinite)).toBe(true);
		expect(() => read({ bytes, slots: new Float32Array(5) })).toThrow(
			/capacity/
		);
		expect(() => read({ bytes: bytes.subarray(1), slots })).toThrow(/mask/);
		expect(read({ bytes: bytes.fill(0), slots })).toBe(0);
	});
});
