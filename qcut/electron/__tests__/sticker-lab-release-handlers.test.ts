import { beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";

const mocks = vi.hoisted(() => ({
	createReleaseGallery: vi.fn(),
	getPath: vi.fn(() => "/mock/user-data"),
}));

vi.mock("electron", () => ({
	app: { getPath: mocks.getPath },
	ipcMain: { handle: vi.fn() },
}));

vi.mock("../native-pipeline/stickers/release-gallery/gallery.js", () => ({
	createReleaseGallery: mocks.createReleaseGallery,
}));

import { ipcMain } from "electron";
import { registerStickerLabReleaseHandlers } from "../main-ipc/sticker-lab-release-handlers";
import { ModelAccessError } from "../model-manager/release";
import { ReleaseGalleryError } from "../native-pipeline/stickers/release-gallery/errors";
import type { ReleaseGallery } from "../native-pipeline/stickers/release-gallery/gallery";
import type {
	StickerLabReleaseGallery,
	StickerLabReleaseItem,
	StickerLabReleaseSelection,
} from "../preload-types/api-types/sticker-lab-api";

const PROGRESS_CHANNEL = "sticker-lab:release-progress";

const opened: StickerLabReleaseGallery = {
	categories: [
		{ id: "test-shapes", label: "Test shapes", itemCount: 1, restricted: true },
	],
	itemCount: 1,
};
const item: StickerLabReleaseItem = {
	id: "123",
	displayName: "Test square",
	origin: "reference",
	playback: { kind: "static" },
	thumbnail: "data:image/webp;base64,AAAA",
	byteSize: 4,
	cached: false,
};
const selection: StickerLabReleaseSelection = {
	id: item.id,
	origin: "reference",
	batchId: "jianying-2026-08-23-batch-18-v2",
	primary: {
		bytes: new Uint8Array([137, 80, 78, 71]),
		checksumSha256: "a".repeat(64),
		fileName: "123.png",
		mimeType: "image/png",
	},
};

/** Every channel that answers with a result, and the gallery method behind it. */
const resultChannels = [
	{ channel: "sticker-lab:release-open", method: "open", payload: undefined },
	{
		channel: "sticker-lab:release-items",
		method: "listItems",
		payload: { categoryId: "test-shapes" },
	},
	{
		channel: "sticker-lab:release-download",
		method: "download",
		payload: { itemId: "123" },
	},
] as const;

function createFakeGallery(overrides: Partial<ReleaseGallery> = {}) {
	return {
		isConfigured: vi.fn(() => true),
		open: vi.fn(async () => opened),
		listItems: vi.fn(async () => [item]),
		download: vi.fn(async () => selection),
		...overrides,
	};
}

function createSender({ isDestroyed = () => false } = {}) {
	return { isDestroyed: vi.fn(isDestroyed), send: vi.fn() };
}

async function call({
	channel,
	payload,
	sender = createSender(),
}: {
	channel: string;
	payload?: unknown;
	sender?: ReturnType<typeof createSender>;
}): Promise<unknown> {
	const registration = vi
		.mocked(ipcMain.handle)
		.mock.calls.find(([registeredChannel]) => registeredChannel === channel);
	if (!registration) throw new Error(`Missing IPC handler: ${channel}`);
	const handler = registration[1] as (
		event: unknown,
		value?: unknown
	) => Promise<unknown>;
	return handler({ sender }, payload);
}

describe("Sticker Lab release IPC handlers", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("creates one gallery in the QCut data folder, on first use", async () => {
		mocks.createReleaseGallery.mockReturnValue(createFakeGallery());
		registerStickerLabReleaseHandlers();
		expect(mocks.getPath).not.toHaveBeenCalled();
		expect(mocks.createReleaseGallery).not.toHaveBeenCalled();

		await call({ channel: "sticker-lab:release-status" });
		for (const { channel, payload } of resultChannels) {
			await call({ channel, payload });
		}

		expect(mocks.getPath.mock.calls).toEqual([["userData"]]);
		expect(mocks.createReleaseGallery.mock.calls).toEqual([
			[{ cacheRoot: path.join("/mock/user-data", "private-stickers") }],
		]);
	});

	it("wraps what the gallery returns", async () => {
		const gallery = createFakeGallery();
		registerStickerLabReleaseHandlers({ createGallery: () => gallery });

		expect(await call({ channel: "sticker-lab:release-open" })).toEqual({
			ok: true,
			value: opened,
		});
		expect(
			await call({
				channel: "sticker-lab:release-items",
				payload: { categoryId: "test-shapes" },
			})
		).toEqual({ ok: true, value: [item] });
		expect(
			await call({
				channel: "sticker-lab:release-download",
				payload: { itemId: "123" },
			})
		).toEqual({ ok: true, value: selection });
		expect(gallery.listItems).toHaveBeenCalledWith({
			categoryId: "test-shapes",
		});
	});

	it("reports whether this build has a gallery, and never fails", async () => {
		const createGallery = vi
			.fn()
			.mockReturnValueOnce(createFakeGallery({ isConfigured: () => false }))
			.mockImplementationOnce(() => {
				throw new Error("no data folder");
			});
		registerStickerLabReleaseHandlers({ createGallery });
		expect(await call({ channel: "sticker-lab:release-status" })).toBe(false);

		vi.mocked(ipcMain.handle).mockClear();
		registerStickerLabReleaseHandlers({ createGallery });
		expect(await call({ channel: "sticker-lab:release-status" })).toBe(false);

		vi.mocked(ipcMain.handle).mockClear();
		registerStickerLabReleaseHandlers({ createGallery: createFakeGallery });
		expect(await call({ channel: "sticker-lab:release-status" })).toBe(true);
	});

	it.each(
		resultChannels
	)("answers $channel with the code of a gallery error", async ({
		channel,
		method,
		payload,
	}) => {
		const fail = vi
			.fn()
			.mockRejectedValueOnce(new ReleaseGalleryError({ code: "locked" }))
			.mockRejectedValueOnce(
				new ReleaseGalleryError({
					code: "invalid-index",
					detail: "items.3.thumbnail",
				})
			)
			.mockRejectedValueOnce(
				new ModelAccessError("not shown", { failure: "signed-out" })
			);
		registerStickerLabReleaseHandlers({
			createGallery: () => createFakeGallery({ [method]: fail }),
		});

		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "locked",
		});
		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "invalid-index",
			detail: "items.3.thumbnail",
		});
		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "signed-out",
		});
	});

	it.each(
		resultChannels
	)("keeps paths and addresses out of the $channel answer", async ({
		channel,
		method,
		payload,
	}) => {
		const location = "/mock/user-data/private-stickers";
		const fail = vi
			.fn()
			.mockRejectedValueOnce(
				new Error(`${location} from https://example.invalid/asset?sig=fake`)
			)
			.mockRejectedValueOnce(
				Object.assign(new Error(`EACCES: permission denied, ${location}`), {
					code: "EACCES",
					path: location,
					syscall: "open",
				})
			)
			.mockRejectedValueOnce(location);
		registerStickerLabReleaseHandlers({
			createGallery: () => createFakeGallery({ [method]: fail }),
		});

		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "unavailable",
		});
		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "storage",
		});
		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "unavailable",
		});
	});

	it.each(
		resultChannels
	)("answers $channel when the gallery cannot be created", async ({
		channel,
		payload,
	}) => {
		registerStickerLabReleaseHandlers({
			createGallery: () => {
				throw new Error("no folder at /mock/user-data");
			},
		});

		expect(await call({ channel, payload })).toStrictEqual({
			ok: false,
			code: "unavailable",
		});
	});

	it.each([
		{ channel: "sticker-lab:release-items", field: "categoryId" },
		{ channel: "sticker-lab:release-download", field: "itemId" },
	])("needs one usable $field", async ({ channel, field }) => {
		const createGallery = vi.fn(() => createFakeGallery());
		registerStickerLabReleaseHandlers({ createGallery });

		const unusable: unknown[] = [
			undefined,
			null,
			"123",
			123,
			[],
			{},
			{ id: "123" },
			{ [field]: undefined },
			{ [field]: 123 },
			{ [field]: ["123"] },
			{ [field]: "" },
			{ [field]: "1".repeat(181) },
		];
		for (const payload of unusable) {
			expect(await call({ channel, payload })).toStrictEqual({
				ok: false,
				code: "not-found",
			});
		}
		expect(createGallery).not.toHaveBeenCalled();

		expect(
			await call({ channel, payload: { [field]: "1".repeat(180) } })
		).toMatchObject({ ok: true });
	});

	it("passes on the ID and nothing else from a request", async () => {
		const gallery = createFakeGallery();
		const createGallery = vi.fn(() => gallery);
		registerStickerLabReleaseHandlers({ createGallery });
		const extras = {
			cacheRoot: "/mock/elsewhere",
			filePath: "/mock/elsewhere/file",
			repository: "mock/other",
			tag: "other",
			url: "https://example.invalid/other",
			onProgress: "not a function",
		};

		await call({ channel: "sticker-lab:release-open", payload: extras });
		await call({
			channel: "sticker-lab:release-items",
			payload: { ...extras, categoryId: "test-shapes" },
		});
		await call({
			channel: "sticker-lab:release-download",
			payload: { ...extras, itemId: "123" },
		});

		expect(createGallery.mock.calls).toEqual([[]]);
		expect(gallery.open.mock.calls).toEqual([
			[{ onProgress: expect.any(Function) }],
		]);
		expect(gallery.listItems.mock.calls).toEqual([
			[{ categoryId: "test-shapes" }],
		]);
		expect(gallery.download.mock.calls).toEqual([
			[{ itemId: "123", onProgress: expect.any(Function) }],
		]);
	});

	it("sends each new percent to the window that asked", async () => {
		const report = ({
			onProgress,
			percents,
		}: {
			onProgress: (percent: number) => void;
			percents: number[];
		}) => {
			for (const percent of percents) onProgress(percent);
		};
		registerStickerLabReleaseHandlers({
			createGallery: () =>
				createFakeGallery({
					open: async ({ onProgress }) => {
						report({ onProgress, percents: [0, 0, 50, 100, 100] });
						return opened;
					},
					// A fallback starts the count again.
					download: async ({ onProgress }) => {
						report({ onProgress, percents: [0, 80, 80, 0, 100] });
						return selection;
					},
				}),
		});
		const opener = createSender();
		const downloader = createSender();

		await call({ channel: "sticker-lab:release-open", sender: opener });
		await call({
			channel: "sticker-lab:release-download",
			payload: { itemId: "123" },
			sender: downloader,
		});

		expect(opener.send.mock.calls).toEqual(
			[0, 50, 100].map((percent) => [PROGRESS_CHANNEL, { percent }])
		);
		expect(opener.send.mock.calls[0]?.[1]).not.toHaveProperty("itemId");
		expect(downloader.send.mock.calls).toEqual(
			[0, 80, 0, 100].map((percent) => [
				PROGRESS_CHANNEL,
				{ itemId: "123", percent },
			])
		);
	});

	it("finishes a download after its window is gone, without sending", async () => {
		let isGone = false;
		const sender = createSender({ isDestroyed: () => isGone });
		registerStickerLabReleaseHandlers({
			createGallery: () =>
				createFakeGallery({
					download: async ({ onProgress }) => {
						onProgress(10);
						isGone = true;
						onProgress(20);
						return selection;
					},
				}),
		});

		expect(
			await call({
				channel: "sticker-lab:release-download",
				payload: { itemId: "123" },
				sender,
			})
		).toEqual({ ok: true, value: selection });
		expect(sender.send.mock.calls).toEqual([
			[PROGRESS_CHANNEL, { itemId: "123", percent: 10 }],
		]);
	});
});
