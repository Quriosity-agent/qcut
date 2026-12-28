import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { deflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { artifactName, install, type ModelEntry } from "../model-manager/cache";
import {
	ensureFeature,
	ensureModel,
	listModels,
	packEntries,
} from "../model-manager/manager";
import registry from "../model-manager/registry.json";

function identity({ data }: { data: Buffer }) {
	return {
		bytes: data.length,
		sha256: createHash("sha256").update(data).digest("hex"),
	};
}

function fixture({ cache }: { cache: string }) {
	const model = Buffer.from("synthetic-model");
	const contract = Buffer.from('{"frames":7}');
	const assetName = "synthetic.zip";
	const parts = [Buffer.from("header")];
	function member({ name, data }: { name: string; data: Buffer }): ModelEntry {
		const offset = Buffer.concat(parts).length;
		const compressed = deflateRawSync(data);
		parts.push(compressed, Buffer.from("trailer"));
		return {
			id: name,
			member: "nested/" + name,
			asset: assetName,
			offset,
			compressedBytes: compressed.length,
			...identity({ data }),
		};
	}
	const entries = [
		member({ name: "model.onnx", data: model }),
		member({ name: "contract.json", data: contract }),
	];
	const archive = Buffer.concat(parts);
	const asset = {
		name: assetName,
		tag: "test",
		...identity({ data: archive }),
	};
	const fetchAsset = vi.fn(() => Promise.resolve(Readable.from([archive])));
	const source = { cache, offline: false, fetchAsset };
	const root = path.join(cache, "packs", "synthetic");
	const download = path.join(cache, "downloads", asset.sha256, asset.name);
	return {
		model,
		contract,
		archive,
		download,
		asset,
		request: { root, entries, assets: [asset], source },
	};
}

describe("model registry", () => {
	it("keeps the two effect pose networks separate from the still-photo decoder", () => {
		const entries = packEntries({ feature: "effect-body" });
		expect(entries.map((entry) => artifactName({ entry })).sort()).toEqual([
			"effect-body-coarse-v1.onnx",
			"effect-body-refine-v1.onnx",
		]);
		for (const entry of entries) {
			expect(
				registry.assets.find(({ name }) => name === entry.asset)?.tag
			).toBe("effect-body-v1.0.0");
		}
	});
	it("installs all four effect heads and the camera from the same release", () => {
		const entries = packEntries({ feature: "effect-face" });
		expect(entries.map((entry) => artifactName({ entry })).sort()).toEqual([
			"effect-face-camera-v1.npz",
			"effect-face-partial-120.onnx",
			"effect-face-seed-120.onnx",
			"effect-face-ssd-v1.onnx",
			"effect-face-track-120.onnx",
		]);
		for (const entry of entries) {
			expect(
				registry.assets.find(({ name }) => name === entry.asset)?.tag
			).toBe("effect-face-v1.0.0");
		}
	});

	it("keeps image-mode SSD2 separate from the video sticker model pack", () => {
		const entries = packEntries({ feature: "effect-focus" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-focus-v1.onnx",
		]);
		const [entry] = entries;
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-focus-v1.0.0",
			sha256: entry.sha256,
			bytes: entry.bytes,
		});
	});

	it("does not require the video refinement pack for existing face consumers", () => {
		const entries = packEntries({ feature: "effect-detail" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-detail-v1.onnx",
		]);
		const [entry] = entries;
		expect(packEntries({ feature: "effect-face" })).not.toContainEqual(entry);
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-detail-v1.0.0",
			sha256: entry.sha256,
			bytes: entry.bytes,
		});
	});

	it("isolates private liquify topology from the face detector and learned models", () => {
		const entries = packEntries({ feature: "effect-liquify" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-liquify-v1.bin",
		]);
		const [entry] = entries;
		expect(entry.bytes).toBe(1245 * 3 * 2);
		expect(packEntries({ feature: "effect-face" })).not.toContainEqual(entry);
		expect(listModels().some((model) => model.id === entry.id)).toBe(false);
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-liquify-v1.0.0",
			sha256: entry.sha256,
			bytes: entry.bytes,
		});
	});

	it("pins the 134 residual pairs separately from detectors and published model listings", () => {
		const entries = packEntries({ feature: "effect-mesh" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-mesh-v1.bin",
		]);
		const [entry] = entries;
		expect(entry.bytes).toBe((240 - 106) * 2 * 4);
		expect(packEntries({ feature: "effect-detail" })).not.toContainEqual(entry);
		expect(listModels().some((model) => model.id === entry.id)).toBe(false);
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-mesh-v1.0.0",
			sha256: entry.sha256,
			bytes: entry.bytes,
		});
	});

	it("pins a separate direct release asset for dense fitting", () => {
		const entries = packEntries({ feature: "effect-dense-fitting" });
		expect(entries).toHaveLength(1);
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("dense-fitting-v1.npz");
		expect(entry.member).toBe("");
		expect(packEntries({ feature: "effect-fitting" })).not.toContainEqual(
			entry
		);
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-dense-fitting-v1.0.0",
			bytes: 2820413,
			sha256: entry.sha256,
		});
	});
	it("pins the 66-landmark basis separately from the 68-landmark pack", () => {
		const entries = packEntries({ feature: "effect-expression" });
		expect(entries).toHaveLength(1);
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("effect-expression-v1.npz");
		expect(entry.member).toBe("");
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-expression-v1.0.0",
			bytes: 467916,
			sha256: entry.sha256,
		});
		expect(packEntries({ feature: "effect-fitting" })).not.toContainEqual(
			entry
		);
	});
	it("keeps the expression generator separate from the landmark basis", () => {
		const entries = packEntries({ feature: "effect-baoman" });
		expect(entries).toHaveLength(1);
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("effect-baoman-v1.onnx");
		expect(entry.member).toBe("");
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-baoman-v1.0.0",
			bytes: 1958585,
			sha256: entry.sha256,
		});
		expect(packEntries({ feature: "effect-expression" })).not.toContainEqual(
			entry
		);
	});
	it("shares only the existing style classifier with tracked makeup", () => {
		const entries = packEntries({ feature: "effect-makeup" });
		expect(entries).toHaveLength(1);
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("effect-attribute-age-v1.npz");
		expect(packEntries({ feature: "effect-cartoon" })).toContainEqual(entry);
		expect(packEntries({ feature: "effect-baoman" })).not.toContainEqual(entry);
	});
	it("keeps both cartoon styles and decisions separate from the age generator", () => {
		const cartoon = packEntries({ feature: "effect-cartoon" });
		const aged = packEntries({ feature: "effect-aged" });
		expect(cartoon.map((entry) => artifactName({ entry }))).toEqual([
			"effect-cartoon-v1.onnx",
			"effect-cartoon-f-v1.onnx",
			"effect-attribute-age-v1.npz",
			"effect-attribute-exp-v1.npz",
		]);
		expect(aged.map((entry) => artifactName({ entry }))).toEqual([
			"effect-aged-v1.onnx",
		]);
		for (const entry of [...cartoon, ...aged]) {
			expect(entry.member).toBe("");
			expect(
				registry.assets.find(({ name }) => name === entry.asset)
			).toMatchObject({
				tag: entry.asset.replace(/\.(onnx|npz)$/, ".0.0"),
				bytes: entry.bytes,
				sha256: entry.sha256,
			});
		}
	});
	it("pins a separate v16 portrait graph for full-frame subject tracking", () => {
		const entries = packEntries({ feature: "effect-portrait" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"portrait-v16.onnx",
			"effect-human-parsing-v1.npz",
			"effect-hair-skin-v1.npz",
			"effect-relight-v1.onnx",
			"effect-scene-normal-v1.onnx",
			"effect-normal-v1.onnx",
			"effect-light-depth-v1.onnx",
			"effect-doodle-layout-v1.json",
		]);
		for (const model of entries) {
			expect(
				registry.assets.find(({ name }) => name === model.asset)
			).toMatchObject({ bytes: model.bytes, sha256: model.sha256 });
		}
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("portrait-v16.onnx");
		expect(entry.member).toBe("");
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-portrait-v1.0.0",
			bytes: 516928,
			sha256: entry.sha256,
		});
		expect(packEntries({ feature: "effect-matte" })).not.toContainEqual(entry);
		expect(packEntries({ feature: "filter-scenes" })).not.toContainEqual(entry);
	});
	it("pins the relative depth package without including the source runtime", () => {
		const entries = packEntries({ feature: "effect-depth" });
		expect(entries).toHaveLength(1);
		const [entry] = entries;
		expect(artifactName({ entry })).toBe("effect-depth-v1.npz");
		expect(entry.member).toBe("");
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-depth-v1.0.0",
			bytes: 1106724,
			sha256: entry.sha256,
		});
	});
	it("keeps head mask inference and alignment together", () => {
		const entries = packEntries({ feature: "effect-head" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-head-v1.onnx",
			"effect-head-mean-v1.f32",
		]);
		expect(entries[1].bytes).toBe(106 * 2 * 4);
		for (const entry of entries) {
			expect(
				registry.assets.find(({ name }) => name === entry.asset)?.tag
			).toBe("effect-head-v1.0.0");
			expect(packEntries({ feature: "effect-face" })).not.toContainEqual(entry);
		}
	});
	it("pins the classical face basis as a verified support archive range", () => {
		const entries = packEntries({ feature: "effect-fitting" });
		expect(entries).toEqual([
			{
				"id": "effect-fitting-basis",
				"sha256":
					"6292792dc7c4550efeaadc32125df25bd3b36281e74e5d95a9e147fa3457c4c3",
				"bytes": 525692,
				"asset": "qcut-support.zip",
				"member": "beauty/research/classical-fitting-v1.npz",
				"offset": 14742,
				"compressedBytes": 514367,
			},
		]);
		expect(
			registry.assets.find(({ name }) => name === entries[0].asset)?.tag
		).toBe("converted-models-2026.12.22");
	});
	it("pins the avatar ONNX driver outside the detector pack", () => {
		const entries = packEntries({ feature: "effect-avatar" });
		expect(entries.map((entry) => artifactName({ entry }))).toEqual([
			"effect-avatar-v1.onnx",
		]);
		const [entry] = entries;
		expect(entry.bytes).toBe(3100555);
		expect(packEntries({ feature: "effect-face" })).not.toContainEqual(entry);
		expect(listModels().some((model) => model.id === entry.id)).toBe(true);
		expect(
			registry.assets.find(({ name }) => name === entry.asset)
		).toMatchObject({
			tag: "effect-avatar-v1.0.0",
			sha256: entry.sha256,
			bytes: entry.bytes,
		});
	});

	it("reuses the two-channel video matte without changing the photo pack", () => {
		const entries = packEntries({ feature: "effect-matte" });
		expect(entries).toMatchObject([
			{ id: "onnx-9ae521e617", bytes: 8355515, format: "onnx" },
		]);
		expect(artifactName({ entry: entries[0] })).toBe("model.onnx");
		expect(packEntries({ feature: "filter-scenes" })).not.toContainEqual(
			entries[0]
		);
	});

	it("exposes unique public summaries and pins bounded archive ranges", () => {
		const models = listModels();
		expect(models).toHaveLength(156);
		expect(new Set(models.map(({ id }) => id)).size).toBe(models.length);
		expect(models.filter(({ format }) => format === "onnx")).toHaveLength(106);
		expect(models.filter(({ format }) => format === "pt")).toHaveLength(39);
		expect(models.filter(({ format }) => format === "pt2")).toHaveLength(11);
		for (const model of models) {
			expect(model).not.toHaveProperty("member");
			expect(model.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
		const assets = new Map(registry.assets.map((item) => [item.name, item]));
		expect(assets.size).toBe(39);
		expect(assets.size).toBe(registry.assets.length);
		for (const entry of [...registry.models, ...registry.support]) {
			const asset = assets.get(entry.asset);
			expect(asset).toBeDefined();
			if (entry.member) {
				expect(entry.offset).toBeGreaterThan(0);
				expect(entry.compressedBytes).toBeGreaterThan(0);
				expect(
					(entry.offset ?? 0) + (entry.compressedBytes ?? 0)
				).toBeLessThanOrEqual(asset?.bytes ?? 0);
			} else {
				expect(asset).toMatchObject({
					bytes: entry.bytes,
					sha256: entry.sha256,
				});
			}
		}
	});

	it("selects the seven-frame contract, both filter orientations, and all portable skeleton sizes", () => {
		const scenes = packEntries({ feature: "filter-scenes" });
		expect(scenes.map((entry) => artifactName({ entry }))).toEqual([
			"portrait-v15.onnx",
			"skyseg.onnx",
			"portrait-v15-fc.f32",
		]);
		expect(scenes[2]).toMatchObject({
			id: "filter-scenes-presence",
			bytes: 1032,
			sha256:
				"e1bf9cc72ef2adfe3559625da8875e48ac8e1fae90b62485fb00562f3dca04ce",
		});
		const shot = packEntries({ feature: "shot-split" });
		expect(shot.map(({ id }) => id)).toEqual([
			"onnx-6cb814bb30",
			"shot-contract",
		]);
		expect(shot.map((entry) => artifactName({ entry }))).toEqual([
			"model.onnx",
			"contract.json",
		]);
		const filters = packEntries({ feature: "filter-v50" });
		expect(filters.map((entry) => artifactName({ entry })).sort()).toEqual([
			"v50-128x224.onnx",
			"v50-224x128.onnx",
		]);
		const names = new Set(["body-refine-192x144-fp64.onnx"]);
		for (let size = 32; size <= 224; size += 16) {
			names.add(`body-coarse-${size}x224-fp64.onnx`);
			names.add(`body-coarse-224x${size}-fp64.onnx`);
		}
		const body = packEntries({ feature: "body-photo" });
		expect(body).toHaveLength(26);
		expect(new Set(body.map((entry) => artifactName({ entry })))).toEqual(
			names
		);
	});
});

