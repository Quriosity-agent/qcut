// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModelAccessError } from "../model-manager/release.js";
import { setupApplicationMenu } from "../app-menu.js";

const mock = vi.hoisted(() => ({
	ensure: vi.fn(),
	runtime: vi.fn(),
	notify: vi.fn(),
	locale: vi.fn(),
	install: vi.fn(),
	show: vi.fn(),
	error: vi.fn(),
	window: vi.fn(),
	progress: vi.fn(),
}));

vi.mock("electron", () => ({
	app: { name: "QCut", getLocale: mock.locale },
	BrowserWindow: {
		getFocusedWindow: mock.window,
		getAllWindows: () => [mock.window(), { isDestroyed: () => true }],
	},
	Menu: {
		buildFromTemplate: (items: Electron.MenuItemConstructorOptions[]) => items,
		setApplicationMenu: mock.install,
	},
	dialog: { showMessageBox: mock.show, showErrorBox: mock.error },
}));
vi.mock("../model-manager/manager.js", () => ({ ensureFeature: mock.ensure }));

vi.mock("../model-manager/beauty-runtime.js", () => ({
	ensureBeautyRuntime: mock.runtime,
}));
const mac = process.platform === "darwin";

function menu({ locale = "en-US" } = {}) {
	mock.locale.mockReturnValue(locale);
	setupApplicationMenu();
	const template: Electron.MenuItemConstructorOptions[] =
		mock.install.mock.calls[0][0];
	const section = template.find(
		({ label }) =>
			label === (locale.startsWith("zh") ? "本地模型" : "Local Models")
	);
	if (!Array.isArray(section?.submenu))
		throw new Error("Missing Local Models menu");
	const items = section.submenu.map((entry) => ({
		type: entry.type ?? "normal",
		enabled: entry.enabled ?? true,
		click: entry.click,
		label: entry.label,
	}));
	const click = (label: string) => {
		const item = items.find((entry) => entry.label === label);
		if (!item?.click) throw new Error(`Missing action ${label}`);
		const handler = item.click as unknown as (entry: {
			menu: { items: typeof items };
		}) => Promise<void>;
		return handler({ menu: { items } });
	};
	return { items, click };
}

