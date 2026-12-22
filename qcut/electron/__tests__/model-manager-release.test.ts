import { describe, expect, it, vi } from "vitest";
import { authorizedAssetId } from "../model-manager/release";

const asset = {
	tag: "test",
	name: "sample.zip",
	bytes: 8,
	sha256: "a".repeat(64),
};
const repo = {
	id: 1506587152,
	full_name: "Quriosity-agent/qcut-models",
	private: true,
	visibility: "private",
	fork: false,
	permissions: { pull: true },
};
const row = {
	name: asset.name,
	size: asset.bytes,
	state: "uploaded",
	id: 33,
	digest: "sha256:" + asset.sha256,
};
const release = { tag_name: asset.tag, draft: false, assets: [row] };
describe("Private model release authorization", () => {
	it("accepts only the pinned asset of the exact private repository", async () => {
		const query = vi
			.fn()
			.mockResolvedValueOnce(repo)
			.mockResolvedValueOnce(release);
		expect(await authorizedAssetId({ asset, query })).toBe(33);
		expect(query.mock.calls).toEqual([
			[{ endpoint: "repos/Quriosity-agent/qcut-models" }],
			[{ endpoint: "repos/Quriosity-agent/qcut-models/releases/tags/test" }],
		]);
	});
	it.each([
		{ private: false },
		{ visibility: "public" },
		{ id: 1 },
		{ fork: true },
		{ full_name: "another/project" },
		{ permissions: { pull: false } },
		{ permissions: null },
	])("stops before looking up any assets for %j", async (override) => {
		const query = vi.fn().mockResolvedValue({ ...repo, ...override });
		await expect(authorizedAssetId({ asset, query })).rejects.toThrow(
			"read permission"
		);
		expect(query).toHaveBeenCalledTimes(1);
	});
	it.each([
		{ tag_name: "other" },
		{ draft: true },
		{ assets: [] },
		{ assets: [row, row] },
		{ assets: [{ ...row, id: -2 }] },
		{ assets: [{ ...row, size: 0 }] },
		{ assets: [{ ...row, digest: null }] },
		{ assets: [{ ...row, state: "open" }] },
		{ assets: [{ ...row, digest: "sha256:" + "b".repeat(64) }] },
	])("rejects unapproved release metadata %j", async (override) => {
		const query = vi
			.fn()
			.mockResolvedValueOnce(repo)
			.mockResolvedValueOnce({ ...release, ...override });
		await expect(authorizedAssetId({ asset, query })).rejects.toThrow(
			"Model release"
		);
	});
});
