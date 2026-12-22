import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

// One pinned LUT is a subsampled JPEG with a .png extension.
export const JPEG_ATLAS = {
	source: "42977c377ffd8bf39aecbf129b8458f3fff6c4d4f2ca1b2ccc215ab309597be5",
	sourceBytes: 39012,
	pixels: "6f2ed949a4576560a6582d905c0d9e9feb49b6adbb55d18cf16b06bbe59038aa",
	rgbBytes: 512 * 512 * 3,
} as const;

export async function readVerifiedAtlas({
	path,
	size,
	hash,
}: {
	path: string;
	size: number;
	hash: string;
}) {
	const info = await stat(path);
	if (!info.isFile() || info.size !== size)
		throw new Error(`Expected ${size} bytes in ${path}`);
	const bytes = await readFile(path);
	if (
		bytes.length !== size ||
		createHash("sha256").update(bytes).digest("hex") !== hash
	)
		throw new Error(`JPEG LUT hash mismatch for ${path}`);
	return bytes;
}

export async function preparedJpegAtlas({
	jpeg,
	directory = process.env.QCUT_FILTER_JPEG_CACHE,
}: {
	jpeg: Uint8Array;
	directory?: string;
}) {
	if (!directory || jpeg.length !== JPEG_ATLAS.sourceBytes) return;
	const source = createHash("sha256").update(jpeg).digest("hex");
	if (source !== JPEG_ATLAS.source) return;
	return readVerifiedAtlas({
		path: join(directory, `${source}.rgb`),
		size: JPEG_ATLAS.rgbBytes,
		hash: JPEG_ATLAS.pixels,
	});
}
