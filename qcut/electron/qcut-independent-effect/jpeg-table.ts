const icc = Buffer.from("ICC_PROFILE\0", "ascii");

// A numeric lookup table needs the stored RGB values. Keep the pinned bytes intact
// and only omit APP2 color profile chunks before the compressed scan.
export function untaggedTable({ bytes }: { bytes: Buffer }) {
	if (bytes.length < 2 || bytes.readUInt16BE(0) !== 0xffd8)
		throw new Error("Invalid JPEG table header.");
	const parts: Buffer[] = [];
	let keep = 0;
	let offset = 2;
	while (offset < bytes.length) {
		const marker = offset;
		if (bytes[offset] !== 0xff) break;
		while (bytes[offset] === 0xff) offset++;
		const tag = bytes[offset++];
		if (tag === 0xda || tag === 0xd9) {
			if (!parts.length) return bytes;
			parts.push(bytes.subarray(keep));
			return Buffer.concat(parts);
		}
		if (tag === 0x01 || (tag >= 0xd0 && tag <= 0xd7)) continue;
		if (!tag || tag === 0xd8 || offset + 2 > bytes.length) break;
		const length = bytes.readUInt16BE(offset);
		const end = offset + length;
		if (length < 2 || end > bytes.length) break;
		if (
			tag === 0xe2 &&
			length >= icc.length + 2 &&
			bytes.subarray(offset + 2, offset + 2 + icc.length).equals(icc)
		) {
			parts.push(bytes.subarray(keep, marker));
			keep = end;
		}
		offset = end;
	}
	throw new Error("Invalid JPEG table segment.");
}
