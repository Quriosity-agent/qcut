import type {
	StickerLabReleaseAPI,
	StickerLabReleaseCategory,
	StickerLabReleaseFile,
	StickerLabReleaseItem,
	StickerLabReleaseProgress,
	StickerLabReleaseSelection,
} from "@qcut/platform-core";
import { vi } from "vitest";

/** Restricted categories come first, as the desktop app sends them. */
export const RELEASE_CATEGORIES: StickerLabReleaseCategory[] = [
	{ id: "test-arrows", label: "测试箭头", itemCount: 2, restricted: true },
	{ id: "test-moods", label: "测试情绪", itemCount: 1, restricted: true },
	{ id: "test-shapes", label: "测试图形", itemCount: 1, restricted: false },
];

export function createReleaseItem({
	id,
	...overrides
}: Partial<StickerLabReleaseItem> & { id: string }): StickerLabReleaseItem {
	return {
		id,
		displayName: `测试贴纸 ${id}`,
		origin: "reference",
		playback: { kind: "static" },
		thumbnail: "data:image/webp;base64,UklGRg==",
		byteSize: 2048,
		cached: false,
		...overrides,
	};
}

export function createReleaseFile(
	overrides: Partial<StickerLabReleaseFile> = {}
): StickerLabReleaseFile {
	return {
		bytes: new Uint8Array([1, 2, 3, 4]),
		checksumSha256: "a".repeat(64),
		fileName: "测试贴纸.png",
		mimeType: "image/png",
		...overrides,
	};
}

export function createReleaseSelection({
	id,
	...overrides
}: Partial<StickerLabReleaseSelection> & {
	id: string;
}): StickerLabReleaseSelection {
	return {
		id,
		origin: "reference",
		batchId: "test-batch-7",
		primary: createReleaseFile(),
		...overrides,
	};
}

/** An answer the test gives later. */
export function createPendingAnswer<TValue>() {
	let resolve!: (value: TValue) => void;
	const promise = new Promise<TValue>((settle) => {
		resolve = settle;
	});
	return { promise, resolve };
}

/** A gallery that works. Tests replace the answers they care about. */
export function createReleaseBridge() {
	const listeners = new Set<(progress: StickerLabReleaseProgress) => void>();
	const items: Record<string, StickerLabReleaseItem[]> = {
		"test-arrows": [
			createReleaseItem({ id: "101" }),
			createReleaseItem({ id: "102" }),
		],
		"test-moods": [createReleaseItem({ id: "201" })],
		"test-shapes": [createReleaseItem({ id: "shape-one", origin: "qcut" })],
	};
	const release = {
		isConfigured: vi.fn<StickerLabReleaseAPI["isConfigured"]>(async () => true),
		open: vi.fn<StickerLabReleaseAPI["open"]>(async () => ({
			ok: true,
			value: { categories: RELEASE_CATEGORIES, itemCount: 4 },
		})),
		listItems: vi.fn<StickerLabReleaseAPI["listItems"]>(
			async ({ categoryId }) => ({ ok: true, value: items[categoryId] ?? [] })
		),
		download: vi.fn<StickerLabReleaseAPI["download"]>(async ({ itemId }) => ({
			ok: true,
			value: createReleaseSelection({ id: itemId }),
		})),
		onProgress: vi.fn<StickerLabReleaseAPI["onProgress"]>((callback) => {
			listeners.add(callback);
			return () => {
				listeners.delete(callback);
			};
		}),
	};
	return {
		release,
		countListeners: () => listeners.size,
		reportProgress: (progress: StickerLabReleaseProgress) => {
			for (const listener of listeners) listener(progress);
		},
	};
}
