import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createReleaseItem,
	RELEASE_CATEGORIES,
} from "@/lib/stickers/__tests__/fixtures/sticker-lab-release";
import {
	type StickerLabReleaseJob,
	useStickerLabReleaseStore,
} from "@/stores/sticker-lab-release-store";
import { StickerReleaseCard } from "../components/sticker-release-card";
import { StickerReleaseSidebar } from "../components/sticker-release-sidebar";

vi.mock("@/stores/project-store", () => ({ useProjectStore: {} }));

const item = createReleaseItem({ id: "101" });

function updateJob({ job }: { job?: StickerLabReleaseJob }) {
	act(() => {
		useStickerLabReleaseStore.setState({ jobs: job ? { [item.id]: job } : {} });
	});
}

afterEach(() => {
	useStickerLabReleaseStore.setState(
		useStickerLabReleaseStore.getInitialState()
	);
});

describe("sticker release accessibility", () => {
	it("clicks the gallery entry only once when Space is held", () => {
		useStickerLabReleaseStore.setState({
			isConfigured: true,
			categories: RELEASE_CATEGORIES,
			checkConfigured: vi.fn(),
		});
		render(<StickerReleaseSidebar isActive onOpen={vi.fn()} />);
		const entry = screen.getByRole("button", { name: "内部贴纸库" });
		const clicks = vi.fn();
		entry.addEventListener("click", clicks);
		expect(fireEvent.keyDown(entry, { key: "Enter" })).toBe(true);
		for (const repeat of [false, true, true]) {
			expect(fireEvent.keyDown(entry, { key: " ", repeat })).toBe(false);
		}
		expect(clicks).toHaveBeenCalledTimes(1);
		expect(entry).toHaveAttribute("aria-expanded", "false");
		fireEvent.keyUp(entry, { key: " " });
		fireEvent.keyDown(entry, { key: " " });
		expect(entry).toHaveAttribute("aria-expanded", "true");
	});

	it("announces the sticker and progress outside the busy button until completion", () => {
		render(<StickerReleaseCard item={item} onSelect={vi.fn()} />);
		const card = screen.getByRole("button");
		const status = screen.getByRole("status");
		expect(status).toBeEmptyDOMElement();
		expect(card).not.toContainElement(status);

		updateJob({ job: { status: "downloading", percent: null } });
		expect(card).toHaveAttribute("aria-busy", "true");
		expect(status).toHaveTextContent("测试贴纸 101 下载中");
		updateJob({ job: { status: "downloading", percent: 0 } });
		expect(status).toHaveTextContent("测试贴纸 101 下载中 0%");
		updateJob({ job: { status: "downloading", percent: 40 } });
		expect(status).toHaveTextContent("测试贴纸 101 下载中 40%");
		updateJob({ job: { status: "adding" } });
		expect(status).toHaveTextContent("测试贴纸 101 添加中");
		updateJob({});
		expect(status).toBeEmptyDOMElement();
		expect(screen.getByRole("status")).toBe(status);
	});

	it("announces cached stickers as adding and leaves failures to the alert", () => {
		render(
			<StickerReleaseCard item={{ ...item, cached: true }} onSelect={vi.fn()} />
		);
		const status = screen.getByRole("status");
		updateJob({ job: { status: "downloading", percent: null } });
		expect(status).toHaveTextContent("测试贴纸 101 添加中");
		updateJob({ job: { status: "failed", message: "添加失败" } });
		expect(status).toBeEmptyDOMElement();
		expect(screen.getByRole("alert")).toHaveTextContent("添加失败");
	});
});
