import type { StickerLabReleaseAPI } from "@qcut/platform-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createPendingAnswer,
	createReleaseBridge,
	createReleaseItem,
	createReleaseSelection,
	RELEASE_CATEGORIES,
} from "@/lib/stickers/__tests__/fixtures/sticker-lab-release";
import { stickerLabReleaseMessage } from "@/lib/stickers/sticker-lab-release";
import { useStickerLabReleaseStore } from "../sticker-lab-release-store";

const mocks = vi.hoisted(() => ({
	projectId: "project-a",
	release: null as StickerLabReleaseAPI | null,
}));

vi.mock("@/lib/stickers/sticker-lab-release", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@/lib/stickers/sticker-lab-release")>();
	return { ...actual, getStickerLabRelease: () => mocks.release };
});

vi.mock("@/stores/project-store", () => ({
	useProjectStore: {
		getState: () => ({ activeProject: { id: mocks.projectId } }),
	},
}));

type OpenAnswer = Awaited<ReturnType<StickerLabReleaseAPI["open"]>>;
type ItemsAnswer = Awaited<ReturnType<StickerLabReleaseAPI["listItems"]>>;
type DownloadAnswer = Awaited<ReturnType<StickerLabReleaseAPI["download"]>>;

const LOST_ACCESS = ["denied", "locked", "signed-out"] as const;

const gallery = () => useStickerLabReleaseStore.getState();
const itemIds = () => gallery().items?.map(({ id }) => id) ?? null;

let bridge: ReturnType<typeof createReleaseBridge>;

beforeEach(() => {
	bridge = createReleaseBridge();
	mocks.projectId = "project-a";
	mocks.release = bridge.release;
	gallery().close();
	useStickerLabReleaseStore.setState({ isConfigured: false, jobs: {} });
});

/** Everything that could show something from an earlier visit. */
function expectNothingListed() {
	expect(gallery()).toMatchObject({
		categories: [],
		items: null,
		selectedCategoryId: null,
	});
}

describe("internal gallery availability", () => {
	it("is configured only when the desktop app says so", async () => {
		await gallery().checkConfigured();
		expect(gallery().isConfigured).toBe(true);

		bridge.release.isConfigured.mockResolvedValue(false);
		await gallery().checkConfigured();
		expect(gallery().isConfigured).toBe(false);
	});

	it("is not configured without a bridge or an answer", async () => {
		bridge.release.isConfigured.mockRejectedValue(new Error("No handler"));
		await gallery().checkConfigured();
		expect(gallery().isConfigured).toBe(false);

		mocks.release = null;
		await gallery().checkConfigured();
		expect(gallery().isConfigured).toBe(false);
	});
});

describe("internal gallery visits", () => {
	it("opens on the first category and loads only that one", async () => {
		await gallery().open();

		expect(gallery()).toMatchObject({
			status: "open",
			categories: RELEASE_CATEGORIES,
			selectedCategoryId: "test-arrows",
		});
		expect(itemIds()).toEqual(["101", "102"]);
		expect(bridge.release.listItems.mock.calls).toEqual([
			[{ categoryId: "test-arrows" }],
		]);
		expect(bridge.release.download).not.toHaveBeenCalled();
	});

	it("shows nothing while access is confirmed again", async () => {
		await gallery().open();
		const answer = createPendingAnswer<OpenAnswer>();
		bridge.release.open.mockReturnValue(answer.promise);

		const reopened = gallery().open();
		expect(gallery()).toMatchObject({ status: "checking", percent: null });
		expectNothingListed();

		bridge.reportProgress({ itemId: "101", percent: 90 });
		expect(gallery().percent).toBeNull();
		bridge.reportProgress({ percent: 40 });
		expect(gallery().percent).toBe(40);

		answer.resolve({ ok: false, code: "signed-out" });
		await reopened;
		expect(gallery()).toMatchObject({
			status: "locked",
			failure: { code: "signed-out" },
		});
		expectNothingListed();
		expect(bridge.countListeners()).toBe(0);
	});

	it("keeps the position of a problem in the catalog", async () => {
		bridge.release.open.mockResolvedValue({
			ok: false,
			code: "invalid-index",
			detail: "items[3].asset",
		});

		await gallery().open();

		expect(gallery().failure).toEqual({
			code: "invalid-index",
			detail: "items[3].asset",
		});
	});

	it("treats a missing or failing bridge as unavailable", async () => {
		bridge.release.open.mockRejectedValue(new Error("No handler"));
		await gallery().open();
		expect(gallery().failure?.code).toBe("unavailable");

		mocks.release = null;
		await gallery().open();
		expect(gallery().failure?.code).toBe("unavailable");
	});

	it("ignores answers that arrive after the gallery closed", async () => {
		const answer = createPendingAnswer<OpenAnswer>();
		bridge.release.open.mockReturnValueOnce(answer.promise);
		const opened = gallery().open();
		gallery().close();
		answer.resolve({
			ok: true,
			value: { categories: RELEASE_CATEGORIES, itemCount: 4 },
		});
		await opened;
		expect(gallery().status).toBe("closed");
		expectNothingListed();

		await gallery().open();
		const items = createPendingAnswer<ItemsAnswer>();
		bridge.release.listItems.mockReturnValueOnce(items.promise);
		const selected = gallery().selectCategory({ categoryId: "test-moods" });
		gallery().close();
		items.resolve({ ok: true, value: [createReleaseItem({ id: "201" })] });
		await selected;
		expectNothingListed();
	});

	it("ignores an earlier check once a newer one has started", async () => {
		const earlier = createPendingAnswer<OpenAnswer>();
		bridge.release.open
			.mockReturnValueOnce(earlier.promise)
			.mockResolvedValueOnce({ ok: false, code: "denied" });

		const first = gallery().open();
		await gallery().open();
		earlier.resolve({
			ok: true,
			value: { categories: RELEASE_CATEGORIES, itemCount: 4 },
		});
		await first;

		expect(gallery()).toMatchObject({
			status: "locked",
			failure: { code: "denied" },
		});
		expectNothingListed();
	});
});

