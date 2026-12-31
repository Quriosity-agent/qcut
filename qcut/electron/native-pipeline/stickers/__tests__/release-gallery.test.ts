import { mkdir, readdir, symlink, truncate, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelAccessError } from "../../../model-manager/release";
import { createReleaseGallery } from "../release-gallery/gallery";
import type { DownloadAsset } from "../release-gallery/pack-reader";
import {
	createFakeDownload,
	createRelease,
	createTemporaryFolder,
	packIndex,
	sha256,
} from "./fixtures/release-gallery";

const ignoreProgress = { onProgress: () => undefined };

describe("Private sticker release gallery", () => {
	let folder: Awaited<ReturnType<typeof createTemporaryFolder>>;
	let cacheRoot: string;

	beforeEach(async () => {
		folder = await createTemporaryFolder();
		cacheRoot = join(folder.path, "private-stickers");
	});
	afterEach(() => folder.remove());

	function setup({
		download: customDownload,
		ignoreRange,
	}: {
		download?: DownloadAsset;
		ignoreRange?: boolean;
	} = {}) {
		const { files, index, packs } = createRelease();
		const { bytes, pin } = packIndex({ index });
		const assets: Record<string, Uint8Array> = {
			[pin.name]: bytes,
			"pack-0000.bin": packs[0],
			"pack-0001.bin": packs[1],
		};
		const release = createFakeDownload({ assets, ignoreRange });
		const authorize = vi.fn().mockResolvedValue(1);
		const createGallery = () =>
			createReleaseGallery({
				authorize,
				cacheRoot,
				download: customDownload ?? release.download,
				pin,
			});
		return {
			...release,
			assets,
			authorize,
			createGallery,
			files,
			gallery: createGallery(),
			pin,
		};
	}

	function requestedPacks({
		requests,
	}: {
		requests: Array<{ name: string }>;
	}): string[] {
		return requests
			.map(({ name }) => name)
			.filter((name) => name.startsWith("pack-"));
	}

	const signedOut = new ModelAccessError("secret", { failure: "signed-out" });

	it("stays locked until access is confirmed", async () => {
		const { authorize, gallery, requests } = setup();
		await expect(
			gallery.listItems({ categoryId: "201" })
		).rejects.toMatchObject({ code: "locked" });
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).rejects.toMatchObject({ code: "locked" });

		authorize.mockRejectedValueOnce(signedOut);
		await expect(gallery.open(ignoreProgress)).rejects.toMatchObject({
			code: "signed-out",
		});
		expect(requests).toEqual([]);
		await expect(readdir(folder.path)).resolves.toEqual([]);
	});

	it("checks the pinned index in the sticker repository first", async () => {
		const { authorize, gallery, pin } = setup();
		await gallery.open(ignoreProgress);
		expect(authorize.mock.calls).toEqual([
			[{ asset: pin, source: "stickers" }],
		]);
	});

	it("opens with categories only, references first, and downloads no sticker", async () => {
		const { gallery, pin, requests } = setup();
		const percents: number[] = [];
		const opened = await gallery.open({
			onProgress: (percent) => percents.push(percent),
		});
		expect(opened).toEqual({
			itemCount: 4,
			categories: [
				{ id: "201", label: "示例参考", itemCount: 2, restricted: true },
				{ id: "202", label: "示例视频", itemCount: 1, restricted: true },
				{
					id: "sample-shapes",
					label: "示例图形",
					itemCount: 1,
					restricted: false,
				},
			],
		});
		expect(requests).toEqual([{ name: pin.name }]);
		expect(percents.at(-1)).toBe(100);
	});

	it("lists one category without revealing where files are stored", async () => {
		const { files, gallery, requests } = setup();
		await gallery.open(ignoreProgress);
		const items = await gallery.listItems({ categoryId: "201" });
		expect(items.map(({ id }) => id)).toEqual(["9001", "9002"]);
		expect(Object.keys(items[1]).sort()).toEqual([
			"byteSize",
			"cached",
			"displayName",
			"id",
			"origin",
			"playback",
			"thumbnail",
		]);
		expect(items[1]).toMatchObject({
			byteSize:
				files.sequence.length + files.frameTwo.length + files.frameOne.length,
			cached: false,
			origin: "reference",
		});
		expect(requestedPacks({ requests })).toEqual([]);
		await expect(
			gallery.listItems({ categoryId: "missing" })
		).rejects.toMatchObject({ code: "not-found" });
	});

	it("downloads on demand, then works from the cache", async () => {
		const { authorize, files, gallery, requests } = setup();
		await gallery.open(ignoreProgress);
		const percents: number[] = [];
		const selection = await gallery.download({
			itemId: "9001",
			onProgress: (percent) => percents.push(percent),
		});
		expect(selection).toEqual({
			id: "9001",
			origin: "reference",
			batchId: "jianying-2026-01-02-batch-3-v2",
			primary: {
				bytes: new Uint8Array(files.gif),
				checksumSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
				fileName: "示例 动图.gif",
				mimeType: "image/gif",
			},
		});
		expect(requests.at(-1)).toEqual({
			name: "pack-0000.bin",
			range: { start: files.original.length, bytes: files.gif.length },
		});
		expect(percents.every(Number.isInteger)).toBe(true);
		expect(percents.at(-1)).toBe(100);

		const [listed] = await gallery.listItems({ categoryId: "201" });
		expect(listed.cached).toBe(true);
		const again = await gallery.download({ itemId: "9001", ...ignoreProgress });
		expect(again).toEqual(selection);
		expect(requestedPacks({ requests })).toHaveLength(1);
		expect(authorize).toHaveBeenCalledTimes(1);
	});

	it("returns an original without a batch or runtime package", async () => {
		const { files, gallery } = setup();
		await gallery.open(ignoreProgress);
		const selection = await gallery.download({
			itemId: "sample-star",
			...ignoreProgress,
		});
		expect(Object.keys(selection).sort()).toEqual(["id", "origin", "primary"]);
		expect(selection.origin).toBe("qcut");
		expect(selection.primary.bytes).toEqual(new Uint8Array(files.original));
	});

	it("keeps runtime resources in the order of the index", async () => {
		const { files, gallery, requests } = setup();
		await gallery.open(ignoreProgress);
		const { runtimePackage } = await gallery.download({
			itemId: "9002",
			...ignoreProgress,
		});
		expect(runtimePackage?.descriptor).toMatchObject({ kind: "png-sequence" });
		expect(
			runtimePackage?.resources.map(({ bytes, resourceName }) => ({
				bytes,
				resourceName,
			}))
		).toEqual([
			{ resourceName: "frames/2.png", bytes: new Uint8Array(files.frameTwo) },
			{ resourceName: "frames/1.png", bytes: new Uint8Array(files.frameOne) },
		]);
		expect(requestedPacks({ requests })).toEqual(["pack-0000.bin"]);
	});

	it("fetches only the files that are not stored yet", async () => {
		const { files, gallery, requests } = setup();
		await gallery.open(ignoreProgress);
		const { primary } = await gallery.download({
			itemId: "9003",
			...ignoreProgress,
		});
		await truncate(join(cacheRoot, primary.checksumSha256), 3);

		const [listed] = await gallery.listItems({ categoryId: "202" });
		expect(listed.cached).toBe(false);
		const repaired = await gallery.download({
			itemId: "9003",
			...ignoreProgress,
		});
		expect(repaired.primary.bytes).toEqual(new Uint8Array(files.video));
		expect(requests.at(-1)).toEqual({
			name: "pack-0001.bin",
			range: { start: 0, bytes: files.video.length },
		});
	});

	it("still works when ranges are ignored on the way", async () => {
		const { files, gallery } = setup({ ignoreRange: true });
		await gallery.open(ignoreProgress);
		const selection = await gallery.download({
			itemId: "9001",
			...ignoreProgress,
		});
		expect(selection.primary.bytes).toEqual(new Uint8Array(files.gif));
	});

	it("shares one download between clicks on the same sticker", async () => {
		const { gallery, requests } = setup();
		await gallery.open(ignoreProgress);
		const [first, second] = await Promise.all([
			gallery.download({ itemId: "9001", ...ignoreProgress }),
			gallery.download({ itemId: "9001", ...ignoreProgress }),
		]);
		expect(second).toBe(first);
		expect(requestedPacks({ requests })).toHaveLength(1);
	});

	it("confirms access on every opening but reads the index once", async () => {
		const { authorize, createGallery, gallery, pin, requests } = setup();
		await gallery.open(ignoreProgress);
		await gallery.open(ignoreProgress);
		expect(authorize).toHaveBeenCalledTimes(2);
		expect(requests).toEqual([{ name: pin.name }]);

		// After a restart the verified copy on disk is enough.
		await createGallery().open(ignoreProgress);
		expect(authorize).toHaveBeenCalledTimes(3);
		expect(requests).toEqual([{ name: pin.name }]);
	});

	it("locks again when the member has signed out, even for stored stickers", async () => {
		const { authorize, gallery } = setup();
		await gallery.open(ignoreProgress);
		await gallery.download({ itemId: "9001", ...ignoreProgress });

		authorize.mockRejectedValueOnce(signedOut);
		await expect(gallery.open(ignoreProgress)).rejects.toMatchObject({
			code: "signed-out",
		});
		await expect(
			gallery.listItems({ categoryId: "201" })
		).rejects.toMatchObject({ code: "locked" });
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).rejects.toMatchObject({ code: "locked" });

		await gallery.open(ignoreProgress);
		await expect(
			gallery.listItems({ categoryId: "201" })
		).resolves.toHaveLength(2);
	});

	it("locks when a download finds that access is gone", async () => {
		const online = setup();
		let refusal: Error | undefined;
		const gallery = createReleaseGallery({
			authorize: online.authorize,
			cacheRoot,
			download: (request) =>
				refusal ? Promise.reject(refusal) : online.download(request),
			pin: online.pin,
		});
		await gallery.open(ignoreProgress);
		refusal = signedOut;
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).rejects.toMatchObject({ code: "signed-out" });
		await expect(
			gallery.listItems({ categoryId: "201" })
		).rejects.toMatchObject({ code: "locked" });
	});

	it("does not let an old refusal lock a gallery that was opened again", async () => {
		const online = setup();
		let refuse: (error: Error) => void = () => undefined;
		const refusal = new Promise<never>((_resolve, reject) => {
			refuse = reject;
		});
		const gallery = createReleaseGallery({
			authorize: online.authorize,
			cacheRoot,
			download: (request) =>
				request.asset.name === online.pin.name
					? online.download(request)
					: refusal,
			pin: online.pin,
		});
		await gallery.open(ignoreProgress);
		const oldDownload = gallery.download({ itemId: "9001", ...ignoreProgress });
		await gallery.open(ignoreProgress);
		refuse(signedOut);
		await expect(oldDownload).rejects.toMatchObject({ code: "signed-out" });
		await expect(
			gallery.listItems({ categoryId: "201" })
		).resolves.toHaveLength(2);
	});

	it("serves nothing while access is being checked again", async () => {
		const { authorize, gallery } = setup();
		await gallery.open(ignoreProgress);
		let confirm: (id: number) => void = () => undefined;
		authorize.mockReturnValueOnce(
			new Promise<number>((resolve) => {
				confirm = resolve;
			})
		);
		const reopening = gallery.open(ignoreProgress);
		const sharedCheck = gallery.open(ignoreProgress);
		await expect(
			gallery.listItems({ categoryId: "201" })
		).rejects.toMatchObject({ code: "locked" });
		confirm(1);
		await Promise.all([reopening, sharedCheck]);
		expect(authorize).toHaveBeenCalledTimes(2);
		await expect(
			gallery.listItems({ categoryId: "201" })
		).resolves.toHaveLength(2);
	});

	it("keeps working offline while it stays open, for stored stickers only", async () => {
		const offline = new ModelAccessError("secret", { failure: "offline" });
		const online = setup();
		let isOnline = true;
		const gallery = createReleaseGallery({
			authorize: online.authorize,
			cacheRoot,
			download: (request) =>
				isOnline ? online.download(request) : Promise.reject(offline),
			pin: online.pin,
		});
		await gallery.open(ignoreProgress);
		await gallery.download({ itemId: "9001", ...ignoreProgress });
		isOnline = false;
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).resolves.toMatchObject({ id: "9001" });
		await expect(
			gallery.download({ itemId: "9002", ...ignoreProgress })
		).rejects.toMatchObject({ code: "offline" });
	});

	it("refuses a changed pack, keeps nothing, and can try again", async () => {
		const { assets, files, gallery } = setup();
		await gallery.open(ignoreProgress);
		const original = assets["pack-0000.bin"];
		const changed = Buffer.from(original);
		changed[files.original.length + 20] ^= 1;
		assets["pack-0000.bin"] = changed;
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).rejects.toMatchObject({ code: "integrity" });
		expect(await readdir(cacheRoot)).toEqual(["downloads"]);

		assets["pack-0000.bin"] = original;
		await expect(
			gallery.download({ itemId: "9001", ...ignoreProgress })
		).resolves.toMatchObject({ id: "9001" });
	});

	it("refuses a changed index and keeps no copy of it", async () => {
		const { assets, gallery, pin } = setup();
		const changed = Buffer.from(assets[pin.name]);
		changed[20] ^= 1;
		assets[pin.name] = changed;
		await expect(gallery.open(ignoreProgress)).rejects.toMatchObject({
			code: "integrity",
		});
		expect(await readdir(join(cacheRoot, "downloads", pin.sha256))).toEqual([]);
		await expect(
			gallery.listItems({ categoryId: "201" })
		).rejects.toMatchObject({ code: "locked" });
	});

	it.each([
		"cache root",
		"downloads folder",
		"index folder",
	])("refuses to use a linked %s for the index", async (level) => {
		const { gallery, pin, requests } = setup();
		const outside = join(folder.path, "outside");
		await mkdir(outside);
		await writeFile(join(outside, "keep"), "keep");
		const linked = {
			"cache root": cacheRoot,
			"downloads folder": join(cacheRoot, "downloads"),
			"index folder": join(cacheRoot, "downloads", pin.sha256),
		}[level] as string;
		await mkdir(join(linked, ".."), { recursive: true });
		await symlink(outside, linked);

		await expect(gallery.open(ignoreProgress)).rejects.toMatchObject({
			code: "storage",
		});
		expect(requests).toEqual([]);
		expect(await readdir(outside)).toEqual(["keep"]);
	});

	it("ignores a symlink in place of a legacy shard directory", async () => {
		const { gallery } = setup();
		await gallery.open(ignoreProgress);
		const outside = join(folder.path, "outside");
		await mkdir(outside);
		await symlink(outside, join(cacheRoot, "files"));
		await gallery.download({ itemId: "9001", ...ignoreProgress });
		expect(await readdir(outside)).toEqual([]);
	});

	it("reports a blocked cache entry without revealing the cache path", async () => {
		const { gallery, files } = setup();
		await gallery.open(ignoreProgress);
		await mkdir(join(cacheRoot, sha256({ bytes: files.gif })));
		const error = await gallery
			.download({ itemId: "9001", ...ignoreProgress })
			.catch((reason: unknown) => reason);
		expect(error).toMatchObject({ code: "storage" });
		expect(String(error)).not.toContain(folder.path);
	});

	it("reports an unknown sticker", async () => {
		const { gallery } = setup();
		await gallery.open(ignoreProgress);
		await expect(
			gallery.download({ itemId: "../9001", ...ignoreProgress })
		).rejects.toMatchObject({ code: "not-found" });
	});
});
