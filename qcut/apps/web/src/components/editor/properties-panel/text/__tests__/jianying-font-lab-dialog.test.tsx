import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
	JianyingFontLabAPI,
	JianyingFontLabFontSummary,
	JianyingFontLabListResult,
} from "@/types/electron";

const runtimeMocks = vi.hoisted(() => ({
	ensureLocalFontLoaded: vi.fn(async () => ({})),
	loadTransientLocalFontFace: vi.fn(async () => ({
		face: {},
		release: vi.fn(() => true),
	})),
}));

vi.mock("@/lib/fonts/local-font-runtime", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@/lib/fonts/local-font-runtime")>();
	return { ...actual, ...runtimeMocks };
});

import { JianyingFontLabDialog } from "../jianying-font-lab-dialog";
import { PrivateFontPackControl } from "../private-font-pack-control";

function createFont({ index }: { index: number }): JianyingFontLabFontSummary {
	const hash = index.toString(16).padStart(64, "0");
	return {
		fontId: `sha256:${hash}`,
		cssFamily: `QCutLocal_${hash.slice(0, 20)}`,
		familyName: `测试字体 ${index}`,
		fullName: `测试字体 ${index} Regular`,
		postscriptName: `Test-Font-${index}`,
		subfamilyName: "Regular",
		format: index % 2 === 0 ? "otf" : "ttf",
		size: 1024 * index,
		sourceKinds: index % 2 === 0 ? ["ai-text-template"] : ["effect"],
	};
}

function createListResult(): JianyingFontLabListResult {
	return {
		count: 13,
		fonts: Array.from({ length: 13 }, (_, index) =>
			createFont({ index: index + 1 })
		),
		rootCount: 4,
		fileCount: 15,
		duplicateFileCount: 2,
		invalidFileCount: 0,
		oversizedFileCount: 0,
	};
}

function installFontLabAPI({ covered }: { covered: boolean }) {
	const result = createListResult();
	const list = vi.fn(async () => result);
	const install =
		vi.fn<NonNullable<JianyingFontLabAPI["installPrivatePack"]>>();
	const inspect = vi.fn(async ({ fontId }: { fontId: string }) => ({
		fontId,
		covered,
		checkedCodePointCount: 4,
		missing: covered
			? []
			: [{ character: "字", codePoint: 0x5b57, unicode: "U+5B57" }],
	}));
	window.electronAPI = {
		jianyingFontLab: {
			list,
			inspect,
			load: vi.fn(),
			installPrivatePack: install,
		},
	} as never;
	return { inspect, list, result, install };
}

describe("PrivateFontPackControl", () => {
	it("releases focus on Escape without starting a download", () => {
		const install = vi.fn();
		render(
			<PrivateFontPackControl
				pack={{ count: 2, bytes: 2_300_000, cached: false }}
				disabled={false}
				install={install}
				onInstalled={vi.fn()}
			/>
		);
		const button = screen.getByRole("button", { name: "安装私有字体" });
		button.focus();
		fireEvent.keyDown(button, { key: "ArrowRight" });
		expect(button).toHaveFocus();
		fireEvent.keyDown(button, { key: "Escape" });
		expect(button).not.toHaveFocus();
		expect(install).not.toHaveBeenCalled();
	});
});

