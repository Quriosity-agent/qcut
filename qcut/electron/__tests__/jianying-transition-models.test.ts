import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import {
	referenceRevision,
	transitionBridgeEnvironment,
	referenceCommand,
} from "../jianying-transition/reference-bridge.js";
import {
	bridgeAdvertises,
	resolveJianyingTransitionBridge,
} from "../jianying-transition/bridge-resolver.js";

vi.mock("../jianying-transition/bridge-resolver.js", () => ({
	JIANYING_TRANSITION_FINISH_CAPABILITY: "transition-finish",
	bridgeAdvertises: vi.fn(),
	resolveJianyingTransitionBridge: vi.fn(),
}));
import { jianyingModelDirectory } from "../jianying-effect/model-directory.js";

vi.mock("../jianying-effect/model-directory.js", () => ({
	jianyingModelDirectory: vi.fn(),
}));

const transition = {
	id: "jianying-local-7107542030976291336",
	metadataMd5: "24dcd72c1438d0eedf1d1c0b1cc0349c",
};

describe("native transition model lookup", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetAllMocks();
	});

	it.each([
		"app-bundle",
		"user-cache",
		["user-cache", "app-bundle"].join(path.delimiter),
	])("uses the configured camera models from %s", (models) => {
		vi.stubEnv("JY_MODEL_DIRECTORY", "inherited");
		vi.mocked(jianyingModelDirectory).mockReturnValue(models);
		const env = transitionBridgeEnvironment({ transition });
		expect(env.JY_MODEL_DIRECTORY).toBe(models);
		expect(process.env.JY_MODEL_DIRECTORY).toBe("inherited");
	});

	it("leaves the finder disabled when no model directories exist", () => {
		vi.stubEnv("JY_MODEL_DIRECTORY", "inherited");
		vi.mocked(jianyingModelDirectory).mockReturnValue(null);
		const env = transitionBridgeEnvironment({ transition });
		expect(env.JY_MODEL_DIRECTORY).toBeUndefined();
	});

	it("refreshes camera previews when model directories appear or move", () => {
		const root = mkdtempSync(path.join(os.tmpdir(), "qcut-model-cache-"));
		const identity = {
			presetId: transition.id,
			packageHash: transition.metadataMd5,
		};
		try {
			vi.stubEnv("QCUT_JIANYING_RUNTIME_ROOT", root);
			vi.stubEnv("JY_RUNTIME_ROOT", "");
			vi.stubEnv("QCUT_JIANYING_EFFECT_MODEL_ROOT", "");
			vi.stubEnv("QCUT_JIANYING_TRANSITION_RAW", "");
			vi.mocked(jianyingModelDirectory).mockReturnValue(null);
			const missing = referenceRevision(identity);
			const folder = path.join(root, "Models", "user-cache");
			mkdirSync(folder, { recursive: true });
			const installed = referenceRevision(identity);
			expect(installed).not.toBe(missing);
			expect(referenceRevision(identity)).toBe(installed);
			expect(installed).not.toContain(root);
			const override = path.join(root, "override");
			mkdirSync(override);
			vi.stubEnv("QCUT_JIANYING_EFFECT_MODEL_ROOT", override);
			vi.mocked(jianyingModelDirectory).mockReturnValue(override);
			const configured = referenceRevision(identity);
			expect(configured).not.toBe(installed);
			rmSync(folder, { recursive: true });
			expect(referenceRevision(identity)).toBe(configured);
			vi.mocked(jianyingModelDirectory).mockReturnValue(null);
			expect(referenceRevision(identity)).toBe(missing);
			vi.stubEnv("QCUT_JIANYING_TRANSITION_RAW", "1");
			expect(referenceRevision(identity)).toBeUndefined();
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it.each([
		{ id: "other" },
		{ metadataMd5: "other" },
	])("ignores inherited models outside the verified camera package %o", (change) => {
		vi.stubEnv("JY_MODEL_DIRECTORY", "inherited");
		const env = transitionBridgeEnvironment({
			transition: { ...transition, ...change },
		});
		expect(env.JY_MODEL_DIRECTORY).toBeUndefined();
		expect(jianyingModelDirectory).not.toHaveBeenCalled();
	});
});

describe("native reference bridge selection", () => {
	const heat = {
		presetId: "jianying-local-7112344011737666061",
		packageHash: "9ddbaf68f325c10f04ba84f22272cf40",
		platform: "darwin" as const,
		arch: "arm64",
	};
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetAllMocks();
	});

	it("prefers the transition runtime and skips ordinary files", () => {
		const root = mkdtempSync(path.join(os.tmpdir(), "qcut-camera-"));
		try {
			const models = path.join(root, "Models", "app-bundle");
			mkdirSync(models, { recursive: true });
			writeFileSync(path.join(root, "Models", "user-cache"), "");
			vi.stubEnv("QCUT_JIANYING_EFFECT_MODEL_ROOT", "");
			vi.mocked(jianyingModelDirectory).mockReturnValue("other");
			const settings = { transition, runtimeRoot: root };
			expect(transitionBridgeEnvironment(settings).JY_MODEL_DIRECTORY).toBe(
				models
			);
			vi.stubEnv("QCUT_JIANYING_EFFECT_MODEL_ROOT", "other");
			expect(transitionBridgeEnvironment(settings).JY_MODEL_DIRECTORY).toBe(
				"other"
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("uses decoded aliases only for the exact Apple silicon thermal recipe", () => {
		expect(referenceRevision(heat)).toBe("transition-etc2");
		expect(referenceRevision({ ...heat, platform: "linux" })).toBeUndefined();
		expect(referenceRevision({ ...heat, arch: "x64" })).toBeUndefined();
		expect(referenceRevision({ ...heat, packageHash: "old" })).toBeUndefined();
		expect(referenceRevision({ ...heat, presetId: "other" })).toBeUndefined();
	});

	it("keeps an untreated reference available and strips inherited adapter options", () => {
		vi.stubEnv("JY_TRANSITION_TEXTURE_MODE", "thermal-etc2");
		vi.stubEnv("JY_MODEL_DIRECTORY", "inherited");
		vi.stubEnv("QCUT_JIANYING_TRANSITION_RAW", "1");
		expect(referenceRevision(heat)).toBeUndefined();
		const env = transitionBridgeEnvironment({ transition });
		expect(env.JY_MODEL_DIRECTORY).toBeUndefined();
		expect(env.JY_TRANSITION_TEXTURE_MODE).toBeUndefined();
		expect(jianyingModelDirectory).not.toHaveBeenCalled();
	});

	it("keeps ordinary renders on the selected bridge without invoking discovery again", async () => {
		await expect(
			referenceCommand({ bridgePath: "old", env: {} })
		).resolves.toBe("old");
		expect(bridgeAdvertises).not.toHaveBeenCalled();
		expect(resolveJianyingTransitionBridge).not.toHaveBeenCalled();
	});

	it.each([
		{ env: { JY_MODEL_DIRECTORY: "models" }, capability: "transition-models" },
		{
			env: { JY_TRANSITION_TEXTURE_MODE: "thermal-etc2" },
			capability: "transition-etc2",
		},
	])("skips a stale binary when the recipe needs $capability", async ({
		env,
		capability,
	}) => {
		vi.mocked(bridgeAdvertises)
			.mockResolvedValueOnce(false)
			.mockResolvedValueOnce(true);
		vi.mocked(resolveJianyingTransitionBridge).mockResolvedValue("new");
		await expect(referenceCommand({ bridgePath: "old", env })).resolves.toBe(
			"new"
		);
		expect(bridgeAdvertises).toHaveBeenCalledWith({
			bridgePath: "new",
			tokens: ["transition-video", "transition-finish", capability],
		});
		expect(resolveJianyingTransitionBridge).toHaveBeenCalledWith({
			requiredMode: "transition-video",
			requiredCapability: capability,
		});
	});

	it("reports missing support instead of returning frames from a broken bridge", async () => {
		vi.mocked(bridgeAdvertises).mockResolvedValue(false);
		vi.mocked(resolveJianyingTransitionBridge).mockResolvedValue(null);
		await expect(
			referenceCommand({
				bridgePath: "old",
				env: { JY_MODEL_DIRECTORY: "models" },
			})
		).rejects.toThrow("transition-models");
	});
});
