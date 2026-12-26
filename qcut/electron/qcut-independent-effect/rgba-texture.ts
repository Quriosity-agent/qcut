import { inflate } from "node:zlib";
import { promisify } from "node:util";

const inflateRows = promisify(inflate);
const signature = Buffer.from("89504e470d0a1a0a", "hex");

function paeth({
	left,
	above,
	corner,
}: {
	left: number;
	above: number;
	corner: number;
}) {
	const dl = Math.abs(above - corner);
	const da = Math.abs(left - corner);
	const dc = Math.abs(left + above - 2 * corner);
	if (dl <= da && dl <= dc) return left;
	return da <= dc ? above : corner;
}

const plain = [[0, 0, 1, 1]] as const;
const adam7 = [
	[0, 0, 8, 8],
	[4, 0, 8, 8],
	[0, 4, 4, 8],
	[2, 0, 4, 4],
	[0, 2, 2, 4],
	[1, 0, 2, 2],
	[0, 1, 1, 2],
] as const;

// The canvas decoder has already rounded away the straight RGB values.
export async function decodeLayerPng({
	png,
	width: targetWidth,
	height: targetHeight,
	uniformTiles = false,
	signal,
	highByte = false,
	premultiply = true,
}: {
	png: Buffer;
	width: number;
	height: number;
	signal: AbortSignal;
	highByte?: boolean;
	premultiply?: boolean;
	uniformTiles?: boolean;
}) {
	signal.throwIfAborted();
	if (
		!Number.isSafeInteger(targetWidth) ||
		!Number.isSafeInteger(targetHeight) ||
		targetWidth < 1 ||
		targetHeight < 1 ||
		targetWidth * targetHeight > 16777216 ||
		png.length < 45
	)
		throw new Error("Unexpected RGBA layer format.");
	const width = png.readUInt32BE(16);
	const height = png.readUInt32BE(20);
	const expand = width !== targetWidth || height !== targetHeight;
	// Some animation tracks encode flat frames as one or two identical texels.
	if (
		(expand &&
			(!uniformTiles || width !== 1 || (height !== 1 && height !== 2))) ||
		!signature.equals(png.subarray(0, 8)) ||
		png.readUInt32BE(8) !== 13 ||
		png.toString("ascii", 12, 16) !== "IHDR" ||
		png[24] !== (highByte ? 16 : 8) ||
		png[25] !== 6 ||
		png[26] ||
		png[27] ||
		png[28] > 1
	) {
		throw new Error("Unexpected RGBA layer format.");
	}
	const chunks: Buffer[] = [];
	for (let start = 33; start + 12 <= png.length; ) {
		const size = png.readUInt32BE(start);
		const type = png.toString("ascii", start + 4, start + 8);
		const end = start + size + 12;
		if (end > png.length) throw new Error("Truncated layer data.");
		if (type === "IEND") break;
		if (type === "IDAT") chunks.push(png.subarray(start + 8, end - 4));
		start = end;
	}
	const sampleBytes = highByte ? 2 : 1;
	const pixelBytes = sampleBytes * 4;
	const passes = (png[28] ? adam7 : plain).flatMap(([x0, y0, dx, dy]) => {
		if (x0 >= width || y0 >= height) return [];
		const stride = Math.ceil((width - x0) / dx) * pixelBytes;
		const rows = Math.ceil((height - y0) / dy);
		return [{ x0, y0, dx, dy, stride, rows }];
	});
	const length = passes.reduce(
		(total, p) => total + (p.stride + 1) * p.rows,
		0
	);
	const bytes = await inflateRows(Buffer.concat(chunks), {
		maxOutputLength: length,
	});
	signal.throwIfAborted();
	if (bytes.length !== length) throw new Error("Invalid layer row count.");
	const rgba = Buffer.allocUnsafe(width * height * 4);
	let start = 0;
	for (const { x0, y0, dx, dy, stride, rows } of passes) {
		for (let y = 0; y < rows; y++) {
			const filter = bytes[start];
			if (filter > 4) throw new Error("Invalid layer predictor.");
			for (let x = 0; x < stride; x++) {
				const index = start + 1 + x;
				const left = x >= pixelBytes ? bytes[index - pixelBytes] : 0;
				const above = y > 0 ? bytes[index - stride - 1] : 0;
				let predict = 0;
				switch (filter) {
					case 1:
						predict = left;
						break;
					case 2:
						predict = above;
						break;
					case 3:
						predict = (left + above) >> 1;
						break;
					case 4:
						predict = paeth({
							left,
							above,
							corner:
								y && x >= pixelBytes
									? bytes[index - stride - 1 - pixelBytes]
									: 0,
						});
						break;
				}
				bytes[index] += predict;
			}
			// PNG prediction uses both bytes. Discard the low byte before premultiplication.
			let j = ((y0 + y * dy) * width + x0) * 4;
			for (let x = 0; x < stride; x += pixelBytes) {
				const i = start + 1 + x;

				const a = bytes[i + 3 * sampleBytes];
				// Environment maps can encode radiance in alpha, independent of RGB.
				const factor = premultiply ? a + 1 : 256;
				rgba[j] = (bytes[i] * factor) >> 8;
				rgba[j + 1] = (bytes[i + sampleBytes] * factor) >> 8;
				rgba[j + 2] = (bytes[i + 2 * sampleBytes] * factor) >> 8;
				rgba[j + 3] = a;
				j += 4 * dx;
			}
			start += stride + 1;
		}
	}
	if (!expand) return rgba;
	if (height === 2 && rgba.readUInt32LE(0) !== rgba.readUInt32LE(4))
		throw new Error("Nonuniform animation tile.");
	return Buffer.alloc(targetWidth * targetHeight * 4, rgba.subarray(0, 4));
}