describe("JianyingFontLabDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubGlobal("IntersectionObserver", undefined);
		window.electronAPI = undefined;
	});

	it("installs on demand from an empty cache, rescans and selects the private source", async () => {
		const api = installFontLabAPI({ covered: true });
		const pack = { count: 1, bytes: 2_300_000, cached: false };
		api.list.mockResolvedValueOnce({
			...api.result,
			fonts: [],
			count: 0,
			fileCount: 0,
			privatePack: pack,
		});
		const install = api.install.mockResolvedValue({
			ok: true,
			count: 1,
			downloaded: true,
			tag: "test",
		});
		api.list.mockResolvedValueOnce({
			...api.result,
			privatePack: { ...pack, cached: true },
			fonts: [
				{ ...createFont({ index: 1 }), sourceKinds: ["qcut-cache"] },
				createFont({ index: 2 }),
			],
			count: 2,
		});
		render(
			<JianyingFontLabDialog initialSample="字体实验室" onApply={vi.fn()} />
		);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		const button = await screen.findByRole("button", { name: "安装私有字体" });
		expect(install).not.toHaveBeenCalled();
		fireEvent.click(button);
		expect(
			await screen.findByRole("button", { name: "校验私有字体" })
		).toBeTruthy();
		expect(install.mock.calls).toEqual([[]]);
		expect(api.list).toHaveBeenLastCalledWith({ refresh: true });
		expect(screen.getByLabelText("应用字体 测试字体 1")).toBeTruthy();
		expect(screen.queryByLabelText("应用字体 测试字体 2")).toBeNull();
	});

	it.each([
		{ reason: "access", hint: "gh auth login" },
		{ reason: "verification", hint: "字体包未通过校验" },
		{ reason: "storage", hint: "目录权限" },
		{ reason: "offline", hint: "QCUT_FONT_OFFLINE" },
	] as const)("keeps fonts usable and offers a retry for $reason failures", async ({
		reason,
		hint,
	}) => {
		const api = installFontLabAPI({ covered: true });
		api.result.privatePack = { count: 2, bytes: 2_300_000, cached: false };
		const install = api.install.mockResolvedValue({ ok: false, reason });
		render(<JianyingFontLabDialog initialSample="文字" onApply={vi.fn()} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		const button = await screen.findByRole("button", { name: "安装私有字体" });
		fireEvent.click(button);
		expect((await screen.findByRole("alert")).textContent).toContain(hint);
		expect(screen.getAllByTestId("jianying-font-card")).toHaveLength(5);
		fireEvent.click(button);
		await waitFor(() => expect(install).toHaveBeenCalledTimes(2));
		expect(api.list).toHaveBeenCalledTimes(1);
	});

	it("keeps IPC errors private and asks for a rescan when a retry leaves the catalog incomplete", async () => {
		const api = installFontLabAPI({ covered: true });
		api.result.privatePack = { count: 2, bytes: 2_300_000, cached: false };
		const install = api.install
			.mockRejectedValueOnce(new Error("private cache path"))
			.mockResolvedValueOnce({
				ok: true,
				count: 2,
				downloaded: true,
				tag: "test",
			});
		render(<JianyingFontLabDialog initialSample="文字" onApply={vi.fn()} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		const button = await screen.findByRole("button", { name: "安装私有字体" });
		fireEvent.click(button);
		expect((await screen.findByRole("alert")).textContent).toBe(
			"安装未完成，请稍后重试。"
		);
		expect(api.list).toHaveBeenCalledTimes(1);
		fireEvent.click(button);
		expect(await screen.findByText(/请重新扫描/)).toBeVisible();
		expect(api.list).toHaveBeenLastCalledWith({ refresh: true });
		expect(screen.queryByText(/可离线使用/)).toBeNull();
		expect(install).toHaveBeenCalledTimes(2);
	});

	it.each([
		{ failure: new Error("字体读取失败"), hint: "字体读取失败" },
		{ failure: "unexpected rejection", hint: "无法加载本机字体" },
	])("leaves the title unchanged and displays $hint on font load failure", async ({
		failure,
		hint,
	}) => {
		installFontLabAPI({ covered: true });
		runtimeMocks.ensureLocalFontLoaded.mockRejectedValueOnce(failure);
		const onApply = vi.fn();
		render(<JianyingFontLabDialog initialSample="文字" onApply={onApply} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		fireEvent.click((await screen.findAllByTestId("jianying-font-card"))[0]);
		expect(await screen.findByText(hint)).toBeVisible();
		expect(onApply).not.toHaveBeenCalled();
	});

	it("withdraws the offline-ready status on failed verification until a successful retry", async () => {
		const api = installFontLabAPI({ covered: true });
		api.result.privatePack = { count: 2, bytes: 2_300_000, cached: true };
		const install = api.install.mockResolvedValue({
			ok: true,
			count: 2,
			downloaded: false,
			tag: "test",
		});
		render(<JianyingFontLabDialog initialSample="文字" onApply={vi.fn()} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		const button = await screen.findByRole("button", { name: "校验私有字体" });
		fireEvent.click(button);
		expect(await screen.findByText(/校验通过.*可离线使用/)).toBeTruthy();
		install.mockResolvedValueOnce({ ok: false, reason: "storage" });
		fireEvent.click(button);
		expect((await screen.findByRole("alert")).textContent).toContain(
			"目录权限"
		);
		expect(screen.queryByText(/可离线使用/)).toBeNull();
		fireEvent.click(button);
		expect(await screen.findByText(/校验通过.*可离线使用/)).toBeTruthy();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("opens as a five-font picker and applies a covered font immediately", async () => {
		const api = installFontLabAPI({ covered: true });
		const onApply = vi.fn();
		render(
			<JianyingFontLabDialog initialSample="字体实验室" onApply={onApply} />
		);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));

		await waitFor(() =>
			expect(api.list).toHaveBeenCalledWith({ refresh: false })
		);
		const rows = await screen.findAllByTestId("jianying-font-card");
		expect(rows).toHaveLength(5);
		expect(screen.queryByRole("button", { name: "应用到文字" })).toBeNull();
		expect(runtimeMocks.loadTransientLocalFontFace).toHaveBeenCalledTimes(5);

		fireEvent.click(rows[0]);

		await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
		expect(api.inspect).toHaveBeenCalledWith({
			fontId: api.result.fonts[0].fontId,
			text: "字体实验室",
		});
		expect(onApply).toHaveBeenCalledWith({
			asset: expect.objectContaining({
				kind: "local-font",
				source: "jianying-cache",
				assetId: api.result.fonts[0].fontId,
				cssFamily: api.result.fonts[0].cssFamily,
			}),
		});
		expect(screen.getByTestId("jianying-font-picker-popover")).toBeVisible();
		expect(rows[0]).toHaveAttribute("aria-pressed", "true");
	});

	it("keeps the complete cache inventory available from the all-fonts view", async () => {
		installFontLabAPI({ covered: true });
		render(<JianyingFontLabDialog initialSample="字体" onApply={vi.fn()} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));

		expect(await screen.findAllByTestId("jianying-font-card")).toHaveLength(5);
		fireEvent.click(screen.getByRole("button", { name: "全部" }));

		await waitFor(() =>
			expect(screen.getAllByTestId("jianying-font-card")).toHaveLength(13)
		);
	});

	it("blocks immediate application when the font is missing a required glyph", async () => {
		installFontLabAPI({ covered: false });
		const onApply = vi.fn();
		render(<JianyingFontLabDialog initialSample="缺字" onApply={onApply} />);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		const rows = await screen.findAllByTestId("jianying-font-card");

		fireEvent.click(rows[0]);

		expect(await screen.findByText(/U\+5B57/)).toBeInTheDocument();
		expect(onApply).not.toHaveBeenCalled();
		expect(runtimeMocks.ensureLocalFontLoaded).not.toHaveBeenCalled();
	});
	it("discards a pending glyph check after the selected text changes", async () => {
		const api = installFontLabAPI({ covered: true });
		let complete:
			| ((value: Awaited<ReturnType<typeof api.inspect>>) => void)
			| undefined;
		api.inspect.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					complete = resolve;
				})
		);
		const onApply = vi.fn();
		const view = render(
			<JianyingFontLabDialog initialSample="原文" onApply={onApply} />
		);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		fireEvent.click((await screen.findAllByTestId("jianying-font-card"))[0]);
		view.rerender(
			<JianyingFontLabDialog initialSample="新文字" onApply={onApply} />
		);
		await act(async () => {
			complete?.({
				fontId: api.result.fonts[0].fontId,
				covered: true,
				checkedCodePointCount: 2,
				missing: [],
			});
		});
		expect(onApply).not.toHaveBeenCalled();
		expect(runtimeMocks.ensureLocalFontLoaded).not.toHaveBeenCalled();
	});
	it("keeps a disabled cover font trigger closed", () => {
		const api = installFontLabAPI({ covered: true });
		render(
			<JianyingFontLabDialog initialSample="" disabled onApply={vi.fn()} />
		);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		expect(api.list).not.toHaveBeenCalled();
	});
	it("stays closed after being disabled while open and then re-enabled", async () => {
		const api = installFontLabAPI({ covered: true });
		const onApply = vi.fn();
		const view = render(
			<JianyingFontLabDialog initialSample="字体" onApply={onApply} />
		);
		fireEvent.click(screen.getByLabelText("打开本机字体实验室"));
		expect(await screen.findAllByTestId("jianying-font-card")).toHaveLength(5);

		view.rerender(
			<JianyingFontLabDialog initialSample="字体" disabled onApply={onApply} />
		);
		expect(screen.queryByTestId("jianying-font-picker-popover")).toBeNull();

		view.rerender(
			<JianyingFontLabDialog initialSample="字体" onApply={onApply} />
		);
		expect(screen.queryByTestId("jianying-font-picker-popover")).toBeNull();
		expect(screen.getByLabelText("打开本机字体实验室")).toHaveAttribute(
			"aria-expanded",
			"false"
		);
		expect(api.list).toHaveBeenCalledTimes(1);
	});
});
