import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, on, removeListener } = vi.hoisted(() => ({
	invoke: vi.fn(),
	on: vi.fn(),
	removeListener: vi.fn(),
}));

vi.mock("electron", () => ({
	ipcRenderer: { invoke, on, removeListener },
}));

import { createStickerLabAPI } from "../preload-integrations";

function createReleaseAPI() {
	const { release } = createStickerLabAPI();
	if (!release) throw new Error("Missing Sticker Lab release API");
	return release;
}

describe("Sticker Lab preload API", () => {
	beforeEach(() => {
		invoke.mockReset();
		invoke.mockResolvedValue(undefined);
		on.mockReset();
		removeListener.mockReset();
	});

	it("uses object payloads for discovery and verified reads", async () => {
		const stickerLab = createStickerLabAPI();

		await stickerLab.discoverLocalReferences({});
		await stickerLab.discoverLocalReferences({ rootPath: "/private/stickers" });
		await stickerLab.readLocalReference({
			rootPath: "/private/stickers",
			batchId: "jianying-2026-08-23-batch-18-v2",
			stickerId: "123",
		});
		await stickerLab.readLocalReference({
			rootPath: "/private/stickers",
			batchId: "jianying-2026-08-28-batch-99",
			stickerId: "990103",
			resourceName: "runtime/alpha.webm",
		});

		expect(invoke.mock.calls).toEqual([
			["sticker-lab:discover-local-references", {}],
			[
				"sticker-lab:discover-local-references",
				{ rootPath: "/private/stickers" },
			],
			[
				"sticker-lab:read-local-reference",
				{
					rootPath: "/private/stickers",
					batchId: "jianying-2026-08-23-batch-18-v2",
					stickerId: "123",
				},
			],
			[
				"sticker-lab:read-local-reference",
				{
					rootPath: "/private/stickers",
					batchId: "jianying-2026-08-28-batch-99",
					stickerId: "990103",
					resourceName: "runtime/alpha.webm",
				},
			],
		]);
	});

	it("asks the release gallery by ID and forwards nothing else", async () => {
		const release = createReleaseAPI();
		const category = { categoryId: "test-shapes", filePath: "/mock/file" };
		const sticker = { itemId: "123", filePath: "/mock/file" };

		await release.isConfigured();
		await release.open();
		await release.listItems(category);
		await release.download(sticker);

		expect(invoke.mock.calls).toEqual([
			["sticker-lab:release-status"],
			["sticker-lab:release-open"],
			["sticker-lab:release-items", { categoryId: "test-shapes" }],
			["sticker-lab:release-download", { itemId: "123" }],
		]);
	});

	it("returns release answers unchanged", async () => {
		const release = createReleaseAPI();
		const answer = { ok: false, code: "offline" };
		invoke.mockResolvedValue(answer);

		expect(await release.open()).toBe(answer);
		expect(await release.listItems({ categoryId: "test-shapes" })).toBe(answer);
		expect(await release.download({ itemId: "123" })).toBe(answer);
	});

	it("reports release progress until it is unsubscribed", () => {
		const callback = vi.fn();
		const unsubscribe = createReleaseAPI().onProgress(callback);
		expect(on).toHaveBeenCalledTimes(1);
		const [channel, listener] = on.mock.calls[0];
		expect(channel).toBe("sticker-lab:release-progress");

		// The renderer gets the numbers, never the Electron event.
		listener({ sender: "event" }, { itemId: "123", percent: 40 });
		expect(callback.mock.calls).toEqual([[{ itemId: "123", percent: 40 }]]);
		expect(removeListener).not.toHaveBeenCalled();

		unsubscribe();
		expect(removeListener).toHaveBeenCalledTimes(1);
		expect(removeListener.mock.calls[0][0]).toBe(channel);
		expect(removeListener.mock.calls[0][1]).toBe(listener);
	});
});
