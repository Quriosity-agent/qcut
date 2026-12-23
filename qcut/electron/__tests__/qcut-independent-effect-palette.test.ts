// @vitest-environment node
import { crc32, deflateSync } from "node:zlib";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { prepareIndexedPalette } from "../qcut-independent-effect/palette-texture.js";
import { canvasParams } from "../qcut-independent-effect/seek-canvas.js";

function chunk({ type, data }: { type: string; data: Buffer }) {
	const result = Buffer.alloc(12 + data.length);
	result.writeUInt32BE(data.length);
	result.write(type, 4, "ascii");
	data.copy(result, 8);
	result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
	return result;
}

const pixels = Buffer.from([0, 1, 2, 3, 4]);
const colors = Buffer.from([
	12, 255, 38, 115, 253, 110, 49, 136, 254, 12, 71, 66, 10, 77, 200,
]);
function indexed({
	alpha,
	table = colors,
}: {
	alpha?: number[];
	table?: Buffer;
}) {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(pixels.length);
	header.writeUInt32BE(1, 4);
	header[8] = 8;
	header[9] = 3;
	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex"),
		chunk({ type: "IHDR", data: header }),
		chunk({ type: "PLTE", data: table }),
		...(alpha ? [chunk({ type: "tRNS", data: Buffer.from(alpha) })] : []),
		chunk({ type: "IDAT", data: deflateSync(Buffer.from([0, ...pixels])) }),
		chunk({ type: "IEND", data: Buffer.alloc(0) }),
	]);
}

describe("indexed overlay colors", () => {
	it("round trips saturated edges, transparent entries and the opaque tail through Skia", async () => {
		const alpha = [0, 73, 28, 199];
		const source = indexed({ alpha });
		const png = prepareIndexedPalette({ png: source });
		expect(source).toEqual(indexed({ alpha }));
		const start = png.indexOf("PLTE"),
			end = start + 4 + colors.length;
		expect(crc32(png.subarray(start, end))).toEqual(png.readUInt32BE(end));
		const canvas = createCanvas(5, 1);
		const ctx = canvas.getContext("2d");
		ctx.drawImage(await loadImage(png), 0, 0);
		const expected = Array.from(pixels).flatMap((i) => {
			const opacity = alpha[i] ?? 255;
			const rgb = colors.subarray(3 * i, 3 * i + 3);
			return [...Array.from(rgb, (c) => (c * (opacity + 1)) >> 8), opacity];
		});
		expect([...canvas.data()]).toEqual(expected);
	});
	it("preserves opaque palettes without allocating", () => {
		const png = indexed({});
		expect(prepareIndexedPalette({ png })).toBe(png);
	});
	it("rejects partial or misaligned palettes and excess alpha entries", () => {
		const png = indexed({ alpha: [1] });
		expect(() => prepareIndexedPalette({ png: png.subarray(0, 49) })).toThrow();
		expect(() =>
			prepareIndexedPalette({ png: indexed({ table: Buffer.alloc(2) }) })
		).toThrow();
		expect(() =>
			prepareIndexedPalette({ png: indexed({ alpha: [1, 2, 3, 4, 5, 6] }) })
		).toThrow();
		png[25] = 6;
		expect(() => prepareIndexedPalette({ png })).toThrow();
	});
	it("keeps the native default distinct from explicit opacity", () => {
		expect(canvasParams({ kind: "rain-drops" })).toEqual({
			speed: 1,
			alphaFactor: 1.1,
		});
		expect(canvasParams({ kind: "blush-rays", value: 0 }).alphaFactor).toBe(0);
		expect(canvasParams({ kind: "beam-sweep", value: 1 }).speed).toBe(2);
		expect(canvasParams({ kind: "beam-sweep" }).speed).toBeCloseTo(0.995);
	});
});
