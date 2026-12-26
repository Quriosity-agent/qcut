// @vitest-environment node
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodeLayerPng } from "../qcut-independent-effect/rgba-texture.js";

const signal = new AbortController().signal;
function chunk({ type, data }: { type: string; data: Buffer }) {
	const size = Buffer.alloc(4);
	size.writeUInt32BE(data.length);
	return Buffer.concat([size, Buffer.from(type), data, Buffer.alloc(4)]);
}
function fixture({
	rows,
	bitDepth = 8,
	width = 2,
	height = 2,
	interlace = 0,
}: {
	rows: number[];
	bitDepth?: 8 | 16;
	width?: number;
	height?: number;
	interlace?: number;
}) {
	const header = Buffer.from("00000002000000020806000000", "hex");
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = bitDepth;
	header[12] = interlace;
	const compressed = deflateSync(Buffer.from(rows));
	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex"),
		chunk({ type: "IHDR", data: header }),
		chunk({ type: "IDAT", data: compressed.subarray(0, 4) }),
		chunk({ type: "IDAT", data: compressed.subarray(4) }),
		chunk({ type: "IEND", data: Buffer.alloc(0) }),
	]);
}

const first = [12, 45, 88, 255, 130, 200, 100, 64];
const second = [11, 39, 89, 0, 128, 232, 100, 128];
const expected = Buffer.from([
	12, 45, 88, 255, 33, 50, 25, 64, 0, 0, 0, 0, 64, 116, 50, 128,
]);
describe("pinned straight-alpha animation frames", () => {
	it("keeps radiance RGB values even when the exponent byte is zero", async () => {
		const png = fixture({ rows: [0, ...first, 0, ...second] });
		expect(
			await decodeLayerPng({
				png,
				width: 2,
				height: 2,
				signal,
				premultiply: false,
			})
		).toEqual(Buffer.from([...first, ...second]));
	});
	it.each([
		{ filter: 0, row: second },
		{ filter: 1, row: [11, 39, 89, 0, 117, 193, 11, 128] },
		{ filter: 2, row: [-1, -6, 1, 1, -2, 32, 0, 64] },
		{ filter: 3, row: [5, 17, 45, -127, 58, 113, 6, 96] },
		{ filter: 4, row: [-1, -6, 1, 1, -2, 32, 0, 128] },
	])("unfilters predictor $filter before premultiplying", async ({
		filter,
		row,
	}) => {
		const png = fixture({ rows: [0, ...first, filter, ...row] });
		expect(await decodeLayerPng({ png, width: 2, height: 2, signal })).toEqual(
			expected
		);
	});
	it.each([
		{ filter: 1, row: [11, 39, 89, 0, 117, 193, 11, 128] },
		{ filter: 4, row: [-1, -6, 1, 1, -2, 32, 0, 128] },
	])("unfilters both bytes of RGBA16 predictor $filter before taking high bytes", async ({
		filter,
		row,
	}) => {
		const asWords = (samples: number[]) =>
			samples.flatMap((value) => [value, 255]);
		const png = fixture({
			bitDepth: 16,
			rows: [0, ...asWords(first), filter, ...asWords(row)],
		});
		const options = { png, width: 2, height: 2, signal };
		await expect(decodeLayerPng(options)).rejects.toThrow(/format/);
		expect(await decodeLayerPng({ ...options, highByte: true })).toEqual(
			expected
		);
	});
	it.each([
		{ height: 1, alpha: 0 },
		{ height: 2, alpha: 255 },
		{ height: 2, alpha: 64 },
	])("expands uniform 1 x $height frames at alpha $alpha only on opted-in tracks", async ({
		height,
		alpha,
	}) => {
		const row = [0, 130, 200, 100, alpha];
		const png = fixture({
			width: 1,
			height,
			rows: height === 1 ? row : [...row, ...row],
		});
		const options = { png, width: 13, height: 12, signal };
		await expect(decodeLayerPng(options)).rejects.toThrow(/format/);
		const color =
			alpha === 0
				? [0, 0, 0, 0]
				: alpha === 255
					? row.slice(1)
					: [33, 50, 25, 64];
		expect(await decodeLayerPng({ ...options, uniformTiles: true })).toEqual(
			Buffer.alloc(13 * 12 * 4, Buffer.from(color))
		);
	});
	it("keeps size checks and rejects distinct texels in a compact frame", async () => {
		const options = { width: 13, height: 12, signal, uniformTiles: true };
		const png = fixture({ width: 1, rows: [0, 0, 0, 0, 255, 0, 0, 0, 0, 0] });
		await expect(decodeLayerPng({ ...options, png })).rejects.toThrow(
			/nonuniform/i
		);
		await expect(
			decodeLayerPng({
				...options,
				png: fixture({ rows: [0, ...first, 0, ...first] }),
			})
		).rejects.toThrow(/format/);
		await expect(
			decodeLayerPng({ ...options, width: 8192, height: 8192, png })
		).rejects.toThrow(/format/);
	});
	it("scatters Adam7 rows into an odd canvas and restarts prediction per pass", async () => {
		const rows = [
			[0],
			[4],
			[20, 24],
			[2],
			[22],
			[10, 12, 14],
			[1, 3],
			[11, 13],
			[21, 23],
			[5, 6, 7, 8, 9],
			[15, 16, 17, 18, 19],
		];
		const encoded = rows.flatMap((row, i) => {
			const previous = [4, 7, 8, 10].includes(i) ? rows[i - 1] : undefined;
			return [
				2,
				...row.flatMap((value, k) => [
					value - (previous?.[k] ?? 0),
					0,
					0,
					previous ? 0 : 255,
				]),
			];
		});
		const png = fixture({ width: 5, height: 5, interlace: 1, rows: encoded });
		const expected = Buffer.from(
			Array.from({ length: 25 }, (_, i) => [i, 0, 0, 255]).flat()
		);
		expect(await decodeLayerPng({ png, signal, width: 5, height: 5 })).toEqual(
			expected
		);
	});
	it("skips empty Adam7 passes for compact frames and rejects unknown interlace modes", async () => {
		const frame = {
			rows: [0, 7, 9, 4, 255, 0, 7, 9, 4, 255],
			width: 1,
			height: 2,
		};
		const opts = { signal, width: 8, height: 3, uniformTiles: true };
		expect(
			await decodeLayerPng({
				...opts,
				png: fixture({ ...frame, interlace: 1 }),
			})
		).toEqual(Buffer.alloc(96, Buffer.from([7, 9, 4, 255])));
		await expect(
			decodeLayerPng({ ...opts, png: fixture({ ...frame, interlace: 2 }) })
		).rejects.toThrow(/format/);
	});
	it("rejects high-byte conversion on eight-bit material", async () => {
		const png = fixture({ rows: [0, ...first, 0, ...second] });
		await expect(
			decodeLayerPng({ png, width: 2, height: 2, signal, highByte: true })
		).rejects.toThrow(/format/);
	});
	it("rejects unsupported layouts, corrupt rows and inflated data over budget", async () => {
		const decode = ({ png }: { png: Buffer }) =>
			decodeLayerPng({ png, width: 2, height: 2, signal });
		const good = [0, ...first, 0, ...second];
		const png = fixture({ rows: good });
		await Promise.all(
			[19, 24, 25, 28].map(async (offset) => {
				const invalid = Buffer.from(png);
				invalid[offset] ^= 1;
				await expect(decode({ png: invalid })).rejects.toThrow();
			})
		);
		await expect(decode({ png: png.subarray(0, -16) })).rejects.toThrow();
		await expect(
			decode({ png: fixture({ rows: [5, ...good.slice(1)] }) })
		).rejects.toThrow();
		await expect(
			decode({ png: fixture({ rows: good.slice(1) }) })
		).rejects.toThrow();
		await expect(
			decode({ png: fixture({ rows: [...good, 0] }) })
		).rejects.toThrow();
	});
	it("honors cancellation before decoding", async () => {
		const controller = new AbortController();
		controller.abort(new Error("cancelled"));
		await expect(
			decodeLayerPng({
				png: Buffer.alloc(0),
				width: 2,
				height: 2,
				signal: controller.signal,
			})
		).rejects.toThrow("cancelled");
	});
});
