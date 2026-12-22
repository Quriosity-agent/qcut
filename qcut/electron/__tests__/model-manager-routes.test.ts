import { mkdir, mkdtemp, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveOnnxShotConfig } from "../jianying-shot-split/onnx-engine";
import { managedFeaturePath } from "../model-manager/paths";
import { PROFILES } from "../qcut-independent-filter/graph-profiles-dual-batch3-3dl";
import {
	configuredV50Root,
	skinProfileProvider,
} from "../qcut-independent-filter/skin-profile";
import { filterSkinProvider } from "../qcut-independent-filter/skin-provider";
import { listIndependentFilters } from "../qcut-independent-filter/lut-catalog";

let cache: string;
const backend = "QCUT_FILTER_SKIN_BACKEND";
const shotContract = "QCUT_JIANYING_SHOT_SPLIT_ONNX_CONTRACT";
const rootEnv = "QCUT_FILTER_V50_ROOT";
beforeEach(async () => {
	cache = await mkdtemp(path.join(tmpdir(), "qcut-model-routes-"));
	vi.stubEnv("QCUT_MODEL_CACHE", cache);
	for (const key of [backend, shotContract, rootEnv])
		vi.stubEnv(key, undefined);
});
afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(cache, { recursive: true, force: true });
});

async function simulatePair() {
	const root = managedFeaturePath({ feature: "filter-v50" });
	await mkdir(root, { recursive: true });
	await Promise.all(
		["v50-128x224.onnx", "v50-224x128.onnx"].map(async (name) => {
			const file = path.join(root, name);
			await writeFile(file, "");
			await truncate(file, 2_100_807);
		})
	);
	return root;
}

describe("Desktop model pack discovery", () => {
	it("discovers prepared shot assets and respects explicit contracts", async () => {
		const root = managedFeaturePath({ feature: "shot-split" });
		await mkdir(root, { recursive: true });
		const managed = path.join(root, "contract.json");
		const explicit = path.join(cache, "custom.json");
		await Promise.all([writeFile(managed, "{}"), writeFile(explicit, "{}")]);
		expect(resolveOnnxShotConfig().contract).toBe(managed);
		vi.stubEnv(shotContract, explicit);
		expect(resolveOnnxShotConfig().contract).toBe(explicit);
	});
	it("uses the installed pair only for v5.0 and retains native overrides", async () => {
		expect(skinProfileProvider(PROFILES[0])).toBe("jianying-local-skin-v1");
		const root = await simulatePair();
		expect(configuredV50Root()).toBe(root);
		expect(skinProfileProvider(PROFILES[0])).toBe("qcut-v50-skin-v1");
		expect(filterSkinProvider()).toBe("jianying-local-skin-v1");
		vi.stubEnv(backend, "jianying-local");
		expect(skinProfileProvider(PROFILES[0])).toBe("jianying-local-skin-v1");
		vi.stubEnv(backend, "independent");
		vi.stubEnv(rootEnv, path.join(cache, "missing"));
		expect(configuredV50Root()).toBeUndefined();
		expect(skinProfileProvider(PROFILES[0])).toBeUndefined();
	});
	it("changes the cached catalog when an available pair is installed", async () => {
		const { resourceId, version, title } = PROFILES[0];
		const card = {
			resourceId,
			version,
			title,
			categories: [],
			implementation: "dual-lut" as const,
			available: true,
			verification: "unverified" as const,
			cacheStatus: "cached" as const,
			lutCount: 2,
			requirements: ["skin_seg", "face", "blit"],
		};
		const exporter = vi.fn(async () => ({ count: 1, cards: [card] }));
		await listIndependentFilters({ refresh: true, exporter });
		const root = await simulatePair();
		const installed = await listIndependentFilters({ exporter });
		expect(exporter).toHaveBeenCalledTimes(2);
		expect(
			installed.cards.find((item) => item.resourceId === resourceId)
				?.maskProvider
		).toBe("qcut-v50-skin-v1");
		await rm(path.join(root, "v50-224x128.onnx"));
		expect(configuredV50Root()).toBeUndefined();
		const partial = await listIndependentFilters({ exporter });
		expect(
			partial.cards.some((item) => item.maskProvider === "qcut-v50-skin-v1")
		).toBe(false);
	});
});
