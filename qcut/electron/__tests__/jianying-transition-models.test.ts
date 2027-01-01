import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { transitionBridgeEnvironment } from "../jianying-transition/render.js";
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
		vi.mocked(jianyingModelDirectory).mockReset();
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
