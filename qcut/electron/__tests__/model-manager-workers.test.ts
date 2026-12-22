import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyPhotoEnvironment } from "../body-photo/body-photo-runtime";
import { independentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment";
import { runOnnxProcess } from "../jianying-shot-split/onnx-process";
import { modelWorkerEnvironment } from "../model-manager/worker-environment";

const keys = [
	"GH_TOKEN",
	"GITHUB_TOKEN",
	"GH_ENTERPRISE_TOKEN",
	"GITHUB_ENTERPRISE_TOKEN",
	"GH_CONFIG_DIR",
	"gh_token",
];

afterEach(() => vi.unstubAllEnvs());

describe("model worker credentials", () => {
	it("strips GitHub credentials before spawning body and filter workers", () => {
		const environment = Object.fromEntries(
			keys.map((key) => [key, "test-only"])
		);
		environment.PATH = "/tools";
		for (const env of [
			modelWorkerEnvironment({ environment }),
			bodyPhotoEnvironment({ environment, runtimeRoot: "/models" }),
			independentBeautyEnvironment({ environment }),
		]) {
			for (const key of keys) expect(env[key]).toBeUndefined();
			expect(env.PATH).toBe("/tools");
		}
		for (const key of keys) expect(environment[key]).toBe("test-only");
	});

	it("keeps authentication out of the shot process and its decoder", async () => {
		for (const key of keys) vi.stubEnv(key, "test-only");
		const result = await runOnnxProcess({
			python: process.execPath,
			args: [
				"-e",
				`console.log(JSON.stringify(${JSON.stringify(keys)}.filter(key => key in process.env)))`,
			],
		});
		expect(JSON.parse(result)).toEqual([]);
		expect(process.env.GH_TOKEN).toBe("test-only");
	});
});
