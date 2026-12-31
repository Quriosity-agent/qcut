import { join } from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { ModelAccessError } from "../../../model-manager/release";
import { createReleaseGallery } from "../release-gallery/gallery";
import {
	createFakeDownload,
	createRelease,
	createTemporaryFolder,
	packIndex,
} from "./fixtures/release-gallery";

const ignoreProgress = { onProgress: () => undefined };

async function startPendingDownload() {
	const folder = await createTemporaryFolder();
	onTestFinished(folder.remove);
	const { index, packs } = createRelease();
	const { bytes, pin } = packIndex({ index });
	const { download } = createFakeDownload({
		assets: { [pin.name]: bytes, "pack-0000.bin": packs[0] },
	});
	const transport = vi.fn(download);
	const authorize = vi.fn().mockResolvedValue(1);
	const gallery = createReleaseGallery({
		cacheRoot: join(folder.path, "private-stickers"),
		authorize,
		download: transport,
		pin,
	});
	await gallery.open(ignoreProgress);
	let finish!: (error?: Error) => void;
	const started = new Promise<void>((ready) => {
		transport.mockImplementationOnce(
			(request) =>
				new Promise((resolve, reject) => {
					finish = (error) =>
						error ? reject(error) : resolve(download(request));
					ready();
				})
		);
	});
	const onProgress = vi.fn();
	const pending = gallery.download({ itemId: "9001", onProgress });
	await started;
	return { authorize, gallery, finish, onProgress, pending, transport };
}

describe("Private sticker access during a download", () => {
	it.each([
		"signed-out",
		"denied",
	] as const)("withholds a late selection after another request reports %s, even after re-entry", async (failure) => {
		const { gallery, finish, onProgress, pending, transport } =
			await startPendingDownload();
		transport.mockRejectedValueOnce(new ModelAccessError("test", { failure }));
		await expect(
			gallery.download({ itemId: "9002", ...ignoreProgress })
		).rejects.toMatchObject({ code: failure });
		await gallery.open(ignoreProgress);
		finish();
		await expect(pending).rejects.toMatchObject({ code: "locked" });
		expect(onProgress).not.toHaveBeenCalled();
		await expect(
			gallery.listItems({ categoryId: "201" })
		).resolves.toHaveLength(2);
	});

	it("withholds the selection when reauthorization fails", async () => {
		const { authorize, gallery, finish, pending } =
			await startPendingDownload();
		authorize.mockRejectedValueOnce(
			new ModelAccessError("test", { failure: "denied" })
		);
		await expect(gallery.open(ignoreProgress)).rejects.toMatchObject({
			code: "denied",
		});
		finish();
		await expect(pending).rejects.toMatchObject({ code: "locked" });
	});

	it("preserves the selection across a successful reauthorization", async () => {
		const { gallery, finish, pending } = await startPendingDownload();
		await gallery.open(ignoreProgress);
		finish();
		await expect(pending).resolves.toMatchObject({ id: "9001" });
	});

	it.each([
		"denied",
		"offline",
	] as const)("does not share a previous visit's %s failure with a new click", async (failure) => {
		const { gallery, finish, pending, transport } =
			await startPendingDownload();
		await gallery.open(ignoreProgress);
		const fresh = gallery.download({ itemId: "9001", ...ignoreProgress });
		finish(new ModelAccessError("test", { failure }));
		const [oldResult, newResult] = await Promise.allSettled([pending, fresh]);
		expect(oldResult).toMatchObject({
			status: "rejected",
			reason: { code: failure },
		});
		expect(newResult).toMatchObject({
			status: "fulfilled",
			value: { id: "9001" },
		});
		expect(transport).toHaveBeenCalledTimes(3);
	});
});
