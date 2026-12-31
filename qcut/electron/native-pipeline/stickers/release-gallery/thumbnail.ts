import { RELEASE_LIMITS } from "./pin.js";

const DATA_URL_PREFIX = "data:image/webp;base64,";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_ENCODED_LENGTH = Math.ceil(RELEASE_LIMITS.thumbnailBytes / 3) * 4;

/** Reads the picture size from the first chunk of a WebP file. */
function webpSize({
	bytes,
}: {
	bytes: Buffer;
}): { height: number; width: number } | undefined {
	const text = ({ start, end }: { start: number; end: number }) =>
		bytes.toString("latin1", start, end);
	if (text({ start: 0, end: 4 }) !== "RIFF") return undefined;
	if (text({ start: 8, end: 12 }) !== "WEBP") return undefined;
	const format = text({ start: 12, end: 16 });
	if (format === "VP8L" && bytes.length >= 25) {
		const packed = bytes.readUInt32LE(21);
		return {
			width: (packed & 0x3fff) + 1,
			height: ((packed >>> 14) & 0x3fff) + 1,
		};
	}
	if (bytes.length < 30) return undefined;
	if (format === "VP8 ") {
		return {
			width: bytes.readUInt16LE(26) & 0x3fff,
			height: bytes.readUInt16LE(28) & 0x3fff,
		};
	}
	if (format === "VP8X") {
		return {
			width: bytes.readUIntLE(24, 3) + 1,
			height: bytes.readUIntLE(27, 3) + 1,
		};
	}
	return undefined;
}

/** Accepts only a small WebP data URL, so full artwork cannot pass as a preview. */
export function isReleaseThumbnail({ value }: { value: string }): boolean {
	if (!value.startsWith(DATA_URL_PREFIX)) return false;
	const encoded = value.slice(DATA_URL_PREFIX.length);
	if (
		encoded.length > MAX_ENCODED_LENGTH ||
		encoded.length % 4 !== 0 ||
		!BASE64_PATTERN.test(encoded)
	) {
		return false;
	}
	const size = webpSize({ bytes: Buffer.from(encoded, "base64") });
	if (!size) return false;
	const { height, width } = size;
	return (
		width > 0 &&
		height > 0 &&
		width <= RELEASE_LIMITS.thumbnailPixels &&
		height <= RELEASE_LIMITS.thumbnailPixels
	);
}
