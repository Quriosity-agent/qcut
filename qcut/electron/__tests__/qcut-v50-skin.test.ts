// @vitest-environment node
import { spawn } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JianyingFilterCatalogCard } from "../jianying-filter/jianying-filter-catalog-export.js";
import { resolveIndependentFilterPlan } from "../native-pipeline/cli/cli-handlers-filter-lab-independent.js";
import * as bridge from "../qcut-independent-filter/bridge.js";
import * as graphData from "../qcut-independent-filter/graph-data.js";
import * as skinProfiles from "../qcut-independent-filter/skin-profile.js";
import { PROFILES } from "../qcut-independent-filter/graph-profiles-dual-batch3-3dl.js";
import {
	createIndependentSkinMaskSource,
	startSkinWorker,
} from "../qcut-independent-filter/independent-skin-mask.js";
import {
	listIndependentFilters,
	selectIndependentCatalog,
} from "../qcut-independent-filter/lut-catalog.js";
import {
	configuredV50Root,
	skinBlitWidth,
	skinProfileProvider,
} from "../qcut-independent-filter/skin-profile.js";

vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	spawn: vi.fn(),
}));

const backend = "QCUT_FILTER_SKIN_BACKEND";
const rootEnv = "QCUT_FILTER_V50_ROOT";
const v50 = "qcut-v50-skin-v1";
const modelKey = "tt_skin_seg_v5.0.model";
const profile = PROFILES[0];
const cards: JianyingFilterCatalogCard[] = PROFILES.map(
	({ resourceId, version, title }) => ({
		resourceId,
		version,
		title,
		categories: [],
		implementation: "dual-lut",
		available: true,
		verification: "unverified",
		cacheStatus: "cached",
		lutCount: 2,
		requirements: ["skin_seg", "face", "blit"],
	})
);
const catalog = { cards, count: cards.length };
let root: string;

function installPair() {
	for (const name of ["v50-224x128.onnx", "v50-128x224.onnx"]) {
		const file = join(root, name);
		writeFileSync(file, "");
		truncateSync(file, 2_100_807);
	}
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "qcut-filter-v50-"));
	vi.stubEnv(rootEnv, root);
	vi.stubEnv(backend, "independent");
});
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	vi.clearAllMocks();
	rmSync(root, { recursive: true, force: true });
});

