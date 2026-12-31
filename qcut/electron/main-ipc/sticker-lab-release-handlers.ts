import { join } from "node:path";
import {
	app,
	ipcMain,
	type IpcMainInvokeEvent,
	type WebContents,
} from "electron";
import {
	ReleaseGalleryError,
	toReleaseGalleryError,
} from "../native-pipeline/stickers/release-gallery/errors.js";
import {
	createReleaseGallery,
	type ReleaseGallery,
} from "../native-pipeline/stickers/release-gallery/gallery.js";
import type {
	StickerLabReleaseGallery,
	StickerLabReleaseItem,
	StickerLabReleaseProgress,
	StickerLabReleaseResult,
	StickerLabReleaseSelection,
} from "../preload-types/api-types/sticker-lab-api.js";

const MAX_ID_LENGTH = 180;

function createDefaultGallery(): ReleaseGallery {
	return createReleaseGallery({
		cacheRoot: join(app.getPath("userData"), "private-stickers"),
	});
}

/** Reads one ID and nothing else, so a caller can never name a file or address. */
function requestedId({
	field,
	value,
}: {
	field: "categoryId" | "itemId";
	value: unknown;
}): string {
	const id: unknown =
		typeof value === "object" && value !== null
			? Reflect.get(value, field)
			: undefined;
	if (typeof id !== "string" || !id || id.length > MAX_ID_LENGTH) {
		throw new ReleaseGalleryError({ code: "not-found" });
	}
	return id;
}

/** Raw errors can quote paths and addresses, so only a fixed code goes back. */
async function toResult<TValue>({
	run,
}: {
	run: () => Promise<TValue>;
}): Promise<StickerLabReleaseResult<TValue>> {
	try {
		return { ok: true, value: await run() };
	} catch (error) {
		const { code, detail } = toReleaseGalleryError({
			error,
			fallback: "unavailable",
		});
		return { ok: false, code, ...(detail === undefined ? {} : { detail }) };
	}
}

/** Updates only the window that asked, and only when the number changes. */
function progressReporter({
	itemId,
	sender,
}: {
	itemId?: string;
	sender: WebContents;
}): (percent: number) => void {
	let lastPercent: number | undefined;
	return (percent) => {
		if (percent === lastPercent || sender.isDestroyed()) return;
		lastPercent = percent;
		const progress: StickerLabReleaseProgress = {
			...(itemId === undefined ? {} : { itemId }),
			percent,
		};
		sender.send("sticker-lab:release-progress", progress);
	};
}

export function registerStickerLabReleaseHandlers({
	createGallery = createDefaultGallery,
}: {
	createGallery?: () => ReleaseGallery;
} = {}): void {
	let gallery: ReleaseGallery | undefined;
	const sharedGallery = (): ReleaseGallery => {
		gallery ??= createGallery();
		return gallery;
	};

	ipcMain.handle("sticker-lab:release-status", async (): Promise<boolean> => {
		try {
			return sharedGallery().isConfigured();
		} catch {
			return false;
		}
	});
	ipcMain.handle(
		"sticker-lab:release-open",
		async (
			event: IpcMainInvokeEvent
		): Promise<StickerLabReleaseResult<StickerLabReleaseGallery>> =>
			toResult({
				run: async () =>
					sharedGallery().open({
						onProgress: progressReporter({ sender: event.sender }),
					}),
			})
	);
	ipcMain.handle(
		"sticker-lab:release-items",
		async (
			_event: IpcMainInvokeEvent,
			value: unknown
		): Promise<StickerLabReleaseResult<StickerLabReleaseItem[]>> =>
			toResult({
				run: async () => {
					const categoryId = requestedId({ field: "categoryId", value });
					return sharedGallery().listItems({ categoryId });
				},
			})
	);
	ipcMain.handle(
		"sticker-lab:release-download",
		async (
			event: IpcMainInvokeEvent,
			value: unknown
		): Promise<StickerLabReleaseResult<StickerLabReleaseSelection>> =>
			toResult({
				run: async () => {
					const itemId = requestedId({ field: "itemId", value });
					return sharedGallery().download({
						itemId,
						onProgress: progressReporter({ itemId, sender: event.sender }),
					});
				},
			})
	);
}
