import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import type { StickerLabReleaseAPI } from "@qcut/platform-core";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createPendingAnswer,
	createReleaseBridge,
	createReleaseItem,
	createReleaseSelection,
	RELEASE_CATEGORIES,
} from "@/lib/stickers/__tests__/fixtures/sticker-lab-release";
import { stickerLabReleaseMessage } from "@/lib/stickers/sticker-lab-release";
import { useStickerLabReleaseStore } from "@/stores/sticker-lab-release-store";
import { StickerReleaseGallery } from "../components/sticker-release-gallery";
import { StickerReleaseSidebar } from "../components/sticker-release-sidebar";

const releaseMock = vi.hoisted(() => ({
	current: null as StickerLabReleaseAPI | null,
}));

vi.mock("@/lib/stickers/sticker-lab-release", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@/lib/stickers/sticker-lab-release")>();
	return { ...actual, getStickerLabRelease: () => releaseMock.current };
});

vi.mock("@/stores/project-store", () => ({
	useProjectStore: {
		getState: () => ({ activeProject: { id: "project-stickers" } }),
	},
}));

type OpenAnswer = Awaited<ReturnType<StickerLabReleaseAPI["open"]>>;
type DownloadAnswer = Awaited<ReturnType<StickerLabReleaseAPI["download"]>>;

const cardName = (id: string) => ({ name: `添加测试贴纸 ${id}到时间线` });
const card = (id: string) => screen.getByRole("button", cardName(id));
const findCard = (id: string) => screen.findByRole("button", cardName(id));

const onSelect = vi.fn();
let bridge: ReturnType<typeof createReleaseBridge>;

beforeEach(() => {
	bridge = createReleaseBridge();
	releaseMock.current = bridge.release;
	onSelect.mockReset().mockResolvedValue(undefined);
	useStickerLabReleaseStore.setState({ isConfigured: false, jobs: {} });
});

describe("StickerReleaseGallery", () => {
	it("confirms access before it shows a thumbnail", async () => {
		const answer = createPendingAnswer<OpenAnswer>();
		bridge.release.open.mockReturnValueOnce(answer.promise);
		render(<StickerReleaseGallery onSelect={onSelect} />);

		expect(screen.getByRole("status")).toHaveTextContent("正在确认访问权限");
		act(() => bridge.reportProgress({ percent: 40 }));
		expect(screen.getByRole("status")).toHaveTextContent("正在载入贴纸目录");
		expect(screen.getByText("40%")).toBeInTheDocument();
		expect(screen.queryByRole("img")).toBeNull();

		answer.resolve({
			ok: true,
			value: { categories: RELEASE_CATEGORIES, itemCount: 4 },
		});
		expect(await findCard("101")).toHaveAttribute("aria-busy", "false");
		expect(screen.getAllByRole("img")).toHaveLength(2);
		expect(bridge.release.download).not.toHaveBeenCalled();
	});

	it("shows what each card holds", async () => {
		bridge.release.listItems.mockResolvedValueOnce({
			ok: true,
			value: [
				createReleaseItem({
					id: "101",
					cached: true,
					playback: {
						kind: "animated",
						frameCount: 4,
						frameRate: 5,
						cycleDuration: 0.8,
						loop: true,
					},
				}),
				createReleaseItem({ id: "102" }),
			],
		});
		render(<StickerReleaseGallery onSelect={onSelect} />);

		const animated = within(await findCard("101"));
		expect(animated.getByTitle("动画贴纸")).toBeInTheDocument();
		expect(animated.getByTitle("已下载")).toBeInTheDocument();
		const still = within(card("102"));
		expect(still.getByTitle("静态贴纸")).toBeInTheDocument();
		expect(still.getByTitle("未下载")).toBeInTheDocument();
		expect(screen.getByText("测试贴纸 102")).toBeInTheDocument();
	});

	it("adds a sticker once and shows progress on its card only", async () => {
		const answer = createPendingAnswer<DownloadAnswer>();
		bridge.release.download.mockReturnValueOnce(answer.promise);
		render(<StickerReleaseGallery onSelect={onSelect} />);

		fireEvent.click(await findCard("101"));
		fireEvent.click(card("101"));
		expect(card("101")).toHaveAttribute("aria-busy", "true");
		act(() => bridge.reportProgress({ itemId: "101", percent: 40 }));
		expect(card("101")).toHaveTextContent("40%");
		expect(card("102")).toHaveAttribute("aria-busy", "false");
		expect(card("102")).not.toHaveTextContent("40%");

		// The other card works while the first one is still downloading.
		fireEvent.click(card("102"));
		await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
		expect(card("101")).toHaveAttribute("aria-busy", "true");

		answer.resolve({ ok: true, value: createReleaseSelection({ id: "101" }) });
		expect(await within(card("101")).findByTitle("已下载")).toBeInTheDocument();
		expect(card("101")).toHaveAttribute("aria-busy", "false");
		expect(onSelect).toHaveBeenCalledTimes(2);
		expect(bridge.release.download).toHaveBeenCalledTimes(2);
	});

	it("explains a failed download on its card and retries on click", async () => {
		bridge.release.download.mockResolvedValueOnce({
			ok: false,
			code: "offline",
		});
		render(<StickerReleaseGallery onSelect={onSelect} />);

		fireEvent.click(await findCard("101"));
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent(
			stickerLabReleaseMessage({ code: "offline" })
		);
		expect(card("101")).toHaveAttribute("aria-describedby", alert.id);
		expect(card("102")).not.toHaveAttribute("aria-describedby");

		fireEvent.click(card("101"));
		await waitFor(() => expect(onSelect).toHaveBeenCalledTimes(1));
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("shows no earlier thumbnails to a member who signed out", async () => {
		const { unmount } = render(<StickerReleaseGallery onSelect={onSelect} />);
		await findCard("101");
		unmount();
		bridge.release.open.mockResolvedValueOnce({
			ok: false,
			code: "signed-out",
		});

		render(<StickerReleaseGallery onSelect={onSelect} />);
		expect(screen.queryByRole("img")).toBeNull();
		expect(await screen.findByRole("alert")).toHaveTextContent(
			stickerLabReleaseMessage({ code: "signed-out" })
		);
		expect(screen.queryByRole("img")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "重试" }));
		expect(await findCard("101")).toBeInTheDocument();
		expect(bridge.release.open).toHaveBeenCalledTimes(3);
	});

	it("locks the gallery when a download finds access gone", async () => {
		bridge.release.download.mockResolvedValueOnce({
			ok: false,
			code: "denied",
		});
		render(<StickerReleaseGallery onSelect={onSelect} />);

		fireEvent.click(await findCard("101"));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			stickerLabReleaseMessage({ code: "denied" })
		);
		expect(screen.queryByRole("img")).toBeNull();
		expect(screen.getByRole("button", { name: "重试" })).toBeEnabled();
	});

	it("shows details only for an invalid catalog", async () => {
		bridge.release.open
			.mockResolvedValueOnce({
				ok: false,
				code: "invalid-index",
				detail: "items[3].asset",
			})
			.mockResolvedValueOnce({
				ok: false,
				code: "unavailable",
				detail: "items[4].asset",
			});
		render(<StickerReleaseGallery onSelect={onSelect} />);
		expect(await screen.findByText("items[3].asset")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: "重试" }));
		expect(
			await screen.findByText(stickerLabReleaseMessage({ code: "unavailable" }))
		).toBeInTheDocument();
		expect(screen.queryByText("items[4].asset")).toBeNull();
	});

	it("retries one category without opening the gallery again", async () => {
		bridge.release.listItems.mockResolvedValueOnce({
			ok: false,
			code: "storage",
		});
		render(<StickerReleaseGallery onSelect={onSelect} />);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"无法载入这个分类"
		);

		fireEvent.click(screen.getByRole("button", { name: "重试" }));
		expect(await findCard("101")).toBeInTheDocument();
		expect(bridge.release.open).toHaveBeenCalledTimes(1);
	});

	it("stays open when StrictMode mounts it twice", async () => {
		const { unmount } = render(
			<StrictMode>
				<StickerReleaseGallery onSelect={onSelect} />
			</StrictMode>
		);

		expect(await findCard("101")).toBeInTheDocument();
		expect(bridge.release.open).toHaveBeenCalledTimes(2);

		unmount();
		expect(useStickerLabReleaseStore.getState()).toMatchObject({
			status: "closed",
			categories: [],
			items: null,
		});
	});
});