describe("internal gallery categories", () => {
	it("shows only the category selected last", async () => {
		await gallery().open();
		const slow = createPendingAnswer<ItemsAnswer>();
		bridge.release.listItems.mockReturnValueOnce(slow.promise);

		const first = gallery().selectCategory({ categoryId: "test-moods" });
		expect(gallery().items).toBeNull();
		await gallery().selectCategory({ categoryId: "test-shapes" });
		slow.resolve({ ok: true, value: [createReleaseItem({ id: "201" })] });
		await first;

		expect(gallery().selectedCategoryId).toBe("test-shapes");
		expect(itemIds()).toEqual(["shape-one"]);
	});

	it("keeps the gallery open when one category fails", async () => {
		await gallery().open();
		bridge.release.listItems.mockResolvedValueOnce({
			ok: false,
			code: "storage",
		});

		await gallery().selectCategory({ categoryId: "test-moods" });
		expect(gallery()).toMatchObject({
			status: "open",
			categories: RELEASE_CATEGORIES,
			items: null,
			itemsFailure: { code: "storage" },
		});

		await gallery().selectCategory({ categoryId: "test-moods" });
		expect(gallery().itemsFailure).toBeNull();
		expect(itemIds()).toEqual(["201"]);
	});

	it.each(LOST_ACCESS)("locks when a category answers %s", async (code) => {
		await gallery().open();
		bridge.release.listItems.mockResolvedValueOnce({ ok: false, code });

		await gallery().selectCategory({ categoryId: "test-moods" });

		expect(gallery()).toMatchObject({ status: "locked", failure: { code } });
		expectNothingListed();
	});
});

