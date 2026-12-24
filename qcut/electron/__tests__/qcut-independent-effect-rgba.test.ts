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
}: {
	rows: number[];
	bitDepth?: 8 | 16;
}) {
	const header = Buffer.from("00000002000000020806000000", "hex");
	header[8] = bitDepth;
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