describe("internal gallery categories", () => {
	const renderWithSidebar = () =>
		render(
			<>
				<StickerReleaseSidebar isActive onOpen={vi.fn()} />
				<StickerReleaseGallery onSelect={onSelect} />
			</>
		);
	const categoryNames = (group: HTMLElement) =>
		within(group)
			.getAllByRole("button")
			.map((button) => button.getAttribute("aria-label"));

	it("groups by restriction, not by position, with references first", async () => {
		bridge.release.open.mockResolvedValueOnce({
			ok: true,
			value: { categories: [...RELEASE_CATEGORIES].reverse(), itemCount: 4 },
		});
		renderWithSidebar();

		const references = await screen.findByRole("region", { name: "内部参考" });
		const originals = screen.getByRole("region", { name: "QCut 原创" });
		expect(
			references.compareDocumentPosition(originals) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(categoryNames(references)).toEqual([
			"测试情绪，1 个贴纸",
			"测试箭头，2 个贴纸",
		]);
		expect(categoryNames(originals)).toEqual(["测试图形，1 个贴纸"]);
		// The lab section already has a button with this name.
		expect(screen.queryByRole("button", { name: "QCut 原创" })).toBeNull();
	});

	it("leaves out a group without categories", async () => {
		bridge.release.open.mockResolvedValueOnce({
			ok: true,
			value: { categories: RELEASE_CATEGORIES.slice(0, 1), itemCount: 2 },
		});
		renderWithSidebar();

		expect(
			await screen.findByRole("region", { name: "内部参考" })
		).toBeInTheDocument();
		expect(screen.queryByRole("region", { name: "QCut 原创" })).toBeNull();
	});

	it("names the group and the limits of the open category", async () => {
		renderWithSidebar();
		await findCard("101");
		const header = () => screen.getByTestId("sticker-release-header");
		expect(header()).toHaveTextContent("内部参考");
		expect(header()).toHaveTextContent("测试箭头");
		expect(screen.getByTestId("sticker-release-policy")).toHaveTextContent(
			"可导出本地成片 · 原素材及工程包禁止导出、禁止二次分发"
		);

		fireEvent.click(screen.getByRole("button", { name: "测试图形，1 个贴纸" }));
		expect(await findCard("shape-one")).toBeInTheDocument();
		expect(header()).toHaveTextContent("QCut 原创");
		expect(screen.queryByTestId("sticker-release-policy")).toBeNull();
	});
});
