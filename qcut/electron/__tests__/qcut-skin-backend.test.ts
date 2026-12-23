// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JianyingFilterCatalogCard } from "../jianying-filter/jianying-filter-catalog-export.js";
import { resolveIndependentFilterPlan } from "../native-pipeline/cli/cli-handlers-filter-lab-independent.js";
import * as bridge from "../qcut-independent-filter/bridge.js";
import * as graphData from "../qcut-independent-filter/graph-data.js";
import { HYBRID_DUAL_PROFILES } from "../qcut-independent-filter/graph-profiles-dual.js";
import * as catalog from "../qcut-independent-filter/lut-catalog.js";
import { createIndependentLutProvider } from "../qcut-independent-filter/lut-provider.js";
import * as sessions from "../qcut-independent-filter/session.js";
import { supportsIndependentSkin } from "../qcut-independent-filter/skin-profile.js";
import {
	countFilterSkinProviders,
	filterSkinProvider,
} from "../qcut-independent-filter/skin-provider.js";

const backend = "QCUT_FILTER_SKIN_BACKEND";
const cards: JianyingFilterCatalogCard[] = HYBRID_DUAL_PROFILES.map(
	({ resourceId, version, title }) => ({
		resourceId,
		version,
		title,
		categories: [],
		implementation: "dual-lut",
		available: true,
		verification: "verified",
		cacheStatus: "cached",
		lutCount: 2,
		requirements: ["skin_seg"],
	})
);
const fixture = { cards, count: cards.length };
const supported = HYBRID_DUAL_PROFILES.find(
	({ dualLut }) => dualLut && !dualLut.skinModel
)!;
const unsupported = HYBRID_DUAL_PROFILES.find(
	({ dualLut }) => dualLut?.skinModel === "v50"
)!;

function stubGraph({ resourceId }: { resourceId: string }) {
	const profile = HYBRID_DUAL_PROFILES.find(
		(entry) => entry.resourceId === resourceId
	)!;
	const cube = { size: 2, values: new Float32Array(24) };
	vi.spyOn(graphData, "loadIndependentGraph").mockResolvedValue({
		profile,
		cube,
		skinCube: cube,
	});
	return cards.find((card) => card.resourceId === resourceId)!;
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
});

