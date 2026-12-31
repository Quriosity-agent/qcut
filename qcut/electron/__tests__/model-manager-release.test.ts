import { describe, expect, it, vi } from "vitest";
import {
	accessFailure,
	authorizedAssetId,
	downloadArguments,
	ModelAccessError,
} from "../model-manager/release";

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

describe("Private sticker release authorization", () => {
	const stickers = {
		...repo,
		id: 1517622628,
		full_name: "Quriosity-agent/qcut-stickers",
	};

	it("looks up the pinned sticker repository, independently of the others", async () => {
		const query = vi
			.fn()
			.mockResolvedValueOnce(stickers)
			.mockResolvedValueOnce(release);
		expect(await authorizedAssetId({ asset, query, source: "stickers" })).toBe(
			row.id
		);
		expect(query.mock.calls.map(([request]) => request.endpoint)).toEqual([
			"repos/Quriosity-agent/qcut-stickers",
			"repos/Quriosity-agent/qcut-stickers/releases/tags/test",
		]);
	});

	const denied = new ModelAccessError("Access denied", { failure: "denied" });
	const releaseDenied = () =>
		vi.fn().mockResolvedValueOnce(stickers).mockRejectedValueOnce(denied);

	it("reports a missing release only after confirming continued repository access", async () => {
		const query = releaseDenied().mockResolvedValueOnce(stickers);
		const { signal } = new AbortController();
		await expect(
			authorizedAssetId({ asset, query, source: "stickers", signal })
		).rejects.toMatchObject({ failure: "release-missing" });
		const endpoint = "repos/" + stickers.full_name;
		expect(query.mock.calls).toEqual([
			[{ endpoint, signal }],
			[{ endpoint: endpoint + "/releases/tags/test", signal }],
			[{ endpoint, signal }],
		]);
	});

	it.each([
		"denied",
		"signed-out",
		"offline",
	] as const)("propagates %s from the repository recheck", async (failure) => {
		const error = new ModelAccessError("Access unavailable", { failure });
		const query = releaseDenied().mockRejectedValueOnce(error);
		await expect(
			authorizedAssetId({ asset, query, source: "stickers" })
		).rejects.toBe(error);
		expect(query).toHaveBeenCalledTimes(3);
	});

	it.each([
		{ permissions: { pull: false } },
		{ id: repo.id },
	])("denies access when the rechecked repository changes %j", async (override) => {
		const query = releaseDenied().mockResolvedValueOnce({
			...stickers,
			...override,
		});
		await expect(
			authorizedAssetId({ asset, query, source: "stickers" })
		).rejects.toMatchObject({ failure: "denied" });
		expect(query).toHaveBeenCalledTimes(3);
	});

	it("does not recheck an offline release lookup", async () => {
		const error = new ModelAccessError("Offline", { failure: "offline" });
		const query = vi
			.fn()
			.mockResolvedValueOnce(stickers)
			.mockRejectedValueOnce(error);
		await expect(
			authorizedAssetId({ asset, query, source: "stickers" })
		).rejects.toBe(error);
		expect(query).toHaveBeenCalledTimes(2);
	});

	it("honors cancellation during a repository recheck", async () => {
		const controller = new AbortController();
		const query = releaseDenied().mockImplementationOnce(async () => {
			controller.abort();
			return stickers;
		});
		await expect(
			authorizedAssetId({
				asset,
				query,
				source: "stickers",
				signal: controller.signal,
			})
		).rejects.toMatchObject({ name: "AbortError" });
	});

	it.each([
		repo,
		{ ...stickers, id: repo.id },
		{ ...stickers, full_name: repo.full_name },
		{ ...stickers, visibility: "public" },
		{ ...stickers, private: false },
		{ ...stickers, fork: true },
		{ ...stickers, permissions: { pull: false } },
	])("refuses a different or inaccessible source before release lookup", async (metadata) => {
		const query = vi.fn().mockResolvedValueOnce(metadata);
		await expect(
			authorizedAssetId({ asset, query, source: "stickers" })
		).rejects.toThrow("Sticker repository");
		expect(query).toHaveBeenCalledTimes(1);
	});
});

describe("Private release access failures", () => {
	it.each([
		["cli-missing", { code: "ENOENT" }],
		["signed-out", { code: 4, stderr: "" }],
		["signed-out", { code: 1, stderr: "gh: Bad credentials (HTTP 401)" }],
		["denied", { code: 1, stderr: "gh: Not Found (HTTP 404)" }],
		["denied", { code: 1, stderr: "gh: Resource protected (HTTP 403)" }],
		["offline", { code: 1, stderr: "error connecting to api.github.com" }],
		["offline", { killed: true, signal: "SIGTERM" }],
		["unknown", { code: 1, stderr: "gh: API rate limit exceeded (HTTP 403)" }],
		["unknown", { code: 1, stderr: "gh: Server Error (HTTP 502)" }],
		["unknown", new Error("Unexpected end of JSON input")],
		["unknown", undefined],
	])("reports %s for %j", (failure, error) => {
		expect(accessFailure({ error })).toBe(failure);
	});
});

describe("Private release download request", () => {
	const request = { asset, id: 33, source: "stickers" } as const;
	const address = "repos/Quriosity-agent/qcut-stickers/releases/assets/33";

	it("asks for the whole asset by default", () => {
		expect(downloadArguments(request)).toEqual([
			"api",
			"--hostname",
			"github.com",
			"-H",
			"Accept: application/octet-stream",
			address,
		]);
	});

	it("asks for exactly the bytes of a range", () => {
		expect(
			downloadArguments({ ...request, range: { start: 2, bytes: 6 } })
		).toEqual([
			"api",
			"--hostname",
			"github.com",
			"-H",
			"Accept: application/octet-stream",
			"-H",
			"Range: bytes=2-7",
			address,
		]);
	});

	it.each([
		{ start: -1, bytes: 2 },
		{ start: 0, bytes: 0 },
		{ start: 1.5, bytes: 2 },
		{ start: 0, bytes: Number.NaN },
		{ start: 3, bytes: 6 },
	])("refuses the range %j outside the pinned asset", (range) => {
		expect(() => downloadArguments({ ...request, range })).toThrow(
			"Invalid release asset range"
		);
	});
});
