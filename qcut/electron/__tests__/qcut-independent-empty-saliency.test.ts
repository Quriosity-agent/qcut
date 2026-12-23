// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { localFlowerProfiles } from "../qcut-independent-filter/graph-profiles-dual-flowers.js";
describe("empty saliency compatibility", () => {
	it("requires explicit startup configuration", () => {
		for (const value of [undefined, "", "0", "true"])
			expect(
				localFlowerProfiles({
					environment: { QCUT_FILTER_EMPTY_SALIENCY: value },
				})
			).toEqual([]);
		const profiles = localFlowerProfiles({
			environment: { QCUT_FILTER_EMPTY_SALIENCY: "1" },
		});
		expect(profiles.map(({ title }) => title)).toEqual(["春日樱", "鲜花增色"]);
		for (const p of profiles) {
			expect(p.dualLut).toMatchObject({
				emptySaliency: true,
				format: "tiled",
				backgroundPath: "image/bgFilter.png",
				skinPath: "image/skinFilter.png",
			});
			expect(p.assetHash).toMatch(/^[0-9a-f]{64}$/);
			expect(p.controlHash).toMatch(/^[0-9a-f]{64}$/);
		}
	});
	it("requires Core ML and rejects independent CPU and native skin masks", async () => {
		vi.stubEnv("QCUT_FILTER_EMPTY_SALIENCY", "1");
		vi.resetModules();
		try {
			const { skinProfileProvider } = await import(
				"../qcut-independent-filter/skin-profile.js"
			);
			const profiles = localFlowerProfiles();
			expect(profiles).toHaveLength(2);
			for (const profile of profiles) {
				expect(
					skinProfileProvider({
						...profile,
						maskProvider: "qcut-coreml-skin-v1",
					})
				).toBe("qcut-coreml-skin-v1");
				expect(
					skinProfileProvider({
						...profile,
						maskProvider: "jianying-local-skin-v1",
					})
				).toBeUndefined();
				expect(
					skinProfileProvider({ ...profile, maskProvider: "qcut-onnx-skin-v1" })
				).toBeUndefined();
				expect(
					skinProfileProvider({
						...profile,
						version: "unknown",
						maskProvider: "qcut-coreml-skin-v1",
					})
				).toBeUndefined();
			}
		} finally {
			vi.unstubAllEnvs();
			vi.resetModules();
		}
	});
});
