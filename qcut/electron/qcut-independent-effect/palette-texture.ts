import { crc32 } from "node:zlib";

function paletteChannel({ color, alpha }: { color: number; alpha: number }) {
	if (alpha === 255 || !alpha) return color;
	// Skia rounds a straight palette entry to the nearest premultiplied byte.
	// Choose a representative whose decoded byte matches the eight-bit multiplier.
	const target = (color * (alpha + 1)) >> 8;
	return Math.round((255 * target) / alpha);
}

export function prepareIndexedPalette({ png }: { png: Buffer }) {
	if (png.length < 33 || png[25] !== 3)
		throw new Error("Expected a pinned indexed PNG.");
	let start = 0;
	let length = 0;
	for (let offset = 8; offset + 12 <= png.length; ) {
		const count = png.readUInt32BE(offset);
		const type = png.toString("ascii", offset + 4, offset + 8);
		const end = offset + 8 + count;
		if (end + 4 > png.length) throw new Error("Truncated indexed texture.");
		if (type === "IDAT") break;
		if (type === "PLTE") {
			if (start || !count || count > 768 || count % 3)
				throw new Error("Invalid indexed texture palette.");
			start = offset + 8;
			length = count;
		}
		if (type === "tRNS") {
			if (!start || !count || count * 3 > length)
				throw new Error("Invalid indexed texture opacity.");
			const result = Buffer.from(png);
			for (let j = 0; j < count * 3; j++) {
				const alpha = png[offset + 8 + Math.floor(j / 3)];
				result[start + j] = paletteChannel({ color: png[start + j], alpha });
			}
			result.writeUInt32BE(
				crc32(result.subarray(start - 4, start + length)),
				start + length
			);
			return result;
		}
		offset = end + 4;
	}
	if (!start) throw new Error("Missing indexed texture palette.");
	return png;
}
