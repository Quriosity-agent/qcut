import type {
	StickerLabReleaseAPI,
	StickerLabReleaseCategory,
	StickerLabReleaseErrorCode,
	StickerLabReleaseItem,
	StickerLabReleaseResult,
} from "@qcut/platform-core";
import { create } from "zustand";
import {
	buildStickerLabReleaseImport,
	getStickerLabRelease,
	stickerLabReleaseMessage,
	type StickerLabReleaseImport,
} from "@/lib/stickers/sticker-lab-release";
import { useProjectStore } from "@/stores/project-store";

export interface StickerLabReleaseFailure {
	code: StickerLabReleaseErrorCode;
	detail?: string;
}

/** A sticker on its way to the timeline, or the reason it did not arrive. */
export type StickerLabReleaseJob =
	/** The percentage is null until the first progress update. */
	| { status: "downloading"; percent: number | null }
	| { status: "adding" }
	| { status: "failed"; message: string };

interface GalleryContents {
	/** Known only while the catalog itself is downloading. */
	percent: number | null;
	/** Why the gallery is locked. */
	failure: StickerLabReleaseFailure | null;
	categories: StickerLabReleaseCategory[];
	selectedCategoryId: string | null;
	/** Null while the selected category is loading. */
	items: StickerLabReleaseItem[] | null;
	itemsFailure: StickerLabReleaseFailure | null;
}

interface StickerLabReleaseState extends GalleryContents {
	/** False on the web and until the desktop app has answered. */
	isConfigured: boolean;
	status: "closed" | "checking" | "locked" | "open";
	/** Kept by sticker, so work continues when the member looks elsewhere. */
	jobs: Record<string, StickerLabReleaseJob>;
	checkConfigured: () => Promise<void>;
	/** Confirms access again every time, and shows nothing until it has. */
	open: () => Promise<void>;
	close: () => void;
	selectCategory: ({ categoryId }: { categoryId: string }) => Promise<void>;
	/** Downloads one sticker if needed, then hands it to `onImport` once. */
	addSticker: ({
		itemId,
		onImport,
	}: {
		itemId: string;
		onImport: (options: StickerLabReleaseImport) => Promise<void>;
	}) => Promise<void>;
}

const EMPTY_GALLERY: GalleryContents = {
	percent: null,
	failure: null,
	categories: [],
	selectedCategoryId: null,
	items: null,
	itemsFailure: null,
};

/** These answers end the visit. All others concern one sticker or category. */
const ACCESS_LOST_CODES: ReadonlySet<StickerLabReleaseErrorCode> = new Set([
	"denied",
	"locked",
	"signed-out",
]);

function isRunning({ job }: { job?: StickerLabReleaseJob }): boolean {
	return job !== undefined && job.status !== "failed";
}

function activeProjectId(): string | undefined {
	return useProjectStore.getState().activeProject?.id;
}

/** Makes one request and follows only its own progress. */
async function request<TValue>({
	itemId,
	onPercent,
	run,
}: {
	itemId?: string;
	onPercent?: (percent: number) => void;
	run: (
		release: StickerLabReleaseAPI
	) => Promise<StickerLabReleaseResult<TValue>>;
}): Promise<StickerLabReleaseResult<TValue>> {
	let stop: (() => void) | undefined;
	try {
		const release = getStickerLabRelease();
		if (!release) return { ok: false, code: "unavailable" };
		if (onPercent) {
			stop = release.onProgress((progress) => {
				if (progress.itemId === itemId) onPercent(progress.percent);
			});
		}
		return await run(release);
	} catch {
		return { ok: false, code: "unavailable" };
	} finally {
		stop?.();
	}
}

