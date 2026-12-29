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

describe("Private font release authorization", () => {
	const fonts = {
		...repo,
		id: 1515978208,
		full_name: "Quriosity-agent/qcut-fonts",
	};

	it("looks up the pinned font repository, independently of model access", async () => {
		const query = vi
			.fn()
			.mockResolvedValueOnce(fonts)
			.mockResolvedValueOnce(release);
		expect(await authorizedAssetId({ asset, query, source: "fonts" })).toBe(
			row.id
		);
		expect(query.mock.calls.map(([request]) => request.endpoint)).toEqual([
			"repos/Quriosity-agent/qcut-fonts",
			"repos/Quriosity-agent/qcut-fonts/releases/tags/test",
		]);
	});

	it.each([
		repo,
		{ ...fonts, id: repo.id },
		{ ...fonts, full_name: repo.full_name },
		{ ...fonts, visibility: "public" },
		{ ...fonts, private: false },
		{ ...fonts, fork: true },
		{ ...fonts, permissions: { pull: false } },
	])("refuses a different or inaccessible source before release lookup", async (metadata) => {
		const query = vi.fn().mockResolvedValueOnce(metadata);
		await expect(
			authorizedAssetId({ asset, query, source: "fonts" })
		).rejects.toThrow("Font repository");
		expect(query).toHaveBeenCalledTimes(1);
	});

	it("rejects metadata that would substitute another font pack", async () => {
		const query = vi
			.fn()
			.mockResolvedValueOnce(fonts)
			.mockResolvedValueOnce({
				...release,
				assets: [{ ...row, digest: null }],
			});
		await expect(
			authorizedAssetId({ asset, query, source: "fonts" })
		).rejects.toThrow("Font release asset");
	});
});
