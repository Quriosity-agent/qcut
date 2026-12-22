// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JianyingFilterCatalogCard } from "../../electron/jianying-filter/jianying-filter-catalog-export.js";
import { QCUT_FOG_RESOURCE } from "../../electron/qcut-independent-filter/contract.js";
import { HYBRID_DUAL_PROFILES } from "../../electron/qcut-independent-filter/graph-profiles-dual.js";
import { supportsIndependentSkin } from "../../electron/qcut-independent-filter/skin-profile.js";
import {
	SOFT_GLOW_RESOURCE,
	SOFT_GLOW_VERSION,
} from "../../electron/qcut-independent-filter/soft-glow-contract.js";
import { summarizeFilterBacklog } from "../audit-independent-filter-backlog.js";

const glow: JianyingFilterCatalogCard = {
	resourceId: SOFT_GLOW_RESOURCE,
	version: SOFT_GLOW_VERSION,
	title: "Soft glow",
	implementation: "shader",
	categories: [],
	lutCount: 0,
	cacheStatus: "cached",
	available: true,
	verification: "unverified",
};

function dual({
	independent,
}: {
	independent: boolean;
}): JianyingFilterCatalogCard {
	const { resourceId, version, title } = HYBRID_DUAL_PROFILES.find(
		(profile) => supportsIndependentSkin(profile) === independent
	)!;
	return {
		...glow,
		resourceId,
		version,
		title,
		implementation: "dual-lut",
		lutCount: 2,
		requirements: ["skin_seg"],
	};
}

describe("independent filter migration accounting", () => {
	beforeEach(() => {
		vi.stubEnv("QCUT_FILTER_V50_ROOT", undefined);
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it.each([
		"jianying-local-skin-v1",
		"qcut-onnx-skin-v1",
		"qcut-coreml-skin-v1",
	] as const)("keeps the full independent gap separate from Metal with %s", (maskProvider) => {
		const legacy = dual({ independent: false });
		const cards: JianyingFilterCatalogCard[] = [
			glow,
			dual({ independent: true }),
			legacy,
			{ ...glow, resourceId: "111", cacheStatus: "partial", available: false },
			{ ...glow, resourceId: "222", cacheStatus: "uncached", available: false },
		];
		const { summary, remaining, independentRemaining } = summarizeFilterBacklog(
			{
				catalog: { cards, count: cards.length },
				maskProvider,
			}
		);
		const hybrid = maskProvider === "jianying-local-skin-v1";
		expect(summary).toMatchObject({
			catalogCount: 5,
			configuredMaskProvider: maskProvider,
			independentMaskProvider: hybrid ? "qcut-onnx-skin-v1" : maskProvider,
			catalogByCache: { cached: 3, partial: 1, uncached: 1 },
			metalCatalogCount: hybrid ? 2 : 1,
			hybridCount: hybrid ? 2 : 0,
			onnxSkinCount: hybrid ? 0 : 1,
			otherRendererCount: 1,
			remainingCount: hybrid ? 3 : 4,
			independentCatalogCount: 2,
			independentRemainingCount: 3,
			independentRemainingByCache: { cached: 1, partial: 1, uncached: 1 },
			independentRemainingByImplementation: { "dual-lut": 1, shader: 2 },
		});
		expect(remaining).toContain(glow);
		expect(independentRemaining).toEqual([legacy, ...cards.slice(3)]);
	});

	it("excludes synthetic Fog from empty and version-mismatched snapshots", () => {
		for (const cards of [[], [{ ...glow, resourceId: QCUT_FOG_RESOURCE }]]) {
			const { summary } = summarizeFilterBacklog({
				catalog: { cards, count: cards.length },
				maskProvider: "jianying-local-skin-v1",
			});
			expect(summary.metalCatalogCount).toBe(0);
			expect(summary.independentCatalogCount).toBe(0);
			expect(summary.independentRemainingCount).toBe(cards.length);
		}
	});
});
