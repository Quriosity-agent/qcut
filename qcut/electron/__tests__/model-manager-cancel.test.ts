// @vitest-environment node
import { createHash } from "node:crypto";
import {
	mkdtemp,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { install, sourceFile } from "../model-manager/cache";
import { ensureFeature, packEntries } from "../model-manager/manager";
import { authorizedAssetId, type ReleaseAsset } from "../model-manager/release";

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return { ...fs, rename: vi.fn(fs.rename) };
});

const data = Buffer.from("synthetic download");
const asset = {
	name: "fake.bin",
	tag: "test",
	sha256: createHash("sha256").update(data).digest("hex"),
	bytes: data.length,
};
let cache: string;
beforeEach(async () => {
	cache = await mkdtemp(path.join(tmpdir(), "model-cancel-"));
});
afterEach(async () => {
	vi.restoreAllMocks();
	await rm(cache, { recursive: true, force: true });
});

function fixture() {
	const stream = new PassThrough();
	const fetchAsset = vi.fn(async (): Promise<Readable> => stream);
	const source = { cache, offline: false, fetchAsset };
	const root = path.join(cache, "packs", "demo");
	const entries = [{ ...asset, id: "demo", asset: asset.name, member: "" }];
	return {
		stream,
		source,
		request: { root, entries, assets: [asset], source },
	};
}

describe("cancelling managed filter setup", () => {
	it("stops between private repository and release metadata requests", async () => {
		const controller = new AbortController();
		const query = vi.fn(async ({ signal }: { signal?: AbortSignal }) => {
			expect(signal).toBe(controller.signal);
			controller.abort();
			return {};
		});
		await expect(
			authorizedAssetId({ asset, query, signal: controller.signal })
		).rejects.toBe(controller.signal.reason);
		expect(query).toHaveBeenCalledOnce();
	});

	it("stops all scene streams and clears partial files before rejecting", async () => {
		const controller = new AbortController();
		const downloads: Array<{ signal?: AbortSignal; stream: PassThrough }> = [];
		const fetchAsset = async ({
			signal,
		}: {
			asset: ReleaseAsset;
			signal?: AbortSignal;
		}) => {
			const stream = new PassThrough();
			stream.write("partial");
			downloads.push({ signal, stream });
			return stream;
		};
		const setup = ensureFeature({
			feature: "filter-scenes",
			environment: { QCUT_MODEL_CACHE: cache },
			fetchAsset,
			signal: controller.signal,
		});
		await vi.waitFor(
			() => {
				expect(downloads).toHaveLength(
					packEntries({ feature: "filter-scenes" }).length
				);
				for (const { stream } of downloads)
					expect(stream.readableFlowing).toBe(true);
			},
			{ timeout: 3000 }
		);
		controller.abort();
		await expect(setup).rejects.toBe(controller.signal.reason);
		for (const { signal, stream } of downloads) {
			expect(signal?.aborted).toBe(true);
			expect(stream.destroyed).toBe(true);
		}
		const files = await readdir(cache, {
			recursive: true,
			withFileTypes: true,
		});
		expect(
			files.some(
				(entry) =>
					!entry.isDirectory() ||
					entry.name.startsWith(".") ||
					entry.name === "v1.0.0"
			)
		).toBe(false);
	});

	it("keeps the old pack on cancellation, retries and reuses the verified asset offline", async () => {
		const { request, source, stream } = fixture();
		const controller = new AbortController();
		const file = path.join(request.root, asset.name);
		await mkdir(request.root, { recursive: true });
		await writeFile(file, "previous");
		const setup = install({
			...request,
			source: { ...source, signal: controller.signal },
		});
		await vi.waitFor(() => expect(stream.readableFlowing).toBe(true), {
			timeout: 3000,
		});
		controller.abort();
		await expect(setup).rejects.toBe(controller.signal.reason);
		expect(await readFile(file, "utf8")).toBe("previous");
		source.fetchAsset.mockResolvedValueOnce(Readable.from([data]));
		await install(request);
		await rm(file);
		await install({ ...request, source: { ...source, offline: true } });
		expect(await readFile(file)).toEqual(data);
		expect(source.fetchAsset).toHaveBeenCalledTimes(2);
	});

	it("restores the previous folder if cancelled during the final offline swap", async () => {
		const { request, source } = fixture();
		const controller = new AbortController();
		const archives = path.join(cache, "local");
		const release = path.join(archives, asset.tag);
		const file = path.join(request.root, asset.name);
		await mkdir(release, { recursive: true });
		await mkdir(request.root, { recursive: true });
		await writeFile(path.join(release, asset.name), data);
		await writeFile(file, "previous");
		const fs =
			await vi.importActual<typeof import("node:fs/promises")>(
				"node:fs/promises"
			);
		vi.mocked(rename).mockImplementationOnce(async (from, to) => {
			await fs.rename(from, to);
			controller.abort();
		});
		await expect(
			install({
				...request,
				source: {
					...source,
					offline: true,
					archives,
					signal: controller.signal,
				},
			})
		).rejects.toMatchObject({ name: "AbortError" });
		expect(controller.signal.aborted).toBe(true);
		expect(await readFile(file, "utf8")).toBe("previous");
		expect(await readdir(path.dirname(request.root))).toEqual(["demo"]);
		expect(source.fetchAsset).not.toHaveBeenCalled();
	});

	it.each([
		"pack",
		"download",
	])("keeps a shared %s alive for the other caller", async (kind) => {
		const { request, source, stream } = fixture();
		const setup = ({ signal }: { signal: AbortSignal }) => {
			const shared = { ...source, signal };
			if (kind === "pack")
				return install({ ...request, source: shared }).then(({ root }) =>
					path.join(root, asset.name)
				);
			return sourceFile({ asset, source: shared });
		};
		const owner = new AbortController();
		const waiter = new AbortController();
		const registered = vi.spyOn(waiter.signal, "addEventListener");
		const first = setup(owner);
		await vi.waitFor(() => expect(stream.readableFlowing).toBe(true), {
			timeout: 3000,
		});
		const second = setup(waiter);
		await vi.waitFor(() => expect(registered).toHaveBeenCalled(), {
			timeout: 3000,
		});
		owner.abort();
		await expect(first).rejects.toBe(owner.signal.reason);
		expect(stream.destroyed).toBe(false);
		stream.end(data);
		expect(await readFile(await second)).toEqual(data);
		expect(source.fetchAsset).toHaveBeenCalledOnce();
	});
});
