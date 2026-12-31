import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tests for platform initialization module.
 * Verifies environment detection and adapter loading.
 */

describe("platform-init", () => {
	beforeEach(() => {
		vi.resetModules();
		vi.stubGlobal("electronAPI", undefined);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("setupPlatform function exists and is callable", async () => {
		const mod = await import("../platform-init");
		expect(typeof mod.setupPlatform).toBe("function");
	});

	it("detects non-Electron environment in test context", async () => {
		// In test context (jsdom), window.electronAPI is not defined
		// so setupPlatform should load the web adapter
		const mod = await import("../platform-init");
		await mod.setupPlatform();

		const { platform } = await import("@qcut/platform-core");
		const p = platform();
		expect(p.platform).toBe("web");
		expect(p.isElectron).toBe(false);
	});

	it("platform is accessible after initialization", async () => {
		const mod = await import("../platform-init");
		await mod.setupPlatform();

		const { platform } = await import("@qcut/platform-core");
		const p = platform();
		expect(p).toBeDefined();
		expect(typeof p.hasCapability).toBe("function");
		expect(typeof p.storage).toBe("object");
	});

	it("detects Electron environment when electronAPI is present", async () => {
		vi.stubGlobal("electronAPI", { isElectron: true, platform: "darwin" });
		const mod = await import("../platform-init");
		await mod.setupPlatform();

		const { platform } = await import("@qcut/platform-core");
		const p = platform();
		expect(p.platform).toBe("desktop");
		expect(p.isElectron).toBe(true);
		expect(p.updates.plugin).toBeUndefined();
	});

	describe("transition availability before the first render", () => {
		const nativeId = "jianying-local-blinds";
		const inspect = vi.fn();
		let presets: typeof import("../../../../electron/native-pipeline/transitions/independent-presets");

		function blinds() {
			return presets.resolveIndependentPreset({ value: "blinds-sweep" });
		}

		beforeEach(async () => {
			inspect.mockClear();
			presets = await import(
				"../../../../electron/native-pipeline/transitions/independent-presets"
			);
			const nativeIds = presets.INDEPENDENT_TRANSITIONS.map(
				({ nativeId }) => nativeId
			);
			presets.syncRendererMediaPresets({ nativeIds: [] });
			return () => presets.syncRendererMediaPresets({ nativeIds });
		});

		afterEach(() => {
			expect(inspect).not.toHaveBeenCalled();
		});

		async function prepareStartup({
			isElectron = true,
			platform = "darwin",
			listIndependentIds,
		}: {
			isElectron?: boolean;
			platform?: string;
			listIndependentIds?: (mode?: "verify-standard") => Promise<string[]>;
		}) {
			vi.stubGlobal("electronAPI", {
				isElectron,
				platform,
				jianyingTransitions: { inspect, listIndependentIds },
			});
			const { setupPlatform } = await import("../platform-init");
			const { platform: getPlatform } = await import("@qcut/platform-core");
			expect(blinds()).toBeUndefined();
			return { setupPlatform, getPlatform };
		}

		it("enables the installed blinds transition on macOS without opening the lab", async () => {
			const listIndependentIds = vi.fn(async () => [nativeId]);
			const { setupPlatform, getPlatform } = await prepareStartup({
				listIndependentIds,
			});
			await setupPlatform();
			expect(listIndependentIds).toHaveBeenCalledTimes(1);
			expect(listIndependentIds).toHaveBeenCalledWith("verify-standard");
			expect(getPlatform().platform).toBe("desktop");
			expect(blinds()?.nativeId).toBe(nativeId);
		});

		it("ignores installed transitions rejected by the host", async () => {
			const { setupPlatform } = await prepareStartup({
				listIndependentIds: async (mode) =>
					mode === "verify-standard" ? [] : [nativeId],
			});
			await setupPlatform();
			expect(blinds()).toBeUndefined();
		});

		it.each([
			"empty",
			"rejected",
			"missing",
		])("starts with portable transitions when the macOS list is %s", async (result) => {
			const listIndependentIds = vi.fn<() => Promise<string[]>>();
			if (result === "rejected") {
				listIndependentIds.mockRejectedValue(new Error("IPC unavailable"));
			} else {
				listIndependentIds.mockResolvedValue([]);
			}
			const { setupPlatform, getPlatform } = await prepareStartup({
				listIndependentIds:
					result === "missing" ? undefined : listIndependentIds,
			});
			await setupPlatform();
			expect(listIndependentIds).toHaveBeenCalledTimes(
				result === "missing" ? 0 : 1
			);
			expect(getPlatform().platform).toBe("desktop");
			expect(blinds()).toBeUndefined();
		});

		it.each([
			false,
			true,
		])("limits startup to one second and respects newer Lab results (refreshed %s)", async (refreshed) => {
			let complete!: (ids: string[]) => void;
			const verified = new Promise<string[]>((resolve) => {
				complete = resolve;
			});
			let signalRequest!: () => void;
			const requested = new Promise<void>((resolve) => {
				signalRequest = resolve;
			});
			const { setupPlatform, getPlatform } = await prepareStartup({
				listIndependentIds: () => {
					signalRequest();
					return verified;
				},
			});
			await import("@qcut/platform-desktop");
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
			try {
				const ready = vi.fn();
				const startup = setupPlatform().then(ready);
				await requested;
				await vi.advanceTimersByTimeAsync(999);
				expect(ready).not.toHaveBeenCalled();
				await vi.advanceTimersByTimeAsync(1);
				await startup;
				expect(getPlatform().platform).toBe("desktop");
				expect(blinds()).toBeUndefined();
				if (refreshed) presets.syncRendererMediaPresets({ nativeIds: [] });
				complete([nativeId]);
				await vi.advanceTimersByTimeAsync(0);
				expect(blinds()?.nativeId).toBe(refreshed ? undefined : nativeId);
			} finally {
				vi.useRealTimers();
			}
		});

		it.each([
			{ isElectron: false, platform: "darwin", adapter: "web" },
			{ isElectron: true, platform: "win32", adapter: "desktop" },
		])("skips transition discovery for $adapter on $platform", async ({
			isElectron,
			platform,
			adapter,
		}) => {
			const listIndependentIds = vi.fn(async () => [nativeId]);
			const { setupPlatform, getPlatform } = await prepareStartup({
				isElectron,
				platform,
				listIndependentIds,
			});
			await setupPlatform();
			expect(listIndependentIds).not.toHaveBeenCalled();
			expect(getPlatform().platform).toBe(adapter);
			expect(blinds()).toBeUndefined();
		});
	});
});