describe("version-pinned ONNX v5.0 skin filters", () => {
	it.each([
		["independent", "qcut-onnx-skin-v1"],
		["independent-coreml", "qcut-coreml-skin-v1"],
	])("selects only the versioned profiles under %s", (mode: string, regular: string) => {
		installPair();
		vi.stubEnv(backend, mode);
		const result = selectIndependentCatalog({ catalog });
		const selected = result.cards.filter(
			({ maskProvider }) => maskProvider === v50
		);
		expect(selected.map(({ title }) => title)).toEqual([
			"90s",
			"2077",
			"蓝都",
			"旷野蓝",
			"砂金",
			"酚蓝",
			"焰色",
			"粉白",
			"GR蓝",
			"人生之事",
			"青提",
		]);
		expect(
			result.cards.find(({ title }) => title === "好莱坞I")?.maskProvider
		).toBe(regular);
		expect(
			skinProfileProvider({ resourceId: profile.resourceId })
		).toBeUndefined();
		expect(
			skinProfileProvider({ ...profile, version: "f".repeat(32) })
		).toBeUndefined();
		expect(
			skinProfileProvider({ ...profile, resourceId: "123" })
		).toBeUndefined();
		expect(createIndependentSkinMaskSource({ profile }).provider).toBe(v50);
	});
	it("admits the exact Qingti face graph without inheriting a verification label", () => {
		installPair();
		const card: JianyingFilterCatalogCard = {
			...cards[0],
			title: "青提",
			resourceId: "7131290518838938887",
			version: "cb96f2309e92262fe45572831ed0a596",
			implementation: "face-ai",
			lutCount: 0,
			verification: "verified",
		};
		const result = selectIndependentCatalog({
			catalog: {
				cards: [card, { ...card, version: "0".repeat(32) }],
				count: 2,
			},
		});
		expect(
			result.cards.filter(({ resourceId }) => resourceId === card.resourceId)
		).toMatchObject([
			{ version: card.version, maskProvider: v50, verification: "unverified" },
		]);
	});
	it("keeps the default local mask even with a complete v5.0 package", () => {
		installPair();
		vi.stubEnv(backend, undefined);
		expect(skinProfileProvider(profile)).toBe("jianying-local-skin-v1");
		expect(() => createIndependentSkinMaskSource({ profile })).toThrow(
			"explicit backend"
		);
	});
	it("discovers only revalidated 3DL packages outside the SDK catalog", async () => {
		installPair();
		const blocked = { ...cards[1], available: false, version: "f".repeat(32) };
		const exporter = vi.fn(async () => ({ cards: [blocked], count: 1 }));
		const resolve = vi
			.spyOn(skinProfiles, "resolveSkinBlit")
			.mockImplementation(async ({ profile: candidate }) => {
				if (candidate.resourceId !== profile.resourceId)
					throw new Error("Missing or changed package");
				return 360 as const;
			});
		const result = await listIndependentFilters({ exporter, refresh: true });
		expect(
			result.cards.filter(({ maskProvider }) => maskProvider === v50)
		).toMatchObject([
			{ resourceId: profile.resourceId, version: profile.version },
		]);
		expect(
			result.cards.some(({ resourceId }) => resourceId === blocked.resourceId)
		).toBe(false);
		expect(resolve).toHaveBeenCalledTimes(10);
		resolve.mockRejectedValue(new Error("No packages at the new root"));
		vi.stubEnv("QCUT_JIANYING_FILTER_CACHE_ROOT", root);
		const empty = await listIndependentFilters({ exporter });
		expect(empty.cards.some(({ maskProvider }) => maskProvider === v50)).toBe(
			false
		);
		expect(exporter).toHaveBeenCalledTimes(2);
	});
	it("invalidates the catalog on installation, truncation or removal", async () => {
		const exporter = vi.fn(async () => catalog);
		const first = await listIndependentFilters({ exporter, refresh: true });
		expect(first.cards.some(({ maskProvider }) => maskProvider === v50)).toBe(
			false
		);
		installPair();
		const ready = await listIndependentFilters({ exporter });
		expect(ready.count).toBe(first.count + 11);
		const portrait = join(root, "v50-128x224.onnx");
		writeFileSync(portrait, "truncated");
		expect(await listIndependentFilters({ exporter })).toEqual(first);
		rmSync(portrait);
		expect(configuredV50Root()).toBeUndefined();
		mkdirSync(portrait);
		expect(configuredV50Root()).toBeUndefined();
		expect(() => createIndependentSkinMaskSource({ profile })).toThrow();
	});
	it("requires the exact skin key and a single 360x640 blit", () => {
		const blit = {
			type: "blit",
			config: { size: { width: 360, height: 640 } },
		};
		const skin = ({ key }: { key: unknown }) => ({
			type: "skin_seg",
			config: { keyMaps: { pathParam: { skin_seg_model_key: key } } },
		});
		const pinned = skin({ key: modelKey });
		const config = { nodes: [blit, { type: "face" }, pinned] };
		expect(skinBlitWidth({ config, skinModel: "v50" })).toBe(360);
		expect(() => skinBlitWidth({ config })).toThrow();
		for (const nodes of [
			[blit, skin({ key: undefined })],
			[blit, skin({ key: "tt_skin_seg_v5.1.model" })],
			[blit, skin({ key: "" })],
			[blit, pinned, pinned],
			[blit, blit, pinned],
			[{ ...blit, type: "texture_blit" }, pinned],
			[{ type: "blit", config: { size: { width: 128, height: 224 } } }, pinned],
		])
			expect(() =>
				skinBlitWidth({ config: { nodes }, skinModel: "v50" })
			).toThrow();
	});
	it("persists the real v5.0 provider in the CLI plan and editor settings", async () => {
		installPair();
		vi.stubEnv(backend, "independent-coreml");
		const cube = { size: 2, values: new Float32Array(24) };
		vi.spyOn(graphData, "loadIndependentGraph").mockResolvedValue({
			profile,
			cube,
			skinCube: cube,
		});
		vi.spyOn(bridge, "resolveIndependentFilterHost").mockResolvedValue(
			"/metal"
		);
		const plan = await resolveIndependentFilterPlan({
			card: cards[0],
			intensity: 80,
		});
		expect(plan).toMatchObject({
			evidence: { maskProvider: v50 },
			editorColor: {
				multiPass: {
					nativeEffect: { maskProvider: v50 },
					name: expect.stringContaining("ONNX v5.0"),
				},
			},
		});
	});
	it("passes v50 to the existing worker without Core ML warmup", () => {
		const paths = {
			python: "/python",
			script: "/filter_skin_worker.py",
			runtime: "/runtime",
		};
		vi.stubEnv("QCUT_FILTER_COREML_STARTUP", "live");
		const start = ({ short }: { short: 128 | 360 }) =>
			startSkinWorker({ paths, backend: "v50", short });
		expect(() => start({ short: 360 })).toThrow("QCUT_FILTER_V50_ROOT");
		installPair();
		vi.stubEnv(backend, "jianying-local");
		expect(() => start({ short: 360 })).toThrow("independent backend");
		vi.stubEnv(backend, "independent-coreml");
		expect(() => start({ short: 128 })).toThrow("360");
		expect(spawn).not.toHaveBeenCalled();
		vi.mocked(spawn).mockImplementationOnce(() => {
			throw new Error("captured command");
		});
		expect(() => start({ short: 360 })).toThrow("captured command");
		expect(spawn).toHaveBeenCalledWith(
			paths.python,
			["-B", "-s", paths.script, "360", root, "v50"],
			expect.objectContaining({
				env: expect.objectContaining({ [rootEnv]: root }),
			})
		);
	});
});