describe("internal gallery downloads", () => {
	const onImport = vi.fn();

	beforeEach(async () => {
		onImport.mockReset().mockResolvedValue(undefined);
		await gallery().open();
	});

	it("downloads and imports once, however often it is clicked", async () => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download.mockReturnValueOnce(answer.promise);

		const click = gallery().addSticker({ itemId: "101", onImport });
		await gallery().addSticker({ itemId: "101", onImport });
		expect(gallery().jobs["101"]).toEqual({
			status: "downloading",
			percent: null,
		});

		answer.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await click;

		expect(bridge.release.download.mock.calls).toEqual([[{ itemId: "101" }]]);
		expect(onImport).toHaveBeenCalledTimes(1);
		expect(onImport).toHaveBeenCalledWith({
			file: expect.any(File),
			metadata: expect.objectContaining({
				batchId: "test-batch-7",
				itemId: "101",
				referenceOnly: true,
			}),
		});
		expect(gallery().jobs).toEqual({});
		expect(gallery().items?.map(({ cached }) => cached)).toEqual([true, false]);
	});

	it("keeps the progress of each sticker apart", async () => {
		const answers = [
			createPendingAnswer<DownloadAnswer>(),
			createPendingAnswer<DownloadAnswer>(),
		];
		for (const { promise } of answers) {
			bridge.release.download.mockReturnValueOnce(promise);
		}
		const first = gallery().addSticker({ itemId: "101", onImport });
		const second = gallery().addSticker({ itemId: "102", onImport });

		bridge.reportProgress({ itemId: "101", percent: 30 });
		bridge.reportProgress({ itemId: "999", percent: 80 });
		bridge.reportProgress({ percent: 80 });
		expect(gallery().jobs).toEqual({
			"101": { status: "downloading", percent: 30 },
			"102": { status: "downloading", percent: null },
		});

		for (const { resolve } of answers) {
			resolve({ ok: false, code: "interrupted" });
		}
		await Promise.all([first, second]);
		expect(bridge.countListeners()).toBe(0);
	});

	it.each([
		"offline",
		"interrupted",
		"integrity",
	] as const)("shows %s on the card and retries on the next click", async (code) => {
		bridge.release.download.mockResolvedValueOnce({ ok: false, code });

		await gallery().addSticker({ itemId: "101", onImport });
		expect(gallery().status).toBe("open");
		expect(gallery().jobs["101"]).toEqual({
			status: "failed",
			message: stickerLabReleaseMessage({ code }),
		});
		expect(onImport).not.toHaveBeenCalled();

		await gallery().addSticker({ itemId: "101", onImport });
		expect(gallery().jobs).toEqual({});
		expect(onImport).toHaveBeenCalledTimes(1);
	});

	it("keeps the download when only the import failed", async () => {
		onImport.mockRejectedValueOnce(new Error("Upload failed"));

		await gallery().addSticker({ itemId: "101", onImport });
		expect(gallery().jobs["101"]).toEqual({
			status: "failed",
			message: "无法添加到时间线，请重试",
		});
		expect(gallery().items?.[0]?.cached).toBe(true);

		await gallery().addSticker({ itemId: "101", onImport });
		expect(gallery().jobs).toEqual({});
	});

	it.each(LOST_ACCESS)("locks when a download answers %s", async (code) => {
		bridge.release.download
			.mockResolvedValueOnce({ ok: false, code: "offline" })
			.mockResolvedValueOnce({ ok: false, code });
		await gallery().addSticker({ itemId: "102", onImport });

		await gallery().addSticker({ itemId: "101", onImport });

		expect(gallery()).toMatchObject({ status: "locked", failure: { code } });
		expect(gallery().jobs).toEqual({});
		expectNothingListed();

		await gallery().open();
		expect(gallery().status).toBe("open");
	});

	it.each(
		LOST_ACCESS
	)("discards late progress and imports after %s", async (code) => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download
			.mockReturnValueOnce(answer.promise)
			.mockResolvedValueOnce({ ok: false, code });
		const first = gallery().addSticker({ itemId: "101", onImport });
		await gallery().addSticker({ itemId: "102", onImport });
		bridge.reportProgress({ itemId: "101", percent: 90 });
		expect(gallery().jobs).toEqual({});
		answer.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await first;
		expect(onImport).not.toHaveBeenCalled();
		expect(gallery()).toMatchObject({ status: "locked", failure: { code } });
		expect(bridge.countListeners()).toBe(0);
	});

	it("keeps a new click independent of a late success from before a lock", async () => {
		const old = createPendingAnswer<DownloadAnswer>();
		const fresh = createPendingAnswer<DownloadAnswer>();
		bridge.release.download
			.mockReturnValueOnce(old.promise)
			.mockResolvedValueOnce({ ok: false, code: "denied" })
			.mockReturnValueOnce(fresh.promise);
		const first = gallery().addSticker({ itemId: "101", onImport });
		await gallery().addSticker({ itemId: "102", onImport });
		await gallery().open();
		const second = gallery().addSticker({ itemId: "101", onImport });
		old.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await first;
		expect(onImport).not.toHaveBeenCalled();
		expect(gallery().items?.[0]?.cached).toBe(false);
		expect(gallery().jobs["101"]?.status).toBe("downloading");
		fresh.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await second;
		expect(onImport).toHaveBeenCalledTimes(1);
		expect(gallery().jobs).toEqual({});
	});

	it("does not lock a newer visit with a late answer", async () => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download.mockReturnValueOnce(answer.promise);
		const click = gallery().addSticker({ itemId: "101", onImport });
		await gallery().open();

		answer.resolve({ ok: false, code: "signed-out" });
		await click;

		expect(gallery()).toMatchObject({ status: "open", failure: null });
		expect(gallery().jobs).toEqual({});
		expect(itemIds()).toEqual(["101", "102"]);
	});

	it("finishes an import after the member leaves and returns", async () => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download.mockReturnValueOnce(answer.promise);
		const click = gallery().addSticker({ itemId: "101", onImport });

		gallery().close();
		await gallery().open();
		await gallery().addSticker({ itemId: "101", onImport });
		answer.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await click;

		expect(bridge.release.download).toHaveBeenCalledTimes(1);
		expect(onImport).toHaveBeenCalledTimes(1);
	});

	it("does not import into a project opened after the click", async () => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download.mockReturnValueOnce(answer.promise);
		const click = gallery().addSticker({ itemId: "101", onImport });

		mocks.projectId = "project-b";
		answer.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		await click;

		expect(onImport).not.toHaveBeenCalled();
		expect(gallery().jobs).toEqual({});
		expect(gallery().items?.[0]?.cached).toBe(true);
	});
});
