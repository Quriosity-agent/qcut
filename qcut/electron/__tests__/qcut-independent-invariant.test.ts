// @vitest-environment node
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as graphData from "../qcut-independent-filter/graph-data.js";
import {
	encodeIndependentGraph,
	hashIndependentGraphAssets,
	supportsIndependentGraph,
} from "../qcut-independent-filter/graph-data.js";
import { INDEPENDENT_INVARIANT_PROFILES } from "../qcut-independent-filter/graph-profiles-invariant.js";
import {
	listIndependentFilters,
	selectIndependentCatalog,
} from "../qcut-independent-filter/lut-catalog.js";
import type { JianyingFilterCatalogCard } from "../jianying-filter/jianying-filter-catalog-export.js";

function invariantCard({
	index = 0,
}: {
	index?: number;
} = {}): JianyingFilterCatalogCard {
	return {
		...INDEPENDENT_INVARIANT_PROFILES[index],
		available: true,
		cacheStatus: "cached",
		categories: [],
		implementation: "dual-lut",
		verification: "verified",
		lutCount: 2,
		requirements: ["blit", "skin_seg"],
	};
}

describe("mask-invariant graph admission", () => {
	it("rediscovers verified paper textures without SDK metadata or a skin model", async () => {
		const resourceId = "7239235794744003851";
		const exporter = vi.fn(async () => ({ count: 0, cards: [] }));
		const resolve = vi
			.spyOn(graphData, "independentGraphPackageRoot")
			.mockImplementation(async ({ profile }) => {
				if (profile.resourceId !== resourceId) throw new Error("not cached");
				return "club";
			});
		try {
			vi.stubEnv("QCUT_FILTER_SKIN_BACKEND", "jianying-local");
			vi.stubEnv("QCUT_JIANYING_FILTER_CACHE_ROOT", "first");
			const first = await listIndependentFilters({ exporter, refresh: true });
			const club = first.cards.find((card) => card.resourceId === resourceId)!;
			expect(club).toMatchObject({
				independentKind: "paper-soft-light",
				lutCount: 2,
			});
			expect(club.maskProvider).toBeUndefined();
			resolve.mockRejectedValue(new Error("changed texture"));
			vi.stubEnv("QCUT_JIANYING_FILTER_CACHE_ROOT", "second");
			const changed = await listIndependentFilters({ exporter });
			expect(changed.cards.some((card) => card.resourceId === resourceId)).toBe(
				false
			);
			resolve.mockClear().mockResolvedValue("club");
			const blocked = await listIndependentFilters({
				refresh: true,
				exporter: async () => ({
					count: 1,
					cards: [{ ...club, available: false }],
				}),
			});
			expect(blocked.cards.some((card) => card.resourceId === resourceId)).toBe(
				false
			);
			expect(
				resolve.mock.calls.some(
					([{ profile }]) => profile.resourceId === resourceId
				)
			).toBe(false);
		} finally {
			resolve.mockRestore();
			vi.unstubAllEnvs();
		}
	});
	it("admits only audited identities, without inheriting parity claims", () => {
		const cards = INDEPENDENT_INVARIANT_PROFILES.map((_, index) =>
			invariantCard({ index })
		);
		expect(cards.map(({ title }) => title).sort()).toEqual(
			[
				"月辉",
				"侘寂灰",
				"小麦肌",
				"蜜桃肌",
				"风铃II",
				"俱乐部",
				"模糊氛围",
				"旧时代I",
			].sort()
		);
		expect(cards.every((card) => supportsIndependentGraph({ card }))).toBe(
			true
		);
		const catalog = selectIndependentCatalog({
			catalog: { count: cards.length, cards },
		});
		for (const card of cards) {
			expect(
				catalog.cards.find(
					(candidate) => candidate.resourceId === card.resourceId
				)?.verification
			).toBe("unverified");
		}
	});
	it("does not use equal LUT names as proof of equal mix weights or topology", () => {
		const card = invariantCard();
		for (const changed of [
			{
				...card,
				resourceId: "7617814057051016484",
				version: "0".repeat(32),
			},
			{
				...card,
				resourceId: "7503403496117521690",
				version: "215ef7f95fec78bf8ae7a287704ec22a",
			},
			{ ...card, version: "0".repeat(32) },
			{ ...card, requirements: ["skin_seg", "matting"] },
			{ ...card, sdkModel: "new-model" },
			{ ...card, available: false },
		])
			expect(supportsIndependentGraph({ card: changed })).toBe(false);
	});
	it("requires both LUTs and the pinned Club paper texture", async () => {
		const profile = INDEPENDENT_INVARIANT_PROFILES.find(
			(p) => p.kind === "paper-soft-light"
		)!;
		expect(profile).toMatchObject({
			resourceId: "7239235794744003851",
			version: "00287143258a0513b431070bd20ac371",
		});
		const root = await mkdtemp(join(tmpdir(), "qcut-paper-"));
		try {
			const directory = join(root, "AmazingFeature", "image");
			await mkdir(directory, { recursive: true });
			const paper = join(directory, "paper.png");
			await Promise.all(
				["filter_bg.png", "filter_skin.png"].map((file) =>
					writeFile(join(directory, file), "synthetic")
				)
			);
			await expect(
				hashIndependentGraphAssets({ root, profile })
			).rejects.toThrow();
			await writeFile(paper, "first");
			const before = await hashIndependentGraphAssets({ root, profile });
			await writeFile(paper, "second");
			expect(await hashIndependentGraphAssets({ root, profile })).not.toBe(
				before
			);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
		const cube = { size: 64, values: new Float32Array(64 ** 3 * 3) };
		const overlay = {
			width: 800,
			height: 800,
			rgba: new Uint8Array(800 ** 2 * 4),
		};
		const graph = { profile, cube, overlay };
		const encoded = encodeIndependentGraph({ graph });
		expect(encoded.readUInt32LE(0)).toBe(14);
		expect(encoded.subarray(24 + 64 ** 3 * 16)).toHaveLength(
			overlay.rgba.length
		);
		for (const invalid of [
			{ ...graph, overlay: undefined },
			{ ...graph, overlay: { ...overlay, width: 799 } },
			{ ...graph, profile: { ...profile, alphaWeighted: true } },
			{ ...graph, profile: { ...profile, maskInvariant: "vf" as const } },
			{ ...graph, cube: { ...cube, size: 32 } },
		])
			expect(() => encodeIndependentGraph({ graph: invalid })).toThrow("paper");
	});
	it.each([
		"vf",
		"tiled",
	] as const)("fingerprints both %s LUTs, including the unused skin table", async (maskInvariant) => {
		const root = await mkdtemp(join(tmpdir(), "qcut-invariant-"));
		try {
			const directory = join(
				root,
				"AmazingFeature",
				maskInvariant === "vf" ? "texture" : "image"
			);
			await mkdir(directory, { recursive: true });
			const extension = maskInvariant === "vf" ? "3dl.vf" : "png";
			await writeFile(
				join(directory, `filter_bg.${extension}`),
				"synthetic-same"
			);
			await writeFile(
				join(directory, `filter_skin.${extension}`),
				"synthetic-same"
			);
			const options = {
				root,
				profile: { ...INDEPENDENT_INVARIANT_PROFILES[0], maskInvariant },
			};
			const before = await hashIndependentGraphAssets(options);
			await writeFile(
				join(directory, `filter_skin.${extension}`),
				"synthetic-different"
			);
			expect(await hashIndependentGraphAssets(options)).not.toBe(before);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});
});
