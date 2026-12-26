const VF_MAGIC = "VF_V";
export const VF_HEADER_BYTES = 10;

export function decodeVfSize({
	header,
	byteLength,
}: {
	header: Buffer;
	byteLength: number;
}): number | null {
	if (header.length < VF_HEADER_BYTES) return null;
	if (header.toString("ascii", 0, 4) !== VF_MAGIC) return null;
	const width = header.readUInt16LE(4);
	const height = header.readUInt16LE(6);
	const depth = header.readUInt16LE(8);
	if (width !== height || height !== depth || width < 2 || width > 256) {
		return null;
	}
	const expected = VF_HEADER_BYTES + width * height * depth * 3 * 4;
	return byteLength === expected ? width : null;
}

/**
 * Decodes Jianying's `.vf` cube: the ASCII magic `VF_V`, three uint16
 * dimensions, then float32 RGB triples ordered red fastest.
 */
export function vfSamples({ data }: { data: Buffer }) {
	const width = decodeVfSize({
		header: data.subarray(0, VF_HEADER_BYTES),
		byteLength: data.length,
	});
	if (!width) return null;
	return { size: width, rgb: data.subarray(VF_HEADER_BYTES) };
}