export const useStickerLabReleaseStore = create<StickerLabReleaseState>()(
	(set, get) => {
		// An answer belongs to the visit and the category that asked for it.
		let visit = 0;
		let listing = 0;
		let accessGeneration = 0;

		/** Ends the visit. Only stickers still on their way are remembered. */
		const leave = ({
			failure,
			status,
		}: Pick<StickerLabReleaseState, "failure" | "status">) => {
			visit += 1;
			if (status === "locked") accessGeneration += 1;
			const running = Object.entries(get().jobs).filter(
				([, job]) => status === "closed" && isRunning({ job })
			);
			set({
				...EMPTY_GALLERY,
				failure,
				status,
				jobs: Object.fromEntries(running),
			});
		};
		const lock = ({ code, detail }: StickerLabReleaseFailure) =>
			leave({ status: "locked", failure: { code, detail } });
		const setJob = ({
			itemId,
			job,
		}: {
			itemId: string;
			job?: StickerLabReleaseJob;
		}) => {
			const { [itemId]: _previous, ...others } = get().jobs;
			set({ jobs: job ? { ...others, [itemId]: job } : others });
		};
		const markCached = ({ itemId }: { itemId: string }) => {
			const items = get().items;
			if (!items) return;
			set({
				items: items.map((item) =>
					item.id === itemId ? { ...item, cached: true } : item
				),
			});
		};

		return {
			...EMPTY_GALLERY,
			isConfigured: false,
			status: "closed",
			jobs: {},

			checkConfigured: async () => {
				let isConfigured = false;
				try {
					isConfigured =
						(await getStickerLabRelease()?.isConfigured()) ?? false;
				} catch {
					// A desktop version without the gallery has nothing to answer with.
				}
				set({ isConfigured });
			},

			open: async () => {
				visit += 1;
				const current = visit;
				set({ ...EMPTY_GALLERY, status: "checking" });
				const result = await request({
					onPercent: (percent) => {
						if (current === visit) set({ percent });
					},
					run: (release) => release.open(),
				});
				if (current !== visit) return;
				if (!result.ok) {
					lock(result);
					return;
				}
				const { categories } = result.value;
				set({ status: "open", percent: null, categories });
				const first = categories[0];
				if (first) await get().selectCategory({ categoryId: first.id });
			},

			close: () => leave({ status: "closed", failure: null }),

			selectCategory: async ({ categoryId }) => {
				if (get().status !== "open") return;
				listing += 1;
				const current = { listing, visit };
				set({
					selectedCategoryId: categoryId,
					items: null,
					itemsFailure: null,
				});
				const result = await request({
					run: (release) => release.listItems({ categoryId }),
				});
				if (current.visit !== visit || current.listing !== listing) return;
				if (result.ok) set({ items: result.value });
				else if (ACCESS_LOST_CODES.has(result.code)) lock(result);
				else set({ itemsFailure: { code: result.code } });
			},

			addSticker: async ({ itemId, onImport }) => {
				const { jobs, status } = get();
				if (status !== "open" || isRunning({ job: jobs[itemId] })) return;
				const clickedIn = {
					projectId: activeProjectId(),
					visit,
					accessGeneration,
				};
				const lostAccess = () =>
					clickedIn.accessGeneration !== accessGeneration;
				setJob({ itemId, job: { status: "downloading", percent: null } });
				const result = await request({
					itemId,
					onPercent: (percent) => {
						if (lostAccess()) return;
						setJob({ itemId, job: { status: "downloading", percent } });
					},
					run: (release) => release.download({ itemId }),
				});
				if (lostAccess()) return;
				if (!result.ok) {
					if (ACCESS_LOST_CODES.has(result.code)) {
						// The card has nothing to explain. A newer visit made its own check.
						setJob({ itemId });
						if (clickedIn.visit === visit) lock(result);
						return;
					}
					setJob({
						itemId,
						job: {
							status: "failed",
							message: stickerLabReleaseMessage(result),
						},
					});
					return;
				}
				markCached({ itemId });
				if (activeProjectId() !== clickedIn.projectId) {
					// The member opened another project. This sticker was not meant for it.
					setJob({ itemId });
					return;
				}
				setJob({ itemId, job: { status: "adding" } });
				try {
					await onImport(
						buildStickerLabReleaseImport({ selection: result.value })
					);
					if (!lostAccess()) setJob({ itemId });
				} catch {
					if (lostAccess()) return;
					setJob({
						itemId,
						job: { status: "failed", message: "无法添加到时间线，请重试" },
					});
				}
			},
		};
	}
);
