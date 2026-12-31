import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { ModelAccessError } from "../../../model-manager/release";
import { readPackFiles } from "../release-gallery/pack-reader";
import { createFakeDownload, createRelease } from "./fixtures/release-gallery";

function createPack() {
	const { files, index, packs } = createRelease();
	const [, , sequence] = index.items;
	const resources = sequence.runtimePackage?.resources ?? [];
	return {
		bytes: packs[0],
		contents: [files.sequence, files.frameTwo, files.frameOne],
		pack: { ...index.packs[0], tag: "test-v1" },
		slices: [sequence.asset, ...resources.map(({ asset }) => asset)],
	};
}

const ignoreProgress = () => undefined;

function asBuffers({ files }: { files: Uint8Array[] }) {
	return files.map((file) => Buffer.from(file));
}

describe("Private sticker pack reader", () => {
	it("reads neighbouring files with one request for just their bytes", async () => {
		const { bytes, contents, pack, slices } = createPack();
		const { download, requests, sent } = createFakeDownload({
			assets: { [pack.name]: bytes },
		});
		const fractions: number[] = [];
		const files = await readPackFiles({
			download,
			onFraction: (fraction) => fractions.push(fraction),
			pack,
			slices,
		});

		expect(asBuffers({ files })).toEqual(contents);
		const length = contents.reduce((total, file) => total + file.length, 0);
		expect(requests).toEqual([
			{ name: pack.name, range: { start: slices[0].offset, bytes: length } },
		]);
		expect(sent.bytes).toBe(length);
		expect(fractions.at(-1)).toBe(1);
		expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
	});

	it("gives each file its own memory, so IPC cannot send the rest of a pack", async () => {
		const { bytes, pack, slices } = createPack();
		const { download } = createFakeDownload({ assets: { [pack.name]: bytes } });
		const files = await readPackFiles({
			download,
			onFraction: ignoreProgress,
			pack,
			slices,
		});
		for (const file of files)
			expect(file.buffer.byteLength).toBe(file.byteLength);
	});

	it("asks for a whole pack without a range", async () => {
		const { bytes, pack } = createPack();
		const { download, requests } = createFakeDownload({
			assets: { [pack.name]: bytes },
		});
		await readPackFiles({
			download,
			onFraction: ignoreProgress,
			pack,
			slices: [{ pack: 0, offset: 0, bytes: pack.bytes, sha256: pack.sha256 }],
		});
		expect(requests).toEqual([{ name: pack.name }]);
	});

	it("falls back to the whole pack once when the range is ignored", async () => {
		const { bytes, contents, pack, slices } = createPack();
		const { download, requests } = createFakeDownload({
			assets: { [pack.name]: bytes },
			ignoreRange: true,
		});
		const files = await readPackFiles({
			download,
			onFraction: ignoreProgress,
			pack,
			slices,
		});
		expect(asBuffers({ files })).toEqual(contents);
		expect(requests.map(({ range }) => Boolean(range))).toEqual([true, false]);
	});

	it("stops a download as soon as it exceeds the requested range", async () => {
		const { pack, slices } = createPack();
		let isClosed = false;
		const endless = Readable.from(
			(function* () {
				try {
					while (true) yield Buffer.alloc(64);
				} finally {
					isClosed = true;
				}
			})(),
			{ objectMode: false }
		);
		const download = vi
			.fn()
			.mockResolvedValueOnce(endless)
			.mockRejectedValueOnce(new Error("no fallback in this test"));
		await expect(
			readPackFiles({ download, onFraction: ignoreProgress, pack, slices })
		).rejects.toMatchObject({ code: "release-mismatch" });
		expect(isClosed).toBe(true);
	});

	it("refuses changed bytes from both the range and the whole pack", async () => {
		const { bytes, pack, slices } = createPack();
		const changed = Buffer.from(bytes);
		changed[slices[1].offset + 10] ^= 1;
		const { download, requests } = createFakeDownload({
			assets: { [pack.name]: changed },
		});
		await expect(
			readPackFiles({ download, onFraction: ignoreProgress, pack, slices })
		).rejects.toMatchObject({ code: "integrity" });
		expect(requests).toHaveLength(2);
	});

	it("checks the whole pack's own digest after a fallback", async () => {
		const { bytes, pack, slices } = createPack();
		const changed = Buffer.from(bytes);
		// Outside every wanted file, so only the pack digest can notice it.
		changed[0] ^= 1;
		const { download } = createFakeDownload({
			assets: { [pack.name]: changed },
			ignoreRange: true,
		});
		await expect(
			readPackFiles({ download, onFraction: ignoreProgress, pack, slices })
		).rejects.toMatchObject({ code: "integrity" });
	});

	it("reports a broken connection without starting over", async () => {
		const { pack, slices } = createPack();
		const download = vi.fn().mockImplementation(async () =>
			Readable.from(
				(function* () {
					yield Buffer.alloc(8);
					throw new ModelAccessError("https://example.invalid/?token=secret");
				})(),
				{ objectMode: false }
			)
		);
		const error = await readPackFiles({
			download,
			onFraction: ignoreProgress,
			pack,
			slices,
		}).catch((reason: unknown) => reason);
		expect(error).toMatchObject({ code: "interrupted" });
		expect(String(error)).not.toContain("secret");
		expect(download).toHaveBeenCalledTimes(1);
	});

	it.each([
		["offline", new ModelAccessError("secret", { failure: "offline" })],
		["denied", new ModelAccessError("secret", { failure: "denied" })],
		["unavailable", new ModelAccessError("secret")],
		["release-mismatch", new Error("secret")],
	])("reports %s when the download is refused", async (code, reason) => {
		const { pack, slices } = createPack();
		const download = vi.fn().mockRejectedValue(reason);
		const error = await readPackFiles({
			download,
			onFraction: ignoreProgress,
			pack,
			slices,
		}).catch((caught: unknown) => caught);
		expect(error).toMatchObject({ code });
		expect(String(error)).not.toContain("secret");
		expect(download).toHaveBeenCalledTimes(1);
	});
});