describe("Local Models menu", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		mock.window.mockReturnValue({
			isDestroyed: () => false,
			setProgressBar: mock.progress,
			webContents: { executeJavaScript: mock.notify },
		});
		mock.notify.mockResolvedValue(true);
		mock.runtime.mockResolvedValue({
			root: "/runtime/cache",
			cached: false,
			verifiedFiles: 364,
		});
		mock.ensure.mockResolvedValue({ root: "/private/cache", cached: false });
	});

	it.skipIf(!mac)(
		"installs v5.1 and the runtime without unrelated body models",
		async () => {
			await menu().click("Install Filter Skin Masks v5.1 (Core ML)");
			expect(mock.ensure.mock.calls).toEqual([
				[{ feature: "filter-v51", offline: false, checkOnly: false }],
			]);
			expect(mock.runtime).toHaveBeenCalledWith(
				expect.objectContaining({ includeSkeleton: false, checkOnly: false })
			);
			expect(mock.notify).toHaveBeenCalledOnce();
			expect(mock.show.mock.calls[0][1].detail).toContain("Core ML");
		}
	);
	it.skipIf(!mac).each([
		["Install Portrait and Sky Masks", "filter-scenes"],
		["Install Video Portrait Masks for Effects", "effect-matte"],
		["Install Face Tracking for Effects", "effect-face"],
		["Install Follow Camera for Effects", "effect-focus"],
	])(
		"%s requests only its own pack and shared runtime",
		async (label, feature) => {
			await menu().click(label);
			expect(mock.ensure.mock.calls).toEqual([
				[{ feature, offline: false, checkOnly: false }],
			]);
			expect(mock.runtime).toHaveBeenCalledWith(
				expect.objectContaining({ includeSkeleton: false, checkOnly: false })
			);
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs the pose, matte and shared runtime for body effects",
		async () => {
			await menu().click("Install Body Tracking for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["filter-scenes", "effect-body"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"prepares the detector, video refinement and shared runtime together",
		async () => {
			await menu().click("Install Video Face Refinement for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-detail"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs the face tracker, mesh support and shared runtime together",
		async () => {
			await menu().click("Install Face Liquify for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-liquify"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs the face basis with its three tracking dependencies",
		async () => {
			await menu().click("Install 3D Face Fitting for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-detail", "effect-mesh", "effect-fitting"].map(
					(feature) => [{ feature, offline: false, checkOnly: false }]
				)
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs dense fitting with face and detail and keeps the classical mesh separate",
		async () => {
			await menu().click("Install Dense 3D Face Fitting for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-detail", "effect-dense-fitting"].map(
					(feature) => [{ feature, offline: false, checkOnly: false }]
				)
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs face mesh calibration with detection and detail refinement",
		async () => {
			await menu().click("Install Face Mesh for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-detail", "effect-mesh"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac).each([
		["Cartoon Faces for Effects", "effect-cartoon"],
		["Age Effects", "effect-aged"],
	] as const)(
		"prepares only the selected generator for %s",
		async (name, feature) => {
			await menu().click(`Install ${name}`);
			expect(mock.ensure.mock.calls).toEqual(
				[
					"effect-face",
					"effect-detail",
					"effect-liquify",
					"effect-mesh",
					"effect-expression",
					"effect-head",
					feature,
				].map((item) => [{ feature: item, offline: false, checkOnly: false }])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"prepares both fitting modes and the sticker head for tracked makeup",
		async () => {
			await menu().click("Install Tracked Makeup for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				[
					"effect-face",
					"effect-detail",
					"effect-liquify",
					"effect-mesh",
					"effect-fitting",
					"effect-expression",
					"effect-head",
					"effect-makeup",
					"effect-baoman",
				].map((feature) => [{ feature, offline: false, checkOnly: false }])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"prepares the face, deformation and head packs for expression stickers",
		async () => {
			await menu().click("Install Expression Stickers for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				[
					"effect-face",
					"effect-detail",
					"effect-liquify",
					"effect-mesh",
					"effect-expression",
					"effect-head",
					"effect-makeup",
					"effect-baoman",
				].map((feature) => [{ feature, offline: false, checkOnly: false }])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"prepares pupil and face dependencies for expression surfaces",
		async () => {
			await menu().click("Install Facial Expressions for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				[
					"effect-face",
					"effect-detail",
					"effect-mesh",
					"effect-expression",
				].map((feature) => [{ feature, offline: false, checkOnly: false }])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs the segmentation and lighting pack alongside the legacy silhouette",
		async () => {
			await menu().click(
				"Install Portrait Segmentation v16, Parsing and Relighting for Effects"
			);
			expect(mock.ensure.mock.calls).toEqual(
				["filter-scenes", "effect-face", "effect-body", "effect-portrait"].map(
					(feature) => [{ feature, offline: false, checkOnly: false }]
				)
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs the scene matte and face autofocus dependencies with relative depth",
		async () => {
			await menu().click("Install Scene Depth for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["filter-scenes", "effect-face", "effect-detail", "effect-depth"].map(
					(feature) => [{ feature, offline: false, checkOnly: false }]
				)
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"prepares head segmentation with a face detector and the shared runtime",
		async () => {
			await menu().click("Install Head Segmentation for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-head"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it.skipIf(!mac)(
		"installs only the detection and driver packs for a 3D avatar",
		async () => {
			await menu().click("Install 3D Avatars for Effects");
			expect(mock.ensure.mock.calls).toEqual(
				["effect-face", "effect-avatar"].map((feature) => [
					{ feature, offline: false, checkOnly: false },
				])
			);
			expect(mock.runtime).toHaveBeenCalledOnce();
			expect(mock.notify).toHaveBeenCalledOnce();
		}
	);
	it("does nothing at launch and only verifies locally when asked", async () => {
		const { click } = menu();
		expect(mock.ensure).not.toHaveBeenCalled();
		mock.ensure.mockRejectedValueOnce(new Error("Missing model"));
		await click("Check Installed Models");
		expect(mock.ensure.mock.calls).toEqual(
			[
				"shot-split",
				"body-photo",
				"filter-v50",
				...(mac
					? [
							"filter-v51",
							"filter-scenes",
							"effect-face",
							"effect-body",
							"effect-focus",
							"effect-detail",
							"effect-liquify",
							"effect-mesh",
							"effect-fitting",
							"effect-expression",
							"effect-dense-fitting",
							"effect-avatar",
							"effect-head",
							"effect-depth",
							"effect-portrait",
							"effect-makeup",
							"effect-baoman",
							"effect-cartoon",
							"effect-aged",
							"effect-matte",
						]
					: []),
			].map((feature) => [{ feature, offline: true, checkOnly: true }])
		);
		const options = mock.show.mock.calls[0][1];
		expect(options.message).toContain(mac ? "23 of 24" : "2 of 3");
		expect(mock.runtime).toHaveBeenCalledTimes(mac ? 1 : 0);
		if (mac)
			expect(mock.runtime).toHaveBeenCalledWith(
				expect.objectContaining({
					checkOnly: true,
					offline: true,
					includeSkeleton: false,
				})
			);
		expect(mock.notify).toHaveBeenCalledTimes(mac ? 1 : 0);
		expect(options.detail).toContain("Shot Detection — Missing model");
		expect(options.detail).not.toContain("GitHub CLI");
		expect(options.type).toBe("warning");
	});

	it.skipIf(!mac)(
		"refreshes a stale editor only after the runtime passes local reinspection",
		async () => {
			const { click } = menu();
			mock.runtime.mockRejectedValueOnce(
				new Error("Environment probe timed out")
			);
			await click("Check Installed Models");
			expect(mock.notify).not.toHaveBeenCalled();
			await click("Check Installed Models");
			expect(mock.notify).toHaveBeenCalledExactlyOnceWith(
				expect.stringContaining("qcut:beauty-runtime-installed")
			);
			expect(mock.runtime).toHaveBeenLastCalledWith(
				expect.objectContaining({ checkOnly: true, offline: true })
			);
		}
	);

	it.each([
		["Install Shot Detection", "shot-split", "Installed and verified"],
		["Install Photo and Video Body Shaping", "body-photo", "tracking policy"],
		[
			"Install Filter Skin Masks v5.0",
			"filter-v50",
			"QCUT_FILTER_SKIN_BACKEND=jianying-local",
		],
	])("runs only the selected action %s", async (label, feature, detail) => {
		await menu().click(label);
		expect(mock.ensure.mock.calls).toEqual([
			[{ feature, offline: false, checkOnly: false }],
		]);
		const options = mock.show.mock.calls[0][1];
		expect(options.detail).toContain(detail);
		expect(options.detail).not.toContain("/private/cache");
		expect(options.type).toBe("info");
	});

	it("offers the same skeleton pack for photo and video in Chinese", async () => {
		await menu({ locale: "zh-CN" }).click("安装照片与视频美体");
		expect(mock.ensure.mock.calls).toEqual([
			[{ feature: "body-photo", offline: false, checkOnly: false }],
		]);
		const dialog = mock.show.mock.calls[0][1];
		expect(dialog.detail).toContain("视频跟踪策略");
		expect(dialog.detail).toContain("CoreML");
	});

	it.skipIf(!mac)(
		"installs runtime and skeleton together, then refreshes open editors",
		async () => {
			await menu({ locale: "zh-CN" }).click("安装美颜运行时与视频跟踪");
			expect(mock.runtime).toHaveBeenCalledWith(
				expect.objectContaining({
					includeSkeleton: true,
					checkOnly: false,
					offline: false,
				})
			);
			expect(mock.ensure).not.toHaveBeenCalled();
			expect(mock.notify).toHaveBeenCalledExactlyOnceWith(
				expect.stringContaining("qcut:beauty-runtime-installed")
			);
			expect(mock.show.mock.calls[0][1].type).toBe("info");
		}
	);
	it.skipIf(!mac)(
		"keeps existing sessions when the runtime fails verification",
		async () => {
			mock.runtime.mockRejectedValueOnce(new Error("Invalid policy"));
			await menu().click("Install Beauty Runtime and Tracking");
			expect(mock.notify).not.toHaveBeenCalled();
			expect(mock.show.mock.calls[0][1]).toMatchObject({
				type: "warning",
				detail: expect.stringContaining("Invalid policy"),
			});
		}
	);

	it("serializes installs, blocks double clicks and reports partial failure", async () => {
		const { items, click } = menu({ locale: "zh-CN" });
		let finish!: () => void;
		const pending = new Promise<{ root: string; cached: boolean }>(
			(resolve) => {
				finish = () => resolve({ root: "/cache", cached: true });
			}
		);
		mock.ensure
			.mockReturnValueOnce(pending)
			.mockRejectedValueOnce(new ModelAccessError("Access denied"));
		const installing = click("安装全部缺失模型");
		await vi.waitFor(() => expect(mock.ensure).toHaveBeenCalledTimes(1));
		await click("安装智能分镜");
		expect(items.filter((i) => i.click).every((i) => !i.enabled)).toBe(true);
		expect(mock.ensure).toHaveBeenCalledTimes(1);
		finish();
		await installing;
		expect(mock.ensure.mock.calls.map(([arg]) => arg.feature)).toEqual([
			"shot-split",
			"body-photo",
			"filter-v50",
			...(mac
				? [
						"filter-v51",
						"filter-scenes",
						"effect-face",
						"effect-body",
						"effect-focus",
						"effect-detail",
						"effect-liquify",
						"effect-mesh",
						"effect-fitting",
						"effect-expression",
						"effect-dense-fitting",
						"effect-avatar",
						"effect-head",
						"effect-depth",
						"effect-portrait",
						"effect-makeup",
						"effect-baoman",
						"effect-cartoon",
						"effect-aged",
						"effect-matte",
					]
				: []),
		]);
		expect(items.filter((i) => i.click).every((i) => i.enabled)).toBe(true);
		expect(mock.progress.mock.calls).toEqual([[2], [-1]]);
		const options = mock.show.mock.calls[0][1];
		expect(options.detail).toContain("智能分镜 — 本地已验证");
		expect(options.detail).toContain("照片与视频美体 — Access denied");
		expect(options.detail).toContain("GitHub CLI");
		expect(options.message).toContain(mac ? "23 / 24" : "2 / 3");
	});

	it.each([
		["1", "Offline: no verified local copy", "QCUT_MODEL_ARCHIVES"],
		["0", "Keep QCUT_MODEL_CACHE outside Git worktrees", "QCUT_MODEL_CACHE"],
		["0", "Model size or SHA-256 mismatch", "SHA-256"],
	])("does not recommend signing in for %s / %s", async (mode, reason, expected) => {
		vi.stubEnv("QCUT_MODEL_OFFLINE", mode);
		try {
			const { click } = menu();
			mock.ensure.mockRejectedValueOnce(new Error(reason));
			await click("Install Shot Detection");
			const { detail } = mock.show.mock.calls[0][1];
			expect(detail).toContain(expected);
			expect(detail).not.toContain("GitHub CLI");
		} finally {
			vi.unstubAllEnvs();
		}
	});

	it("reports generic errors for non-Error throws and can retry without a window", async () => {
		mock.window.mockReturnValue(null);
		mock.ensure.mockRejectedValueOnce("private diagnostic");
		const { click } = menu();
		await click("Install Shot Detection");
		expect(mock.show.mock.calls[0][0].detail).not.toContain(
			"private diagnostic"
		);
		await click("Install Shot Detection");
		expect(mock.show.mock.calls[1][0].type).toBe("info");
	});
});
