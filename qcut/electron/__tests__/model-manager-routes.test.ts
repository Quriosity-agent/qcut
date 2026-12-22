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
import * as graph from "../qcut-independent-filter/graph-data";
import * as session from "../qcut-independent-filter/session";
import * as catalog from "../qcut-independent-filter/lut-catalog";
import { createIndependentLutProvider } from "../qcut-independent-filter/lut-provider";

let cache: string;
const backend = "QCUT_FILTER_SKIN_BACKEND";
const shotContract = "QCUT_JIANYING_SHOT_SPLIT_ONNX_CONTRACT";
const python = "QCUT_INDEPENDENT_BEAUTY_PYTHON";
const rootEnv = "QCUT_FILTER_V50_ROOT";
beforeEach(async () => {
	cache = await mkdtemp(path.join(tmpdir(), "qcut-model-routes-"));
	vi.stubEnv("QCUT_MODEL_CACHE", cache);
	vi.stubEnv(python, process.execPath);
	for (const key of [backend, shotContract, rootEnv])
		vi.stubEnv(key, undefined);
});
afterEach(async () => {
	vi.restoreAllMocks();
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

function filterCard() {
	const { resourceId, version, title } = PROFILES[0];
	return {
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
	it("keeps local masks without an executable Python, even with both models installed", async () => {
		await simulatePair();
		vi.stubEnv("QCUT_INDEPENDENT_BEAUTY_RUNTIME", cache);
		vi.stubEnv(python, undefined);
		expect(skinProfileProvider(PROFILES[0])).toBe("jianying-local-skin-v1");
		vi.stubEnv(python, cache);
		expect(skinProfileProvider(PROFILES[0])).toBe("jianying-local-skin-v1");
		if (process.platform !== "win32") {
			const file = path.join(cache, "not-executable");
			await writeFile(file, "", { mode: 0o600 });
			vi.stubEnv(python, file);
			expect(skinProfileProvider(PROFILES[0])).toBe("jianying-local-skin-v1");
		}
		vi.stubEnv(python, process.execPath);
		expect(skinProfileProvider(PROFILES[0])).toBe("qcut-v50-skin-v1");
	});
	it("pins each catalog and session to its initial mask provider during install", async () => {
		const card = filterCard();
		const list = catalog.listIndependentFilters;
		const fixture = { count: 1, cards: [card] };
		const exporter = vi
			.fn(async () => fixture)
			.mockImplementationOnce(async () => {
				await simulatePair();
				return fixture;
			});
		const lists: ReturnType<typeof list>[] = [];
		vi.spyOn(catalog, "listIndependentFilters").mockImplementation(() => {
			const result = list({ exporter });
			lists.push(result);
			return result;
		});
		const cube = { size: 2, values: new Float32Array(24) };
		vi.spyOn(graph, "loadIndependentGraph").mockResolvedValue({
			profile: PROFILES[0],
			cube,
			skinCube: cube,
		});
		const create = vi
			.spyOn(session, "createIndependentFilterSession")
			.mockResolvedValue({
				dispose: vi.fn(),
				render: vi.fn(),
			});
		const provider = createIndependentLutProvider();
		try {
			const first = await provider.load(card);
			const second = await provider.load(card);
			vi.stubEnv(backend, "jianying-local");
			const third = await provider.load(card);
			const expected = ["jianying-local-skin-v1", "qcut-v50-skin-v1"];
			expect(
				[first, second, third].map((item) => item.nativeEffect?.maskProvider)
			).toEqual([...expected, expected[0]]);
			expect(
				create.mock.calls.map(([options]) => options.maskProvider)
			).toEqual(expected);
			const fetched = await Promise.all(lists);
			expect(
				fetched.map(
					({ cards }) =>
						cards.find((item) => item.resourceId === card.resourceId)
							?.maskProvider
				)
			).toEqual(expected);
		} finally {
			await provider.dispose();
		}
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
		const card = filterCard();
		const { resourceId } = card;
		const exporter = vi.fn(async () => ({ count: 1, cards: [card] }));
		await catalog.listIndependentFilters({ refresh: true, exporter });
		const root = await simulatePair();
		const installed = await catalog.listIndependentFilters({ exporter });
		expect(exporter).toHaveBeenCalledTimes(2);
		expect(
			installed.cards.find((item) => item.resourceId === resourceId)
				?.maskProvider
		).toBe("qcut-v50-skin-v1");
		await rm(path.join(root, "v50-224x128.onnx"));
		expect(configuredV50Root()).toBeUndefined();
		const partial = await catalog.listIndependentFilters({ exporter });
		expect(
			partial.cards.some((item) => item.maskProvider === "qcut-v50-skin-v1")
		).toBe(false);
	});
});
