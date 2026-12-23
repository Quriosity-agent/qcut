// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";

const square = {
	width: 2,
	height: 2,
	textureWidth: 2,
	textureHeight: 2,
	packed: false,
};

describe("planar 4:2:0 plate sampling", () => {
	it("uses video range and preserves prior frames when sampling the next one", () => {
		const sample = createPlateSampler(square);
		const first = sample({ yuv: Uint8Array.of(16, 16, 16, 16, 128, 128) });
		const next = sample({ yuv: Uint8Array.of(235, 235, 235, 235, 128, 128) });
		expect([...first]).toEqual(Array(4).fill([1, 0, 1, 255]).flat());
		expect([...next]).toEqual(Array(4).fill([255, 254, 255, 255]).flat());
	});
	it("samples color from the right and opacity separately from the left", () => {
		const sample = createPlateSampler({
			...square,
			textureWidth: 4,
			packed: true,
		});
		const yuv = Uint8Array.of(
			16,
			235,
			235,
			16,
			128,
			64,
			128,
			128,
			128,
			128,
			128,
			128
		);
		expect([...sample({ yuv })]).toEqual([
			255, 254, 255, 0, 192, 191, 192, 64, 113, 111, 113, 131, 131, 130, 131,
			112,
		]);
	});
	it("shifts the chroma phase with horizontal position", () => {
		const sample = createPlateSampler({ ...square, width: 4, textureWidth: 4 });
		const yuv = Uint8Array.of(
			16,
			64,
			128,
			235,
			16,
			64,
			128,
			235,
			0,
			255,
			255,
			0
		);
		const row = [
			203, 0, 0, 255, 238, 0, 0, 255, 236, 44, 0, 255, 197, 133, 82, 255,
		];
		expect([...sample({ yuv })]).toEqual([...row, ...row]);
	});
	it("center crops a wide plate to a portrait target", () => {
		const sample = createPlateSampler({
			...square,
			height: 4,
			textureWidth: 4,
		});
		const yuv = Uint8Array.of(
			16,
			64,
			128,
			235,
			16,
			64,
			128,
			235,
			128,
			128,
			128,
			128
		);
		expect([...sample({ yuv })]).toEqual(
			Array(4).fill([48, 46, 48, 255, 73, 71, 73, 255]).flat()
		);
	});
	it("interpolates target pixels after converting and rounding source texels", () => {
		const sample = createPlateSampler({
			...square,
			textureWidth: 4,
			textureHeight: 4,
		});
		const yuv = Uint8Array.of(
			16,
			32,
			64,
			96,
			128,
			160,
			192,
			235,
			16,
			64,
			128,
			235,
			16,
			64,
			128,
			235,
			128,
			128,
			128,
			128,
			128,
			128,
			128,
			128
		);
		expect([...sample({ yuv })]).toEqual([
			74, 74, 75, 255, 122, 121, 123, 255, 18, 17, 18, 255, 116, 114, 116, 255,
		]);
	});
	it.each([
		{ width: 0 },
		{ height: 2.5 },
		{ textureHeight: 3 },
		{ textureWidth: 5 },
		{ textureWidth: 8192, textureHeight: 8192 },
	])("rejects invalid dimensions %o", (override) => {
		expect(() => createPlateSampler({ ...square, ...override })).toThrow(
			RangeError
		);
	});
	it.each([5, 7])("rejects a frame with %i bytes", (length) => {
		expect(() =>
			createPlateSampler(square)({ yuv: new Uint8Array(length) })
		).toThrow(RangeError);
	});
});