describe("filter skin backend selection", () => {
	beforeEach(() => {
		vi.stubEnv("QCUT_FILTER_V50_ROOT", undefined);
		vi.stubEnv("QCUT_MODEL_CACHE", "/no-installed-filter-runtime");
	});

	it("does not silently use Jianying without managed models and honors explicit backends", () => {
		expect(
			filterSkinProvider({
				environment: { QCUT_MODEL_CACHE: "/no-installed-filter-runtime" },
			})
		).toBeUndefined();
		expect(
			filterSkinProvider({ environment: { [backend]: "jianying-local" } })
		).toBe("jianying-local-skin-v1");
		expect(
			filterSkinProvider({ environment: { [backend]: "independent" } })
		).toBe("qcut-onnx-skin-v1");
		expect(
			filterSkinProvider({ environment: { [backend]: "independent-coreml" } })
		).toBe("qcut-coreml-skin-v1");
	});

	it.each([
		"",
		"auto",
		" independent",
		"onnx",
		"INDEPENDENT",
	])("rejects invalid backend %j", (value) => {
		expect(() =>
			filterSkinProvider({ environment: { [backend]: value } })
		).toThrow(backend);
	});

	it("separates cached catalogs and counts only supported ONNX dual LUTs as independent", async () => {
		vi.spyOn(graphData, "independentGraphPackageRoot").mockRejectedValue(
			new Error("No extra packages in the fixture")
		);
		const exporter = vi.fn(async () => fixture);
		vi.stubEnv(backend, "jianying-local");
		const local = await catalog.listIndependentFilters({
			exporter,
			refresh: true,
		});
		expect(countFilterSkinProviders(local)).toEqual({
			independentCount: 1,
			hybridCount: 118,
			onnxSkinCount: 0,
		});
		vi.stubEnv(backend, "independent");
		const independent = await catalog.listIndependentFilters({ exporter });
		expect(countFilterSkinProviders(independent)).toEqual({
			independentCount: 108,
			hybridCount: 0,
			onnxSkinCount: 107,
		});
		expect(independent.cards[0].maskProvider).toBeUndefined();
		expect(
			independent.cards
				.slice(1)
				.every(
					(card) =>
						card.maskProvider === "qcut-onnx-skin-v1" &&
						supportsIndependentSkin(card) &&
						card.verification === "unverified"
				)
		).toBe(true);
		expect(await catalog.listIndependentFilters({ exporter })).toBe(
			independent
		);
		expect(exporter).toHaveBeenCalledTimes(2);
		vi.stubEnv(backend, "independent-coreml");
		const coreml = await catalog.listIndependentFilters({ exporter });
		expect(coreml.count).toBe(133);
		expect(
			coreml.cards.filter((card) => card.maskProvider === "qcut-coreml-skin-v1")
		).toHaveLength(132);
		expect(
			coreml.cards.some((card) => card.resourceId === unsupported.resourceId)
		).toBe(false);
		expect(exporter).toHaveBeenCalledTimes(3);
	});

	it("rejects an unsupported CLI profile even with a card from the legacy catalog", async () => {
		vi.stubEnv(backend, "independent");
		const host = vi
			.spyOn(bridge, "resolveIndependentFilterHost")
			.mockResolvedValue("/metal");
		const card = stubGraph(unsupported);
		await expect(
			resolveIndependentFilterPlan({ card, intensity: 80 })
		).rejects.toThrow("unsupported by the independent backend");
		expect(host).not.toHaveBeenCalled();
	});

	it.each([
		"independent",
		"independent-coreml",
		"jianying-local",
	])("preserves interleaved layer history under %s", async (value) => {
		vi.stubEnv(backend, value);
		stubGraph(supported);
		vi.spyOn(catalog, "listIndependentFilters").mockResolvedValue(
			catalog.selectIndependentCatalog({ catalog: fixture })
		);
		const history: string[][] = [];
		vi.spyOn(sessions, "createIndependentFilterSession").mockImplementation(
			async () => {
				const frames: string[] = [];
				history.push(frames);
				return {
					dispose: vi.fn(),
					async render(request) {
						frames.push(`${request.sourceKey}@${request.timestampSeconds}`);
						return { ...request, provider: "qcut-metal-graph-v1" };
					},
				};
			}
		);
		const provider = createIndependentLutProvider();
		try {
			await Promise.all(
				["A", "B", "A", "B"].map((sourceKey, index) =>
					provider.render({
						resourceId: supported.resourceId,
						version: supported.version,
						sourceKey,
						timestampSeconds: Math.floor(index / 2),
						intensity: 100,
						width: 1,
						height: 1,
						rgba: new Uint8Array([10, 20, 30, 255]),
					})
				)
			);
			expect(history).toEqual([
				["A@0", "A@1"],
				["B@0", "B@1"],
			]);
		} finally {
			await provider.dispose();
		}
	});

	it("keeps desktop session titles and CLI evidence in sync across a backend change", async () => {
		const card = stubGraph(supported);
		vi.spyOn(bridge, "resolveIndependentFilterHost").mockResolvedValue(
			"/metal"
		);
		vi.spyOn(catalog, "listIndependentFilters").mockImplementation(async () =>
			catalog.selectIndependentCatalog({ catalog: fixture })
		);
		const create = vi
			.spyOn(sessions, "createIndependentFilterSession")
			.mockImplementation(async () => ({ dispose: vi.fn(), render: vi.fn() }));
		const provider = createIndependentLutProvider();
		try {
			vi.stubEnv(backend, "jianying-local");
			const local = await provider.load(supported);
			expect(local.name).toBe(`${card.title} · 剪映本地肤色蒙版 · QCut Metal`);
			expect(local.nativeEffect?.maskProvider).toBe("jianying-local-skin-v1");
			vi.stubEnv(backend, "independent");
			const independent = await provider.load(supported);
			const plan = await resolveIndependentFilterPlan({ card, intensity: 75 });
			expect(create).toHaveBeenCalledTimes(2);
			expect(independent.name).toBe(
				`${card.title} · 独立 ONNX 肤色蒙版 · QCut Metal`
			);
			expect(plan.editorColor?.multiPass?.name).toBe(independent.name);
			expect(independent.nativeEffect?.maskProvider).toBe("qcut-onnx-skin-v1");
			expect(plan.editorColor?.multiPass?.nativeEffect).toEqual(
				independent.nativeEffect
			);
			expect(plan.evidence.maskProvider).toBe("qcut-onnx-skin-v1");
			expect(plan.evidence.verification).toBe("unverified");
		} finally {
			await provider.dispose();
		}
	});
});
