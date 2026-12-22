// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	JPEG_ATLAS,
	preparedJpegAtlas,
	readVerifiedAtlas,
} from "../qcut-independent-filter/jpeg-atlas.js";

describe("verified JPEG LUT preparation", () => {
	it("ignores other images even with the same byte count", async () => {
		const jpeg = new Uint8Array(JPEG_ATLAS.sourceBytes);
		await expect(
			preparedJpegAtlas({ jpeg, directory: "/unused" })
		).resolves.toBeUndefined();
		await expect(
			preparedJpegAtlas({ jpeg, directory: "" })
		).resolves.toBeUndefined();
	});
	it("rejects truncated and same-size modified data", async () => {
		const dir = await mkdtemp(join(tmpdir(), "qcut-jpeg-lut-"));
		try {
			const path = join(dir, "pixels.rgb");
			const pixels = Buffer.from([255, 64, 0]);
			const expected = {
				path,
				size: pixels.length,
				hash: createHash("sha256").update(pixels).digest("hex"),
			};
			await writeFile(path, pixels);
			expect(await readVerifiedAtlas(expected)).toEqual(pixels);
			await writeFile(path, pixels.subarray(1));
			await expect(readVerifiedAtlas(expected)).rejects.toThrow("bytes");
			await writeFile(path, Buffer.from([64, 64, 0]));
			await expect(readVerifiedAtlas(expected)).rejects.toThrow(
				"hash mismatch"
			);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
