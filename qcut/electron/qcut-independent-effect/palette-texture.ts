import { crc32 } from "node:zlib";

function paletteChannel({ color, alpha }: { color: number; alpha: number }) {
	if (alpha === 255 || !alpha) return color;
	// Skia rounds a straight palette entry to the nearest premultiplied byte.
	// Choose a representative whose decoded byte matches the eight-bit multiplier.
	const target = (color * (alpha + 1)) >> 8;
	return Math.round((255 * target) / alpha);
}

function paletteChunks({ png }: { png: Buffer }) {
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
			return { start, length, offset, count, end };
		}
		offset = end + 4;
	}
	if (!start) throw new Error("Missing indexed texture palette.");
	return;
}
export function prepareIndexedPalette({ png }: { png: Buffer }) {
	const chunks = paletteChunks({ png });
	if (!chunks) return png;
	const { start, length, offset, count } = chunks;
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

// These atlases retain RGB in transparent texels. Decode opaque indices so Skia cannot premultiply them.
export function straightPalette({ png }: { png: Buffer }) {
	const chunks = paletteChunks({ png });
	if (!chunks) return;
	const { start, length, offset, count, end } = chunks;
	const indices = Buffer.concat([
		png.subarray(0, offset),
		png.subarray(end + 4),
	]);
	const palette = Buffer.alloc((length / 3) * 4, 255);
	for (let j = 0; j < length / 3; j++) {
		png.copy(palette, j * 4, start + j * 3, start + j * 3 + 3);
		if (j < count) palette[j * 4 + 3] = png[offset + 8 + j];
		indices[start + j * 3] = j;
	}
	indices.writeUInt32BE(
		crc32(indices.subarray(start - 4, start + length)),
		start + length
	);
	return {
		indices,
		expand: ({ pixels }: { pixels: Buffer }) => {
			if (pixels.length % 4)
				throw new RangeError("Invalid palette pixel count.");

			for (let j = 0; j < pixels.length; j += 4) {
				const k = pixels[j];
				if (k * 4 >= palette.length)
					throw new RangeError("Invalid palette entry.");
				pixels.writeUInt32LE(palette.readUInt32LE(4 * k), j);
			}
			return pixels;
		},
	};
}
