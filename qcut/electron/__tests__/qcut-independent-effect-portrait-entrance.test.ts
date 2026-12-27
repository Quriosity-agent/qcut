// @vitest-environment node
import { describe, it, expect } from "vitest";
import { containerFrame } from "../qcut-independent-effect/clip-clock.js";
import { closePortraitMask } from "../qcut-independent-effect/matte-closing.js";
import {
	polygonMask,
	simplifyOutline,
} from "../qcut-independent-effect/matte-polygon.js";
import {
	entranceTracks,
	entranceGraph,
} from "../qcut-independent-effect/portrait-entrance.js";
import { PORTRAIT_ENTRANCES } from "../qcut-independent-effect/portrait-entrance-presets.js";
import {
	independentEffectProfile,
	effectControls,
} from "../qcut-independent-effect/profiles.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const [profile] = PORTRAIT_ENTRANCES;
const maskWidth = 128,
	maskHeight = 224;
const grid = { width: 337, height: 391, maskWidth, maskHeight };
function animation() {
	const tracks = [33, 59].map(
		(id) =>
			'["LumiAnimSeqLoadAndCrop_' +
			id +
			'-effect0#seqTime#number"]={{{0,0,1,1},{0,3.1},{{0},{3.1}},{6417},{1}}}'
	);
	return Buffer.from("local ae_keyframes={" + tracks.join(",") + "}");
}
describe("portrait entrance", () => {
	it("routes the packaged backdrop and decals to the compact mask", () => {
		expect(independentEffectProfile(profile)).toBe(profile);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(
			effectControls({ profile }).map(({ key, defaultValue }) => [
				key,
				defaultValue,
			])
		).toEqual([
			["effects_adjust_speed", profile.defaultValue],
			["effects_adjust_range", 0.5],
			["effects_adjust_color", 0.25],
		]);
		expect(profile.streams[0].strips[0].frames).toBe(57);
	});
	it("samples from the duration including the audio tail and clamps to the last video frame", () => {
		const read = ({ seconds }: { seconds: number }) =>
			containerFrame({ ...profile.clips[0], seconds });
		expect(read({ seconds: 0 })).toBe(0);
		expect(read({ seconds: 1 / 6 })).toBe(5);
		expect(read({ seconds: 0.75 })).toBe(22);
		expect(read({ seconds: 1.25 })).toBe(37);
		expect(read({ seconds: 1.75 })).toBe(52);
		expect(read({ seconds: 12 })).toBe(94);
		expect(() => read({ seconds: -1 })).toThrow();
		expect(() =>
			containerFrame({ frames: 95, seconds: 0, durationMs: 0 })
		).toThrow();
		expect(() =>
			containerFrame({ frames: 0, seconds: 0, durationMs: 3179 })
		).toThrow();
	});
	it("seeks each track independently through decoder priming and the three-second loop", () => {
		const { indices } = entranceTracks({
			profile,
			script: animation(),
			values: [profile.defaultValue],
			frameRate: 4,
		});
		expect(
			[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(
				(i) => indices({ seconds: i / 4 }).clips[0]
			)
		).toEqual([0, 6, 14, 21, 29, 36, 44, 51, 59, 66]);
		expect(indices({ seconds: 2 }).streams).toEqual([3]);
		expect(indices({ seconds: 3.5 }).streams).toEqual([15]);
		expect(indices({ seconds: 0.5 }).clips).toEqual([14]);
		expect(indices({ seconds: 0 })).toEqual({ clips: [0], streams: [0] });
		const fast = entranceTracks({
			profile,
			script: animation(),
			values: [1],
			frameRate: 24,
		});
		expect(fast.indices({ seconds: 0.25 })).toEqual(indices({ seconds: 0.5 }));
	});
	it("rejects missing shaders and out-of-range controls before submitting any material", () => {
		const options = {
			...grid,
			profile,
			frameRate: 24,
			script: animation(),
			values: [],
			shaders: [],
		};
		expect(() => entranceGraph(options)).toThrow(/material/);
		expect(() =>
			entranceGraph({
				...options,
				values: [0, 1.2],
				shaders: Array.from({ length: 5 }, () => Buffer.alloc(0)),
			})
		).toThrow(/material/);
	});
});
describe("compact outline rasterizer", () => {
	it("closes gaps at the border without shrinking a subject or retaining the previous frame", () => {
		const close = closePortraitMask({ width: 8, height: 3, radius: 1 });
		const bytes = Uint8Array.from([
			255, 0, 1, 0, 0, 0, 0, 255, 255, 0, 1, 0, 0, 0, 0, 255, 255, 0, 1, 0, 0,
			0, 0, 255,
		]);
		const original = bytes.slice();
		expect([...close({ bytes })]).toEqual(
			Array(3).fill([1, 1, 1, 0, 0, 0, 0, 1]).flat()
		);
		expect(bytes).toEqual(original);
		expect(close({ bytes: new Uint8Array(24) }).some(Boolean)).toBe(false);
		expect(() => close({ bytes: bytes.subarray(1) })).toThrow();
		expect(() =>
			closePortraitMask({ width: 128, height: 224, radius: 0 })
		).toThrow();
	});
	it("keeps a crowded outline past the 100th corner and bounds the controller work", () => {
		const points: number[] = [];
		for (let x = 0; x < 120; x += 4)
			for (let y = 0; y < 20; y++) points.push(x + (y % 2) * 2, 10 * y);
		const simple = simplifyOutline({
			contour: { points, minX: 0, minY: 0, maxX: 120, maxY: 190 },
		});
		expect(simple.length).toBeGreaterThan(200);
		expect(simple.length).toBeLessThanOrEqual(302);
		expect(simple.every(Number.isFinite)).toBe(true);
	});
	it("packs rows bottom-up and clears even the final partial word on an empty mask", () => {
		const target = polygonMask(grid);
		const mask = new Uint8Array(maskWidth * maskHeight);
		for (let y = 3; y < 80; y++) {
			const row = y * maskWidth;
			mask.fill(1, row + 10, row + 100 + Math.floor(y / 6));
		}
		expect(target.texture).toEqual({
			width: 11,
			height: grid.height,
			stream: true,
		});
		expect(target.update({ mask })).toBe(true);
		expect(target.bytes.subarray(0, 44 * 180).some(Boolean)).toBe(false);
		expect(target.bytes.subarray(44 * 260).some(Boolean)).toBe(true);
		for (let y = 0; y < grid.height; y++)
			expect(target.bytes[y * 44 + 43]).toBe(0);
		mask.fill(0);
		expect(target.update({ mask })).toBe(false);
		expect(target.bytes.some(Boolean)).toBe(false);
		expect(() => polygonMask({ ...grid, width: 0 })).toThrow();
		expect(() => polygonMask({ ...grid, height: 20000 })).toThrow();
	});
});