describe("model installation", () => {
	let cache: string;
	beforeEach(async () => {
		cache = await fs.mkdtemp(path.join(tmpdir(), "qcut-model-cache-"));
	});
	afterEach(async () => {
		await fs.rm(cache, { recursive: true, force: true });
	});

	it("inflates only the pinned ranges and serves verified files without the source archive", async () => {
		const { request, model, contract, download } = fixture({ cache });
		const { root, source } = request;
		expect(await install(request)).toEqual({ root, cached: false });
		expect((await fs.readdir(root)).sort()).toEqual([
			"contract.json",
			"model.onnx",
		]);
		expect(await fs.readFile(path.join(root, "model.onnx"))).toEqual(model);
		expect(await fs.readFile(path.join(root, "contract.json"))).toEqual(
			contract
		);
		await fs.rm(download);
		expect(
			await install({ ...request, source: { ...source, offline: true } })
		).toEqual({ root, cached: true });
		expect(source.fetchAsset).toHaveBeenCalledOnce();
	});

	it("repairs same-length corruption offline from cache and refetches a damaged archive", async () => {
		const { request, model, download, archive } = fixture({ cache });
		const file = path.join(request.root, "model.onnx");
		await install(request);
		await fs.writeFile(file, Buffer.alloc(model.length));
		const { source } = request;
		const offline = { ...request, source: { ...source, offline: true } };
		expect((await install(offline)).cached).toBe(false);
		expect(await fs.readFile(file)).toEqual(model);
		await fs.rm(file);
		await fs.writeFile(download, Buffer.alloc(archive.length));
		await expect(install(offline)).rejects.toThrow("Offline");
		expect(source.fetchAsset).toHaveBeenCalledOnce();
		await install(request);
		expect(source.fetchAsset).toHaveBeenCalledTimes(2);
		expect(await fs.readFile(file)).toEqual(model);
		expect(await fs.readFile(download)).toEqual(archive);
	});

	it("coalesces concurrent installs of one pack and shared downloads across roots", async () => {
		const { request, model } = fixture({ cache });
		const other = { ...request, root: path.join(cache, "packs", "other") };
		await Promise.all([install(request), install(request), install(other)]);
		expect(request.source.fetchAsset).toHaveBeenCalledOnce();
		const files = await Promise.all(
			[request, other].map(({ root }) =>
				fs.readFile(path.join(root, "model.onnx"))
			)
		);
		expect(files).toEqual([model, model]);
		expect((await fs.readdir(path.dirname(request.root))).sort()).toEqual([
			"other",
			"synthetic",
		]);
	});

	it("uses a direct asset from the offline release folder without fetching it", async () => {
		const { request, model } = fixture({ cache });
		const asset = {
			name: "direct.onnx",
			tag: "test",
			...identity({ data: model }),
		};
		const archives = path.join(cache, "local");
		await fs.mkdir(path.join(archives, asset.tag), { recursive: true });
		await fs.writeFile(path.join(archives, asset.tag, asset.name), model);
		const entry = {
			id: "direct",
			asset: asset.name,
			member: "",
			...identity({ data: model }),
		};
		const source = { ...request.source, offline: true, archives };
		const { root } = await install({
			root: request.root,
			entries: [entry],
			assets: [asset],
			source,
		});
		expect(await fs.readFile(path.join(root, asset.name))).toEqual(model);
		expect(source.fetchAsset).not.toHaveBeenCalled();
	});

	it("cleans staging after a bad download and allows a fresh retry", async () => {
		const { request, archive, download } = fixture({ cache });
		request.source.fetchAsset.mockResolvedValueOnce(
			Readable.from([Buffer.alloc(archive.length)])
		);
		await expect(install(request)).rejects.toThrow("SHA-256");
		expect(await fs.readdir(path.dirname(download))).toEqual([]);
		expect(await fs.readdir(path.dirname(request.root))).toEqual([]);
		expect((await install(request)).cached).toBe(false);
		expect(request.source.fetchAsset).toHaveBeenCalledTimes(2);
	});

	it("preserves the previous install and cleans staged siblings if a member fails verification", async () => {
		const { request, model } = fixture({ cache });
		await install(request);
		const { root, entries } = request;
		const bad = { ...entries[1], sha256: "0".repeat(64) };
		await expect(
			install({ ...request, entries: [entries[0], bad] })
		).rejects.toThrow("SHA-256");
		expect(await fs.readdir(path.dirname(root))).toEqual(["synthetic"]);
		expect(await fs.readFile(path.join(root, "model.onnx"))).toEqual(model);
		expect((await install(request)).cached).toBe(true);
	});

	it("rejects colliding output names before fetching", async () => {
		const { request } = fixture({ cache });
		const entry = request.entries[0];
		const entries = [
			entry,
			{ ...entry, id: "alias", member: "other/model.onnx" },
		];
		await expect(install({ ...request, entries })).rejects.toThrow("duplicate");
		expect(request.source.fetchAsset).not.toHaveBeenCalled();
	});

	it("honors explicit offline mode and QCUT_MODEL_OFFLINE even with offline set to false", async () => {
		const { request } = fixture({ cache });
		const { fetchAsset } = request.source;
		const environment = { QCUT_MODEL_CACHE: cache };
		await expect(
			ensureModel({
				id: "onnx-6cb814bb30",
				offline: true,
				environment,
				fetchAsset,
			})
		).rejects.toThrow("Offline");
		await expect(
			ensureFeature({
				feature: "filter-v50",
				offline: false,
				environment: { ...environment, QCUT_MODEL_OFFLINE: "1" },
				fetchAsset,
			})
		).rejects.toThrow("Offline");
		expect(fetchAsset).not.toHaveBeenCalled();
	});

	it("never downloads or changes disk contents when checking installation", async () => {
		const { request } = fixture({ cache });
		await expect(install({ ...request, checkOnly: true })).rejects.toThrow(
			"missing or damaged"
		);
		expect(await fs.readdir(cache)).toEqual([]);
		expect(request.source.fetchAsset).not.toHaveBeenCalled();
		await install(request);
		expect((await install({ ...request, checkOnly: true })).cached).toBe(true);
		expect(request.source.fetchAsset).toHaveBeenCalledTimes(1);
	});

	it.each([
		"checkout",
		"worktree",
		"alias",
	])("blocks an uncreated cache inside a Git %s before any download", async (kind) => {
		const repo = path.join(cache, "repo");
		const build = path.join(repo, "dist", "electron");
		await fs.mkdir(build, { recursive: true });
		const marker = path.join(repo, ".git");
		if (kind === "worktree")
			await fs.writeFile(marker, "gitdir: ../main/.git/worktrees/test");
		else await fs.mkdir(marker);
		const alias = path.join(cache, "link");
		if (kind === "alias") await fs.symlink(build, alias, "junction");
		const destination = path.join(
			kind === "alias" ? alias : build,
			"missing",
			"models"
		);
		const { request } = fixture({ cache: destination });
		await expect(install(request)).rejects.toThrow("outside Git worktrees");
		expect(request.source.fetchAsset).not.toHaveBeenCalled();
		expect(await fs.readdir(build)).toEqual([]);
	});

	it("rejects a nested repository under the download directory", async () => {
		const { request } = fixture({ cache });
		const downloads = path.join(cache, "downloads");
		await fs.mkdir(path.join(downloads, ".git"), { recursive: true });
		await expect(install(request)).rejects.toThrow("outside Git worktrees");
		expect(request.source.fetchAsset).not.toHaveBeenCalled();
		expect(await fs.readdir(downloads)).toEqual([".git"]);
	});

	it("rejects a linked pack directory before writing", async () => {
		const { request } = fixture({ cache });
		const target = path.join(cache, "other");
		await fs.mkdir(target);
		await fs.symlink(target, path.dirname(request.root), "junction");
		await expect(install(request)).rejects.toThrow("regular directory");
		expect(await fs.readdir(target)).toEqual([]);
		expect(request.source.fetchAsset).not.toHaveBeenCalled();
	});

	it("rejects unknown IDs and relative storage overrides before I/O", async () => {
		const { request } = fixture({ cache });
		const { fetchAsset } = request.source;
		await expect(
			ensureModel({
				id: "../unknown",
				environment: { QCUT_MODEL_CACHE: cache },
				fetchAsset,
			})
		).rejects.toThrow("Unknown model ID");
		await expect(
			ensureModel({
				id: "onnx-6cb814bb30",
				environment: {
					QCUT_MODEL_CACHE: cache,
					QCUT_MODEL_ARCHIVES: "relative",
				},
				fetchAsset,
			})
		).rejects.toThrow("must be absolute");
		expect(fetchAsset).not.toHaveBeenCalled();
		expect(await fs.readdir(cache)).toEqual([]);
	});
});
