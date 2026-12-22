// @vitest-environment node
import { createHash, randomUUID } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	open,
	readFile,
	readlink,
	readdir,
	realpath,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import payload from "../beauty-lab-runtime-payload.json";
import { INDEPENDENT_BODY_VIDEO_POLICY } from "../beauty-lab/beauty-lab-video-policy";
import { runIndependentBeautyJob } from "../beauty-lab/beauty-lab-independent-process";
import { ensureBeautyRuntime } from "../model-manager/beauty-runtime";
import {
	beautyRuntimeAsset,
	beautyRuntimeProfile,
} from "../model-manager/beauty-runtime-pack";
import {
	beautyExecutionPaths,
	beautyRuntimeParent,
	installedBeautyRoot,
} from "../model-manager/beauty-runtime-paths";
import { ensureFeature } from "../model-manager/manager";
import { downloadAsset } from "../model-manager/release";

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return { ...fs, open: vi.fn(fs.open) };
});
vi.mock("../beauty-lab-runtime-payload.json", () => ({ default: {} }));
vi.mock("../beauty-lab/beauty-lab-video-policy", () => ({
	INDEPENDENT_BODY_VIDEO_POLICY: {},
}));
vi.mock("../beauty-lab/beauty-lab-independent-process", () => ({
	runIndependentBeautyJob: vi.fn(),
}));
vi.mock("../model-manager/release.js", () => ({ downloadAsset: vi.fn() }));
vi.mock("../model-manager/manager.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("../model-manager/manager")>()),
	ensureFeature: vi.fn(),
}));

const platform = Object.getOwnPropertyDescriptor(process, "platform");
const originalAsset = { ...beautyRuntimeAsset };
const source = Buffer.from("test engine");
const model = Buffer.from("synthetic model data");
const policy = Buffer.from('{"tracking":true}');
const pack = Buffer.concat([model, policy]);
const modelName = "Models/example.bin";
const policyName = "research/tracking.json";
function identity({ data }: { data: Buffer }) {
	return {
		bytes: data.length,
		sha256: createHash("sha256").update(data).digest("hex"),
	};
}

let directory: string;
let engineRoot: string;
let environment: NodeJS.ProcessEnv;
let parent: string;
let active: string;
let archive: string;

beforeEach(async () => {
	directory = await realpath(
		await mkdtemp(path.join(tmpdir(), "qcut-beauty-runtime-"))
	);
	engineRoot = path.join(directory, "engine");
	await mkdir(engineRoot);
	await writeFile(path.join(engineRoot, "source-manifest.json"), source);
	environment = {
		QCUT_MODEL_CACHE: path.join(directory, "cache"),
		QCUT_MODEL_ARCHIVES: path.join(directory, "archives"),
		QCUT_MODEL_OFFLINE: "1",
		QCUT_INDEPENDENT_BEAUTY_BUN: process.execPath,
		QCUT_BEAUTY_UV: process.execPath,
		QCUT_BEAUTY_BASE_PYTHON: process.execPath,
		UV_FIND_LINKS: path.join(directory, "wheels"),
	};
	parent = beautyRuntimeParent({ environment });
	active = path.join(parent, "active");
	archive = path.join(
		directory,
		"archives",
		beautyRuntimeAsset.tag,
		beautyRuntimeAsset.name
	);
	Object.assign(beautyRuntimeAsset, identity({ data: pack }));
	Object.assign(payload, {
		schemaVersion: 1,
		sourceManifestSha256: identity({ data: source }).sha256,
		profile: "test",
		files: [{ path: modelName, ...identity({ data: model }) }],
	});
	Object.assign(INDEPENDENT_BODY_VIDEO_POLICY, {
		file: policyName,
		...identity({ data: policy }),
	});
	vi.mocked(downloadAsset).mockRejectedValue(
		new Error("Unexpected network access")
	);
	vi.mocked(runIndependentBeautyJob).mockResolvedValue();
	vi.mocked(ensureFeature).mockResolvedValue({
		root: path.join(directory, "skeleton"),
		cached: true,
	});
});
afterEach(async () => {
	if (platform) Object.defineProperty(process, "platform", platform);
	Object.assign(beautyRuntimeAsset, originalAsset);
	vi.resetAllMocks();
	await rm(directory, { recursive: true, force: true });
});

async function savePack({ bytes = pack }: { bytes?: Buffer } = {}) {
	await mkdir(path.dirname(archive), { recursive: true });
	await writeFile(archive, bytes);
}

async function limitPackReads({ end = pack.length }: { end?: number } = {}) {
	const handle = await open(archive, "r");
	const read = handle.read.bind(handle);
	const partial = vi.fn(
		(buffer: Buffer, offset: number, length: number, position: number) =>
			read(
				buffer,
				offset,
				Math.min(length, 1 + (position % 3), Math.max(0, end - position)),
				position
			)
	);
	Object.assign(handle, { read: partial });
	vi.mocked(open).mockResolvedValueOnce(handle);
	return partial;
}

function prepare(
	options: Partial<Parameters<typeof ensureBeautyRuntime>[0]> = {}
) {
	return ensureBeautyRuntime({ engineRoot, environment, ...options });
}

it("binds the shipped pack to the engine, runtime files and video policy", async () => {
	const { default: shipped } = await vi.importActual<{
		default: typeof payload;
	}>("../beauty-lab-runtime-payload.json");
	const { INDEPENDENT_BODY_VIDEO_POLICY: tracking } = await vi.importActual<
		typeof import("../beauty-lab/beauty-lab-video-policy")
	>("../beauty-lab/beauty-lab-video-policy");
	const data = await readFile(
		new URL(
			"../../research/independent-beauty/source-manifest.json",
			import.meta.url
		)
	);
	expect(shipped.sourceManifestSha256).toBe(identity({ data }).sha256);
	expect(
		shipped.files.reduce((sum, file) => sum + file.bytes, tracking.bytes)
	).toBe(originalAsset.bytes);
});

it("does not install or fetch on an unsupported platform", async () => {
	Object.defineProperty(process, "platform", { value: "linux" });
	await expect(prepare()).rejects.toThrow(/macOS/);
	expect(ensureFeature).not.toHaveBeenCalled();
	expect(downloadAsset).not.toHaveBeenCalled();
});

describe.skipIf(process.platform === "win32")(
	"managed beauty on a POSIX filesystem",
	() => {
		beforeEach(() => {
			Object.defineProperty(process, "platform", { value: "darwin" });
		});

		it("checks an absent runtime without installing or fetching it", async () => {
			await savePack();
			environment.QCUT_MODEL_OFFLINE = "0";
			expect(installedBeautyRoot({ environment })).toBeUndefined();
			expect(
				beautyExecutionPaths({
					environment,
					defaultRuntime: "fallback",
					defaultPython: "default-python",
				})
			).toEqual({ runtimeRoot: "fallback", python: "default-python" });
			await expect(prepare({ checkOnly: true })).rejects.toThrow(
				/not installed/
			);
			expect(ensureFeature).toHaveBeenCalledWith(
				expect.objectContaining({
					feature: "body-photo",
					checkOnly: true,
					offline: true,
				})
			);
			expect(downloadAsset).not.toHaveBeenCalled();
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
			await expect(readdir(parent)).rejects.toMatchObject({ code: "ENOENT" });
		});

		it("installs both files offline and reuses the verified environment without the archive or installer", async () => {
			await savePack();
			const first = await prepare();
			expect(first).toMatchObject({ cached: false, verifiedFiles: 2 });
			expect(await readlink(active)).toBe(path.basename(first.root));
			expect(await readFile(path.join(first.root, modelName))).toEqual(model);
			expect(await readFile(path.join(first.root, policyName))).toEqual(policy);
			expect(
				beautyExecutionPaths({ environment, defaultRuntime: "unused" })
			).toEqual({
				runtimeRoot: first.root,
				python: path.join(first.root, ".venv/bin/python"),
			});
			expect(ensureFeature).toHaveBeenCalledWith(
				expect.objectContaining({ feature: "body-photo", offline: true })
			);
			expect(runIndependentBeautyJob).toHaveBeenCalledWith(
				expect.objectContaining({
					args: expect.arrayContaining(["pip", "install"]),
					environment: expect.objectContaining({
						UV_OFFLINE: "1",
						UV_NO_INDEX: "1",
						UV_PYTHON_DOWNLOADS: "never",
					}),
				})
			);
			await rm(archive);
			environment.QCUT_BEAUTY_BASE_PYTHON = "unavailable";
			environment.QCUT_BEAUTY_UV = "unavailable";
			vi.mocked(runIndependentBeautyJob).mockClear();
			expect(await prepare()).toEqual({ ...first, cached: true });
			expect(await prepare({ checkOnly: true })).toEqual({
				...first,
				cached: true,
			});
			expect(runIndependentBeautyJob).toHaveBeenCalled();
			expect(
				vi
					.mocked(runIndependentBeautyJob)
					.mock.calls.some(([job]) => job.args.includes("install"))
			).toBe(false);
			expect(downloadAsset).not.toHaveBeenCalled();
		});

		it("honors explicit tools and runtimes before examining a broken managed pointer", async () => {
			await mkdir(parent, { recursive: true });
			await symlink("../untrusted", active);
			const selected = {
				...environment,
				QCUT_INDEPENDENT_BEAUTY_RUNTIME: "explicit",
				QCUT_INDEPENDENT_BEAUTY_PYTHON: "explicit-python",
			};
			expect(
				beautyExecutionPaths({
					environment: selected,
					defaultRuntime: "unused",
				})
			).toEqual({
				runtimeRoot: "explicit",
				python: "explicit-python",
			});
		});

		it.each([
			"../escape",
			"runtime-not-a-uuid",
			"/absolute/path",
		])("rejects a nonlocal or malformed active pointer %s", async (target) => {
			await mkdir(parent, { recursive: true });
			await symlink(target, active);
			expect(() => installedBeautyRoot({ environment })).toThrow(
				/Invalid active/
			);
			await expect(prepare({ checkOnly: true })).rejects.toThrow(
				/Invalid active/
			);
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("rejects missing and linked runtime directories", async () => {
			await mkdir(parent, { recursive: true });
			const name = "runtime-" + randomUUID();
			await symlink(name, active);
			expect(() => installedBeautyRoot({ environment })).toThrow(
				/Missing or linked/
			);
			await symlink(engineRoot, path.join(parent, name));
			await expect(prepare({ checkOnly: true })).rejects.toThrow(
				/Missing or linked/
			);
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("preserves a regular file at the publication path", async () => {
			await savePack();
			await mkdir(parent, { recursive: true });
			await writeFile(active, "user data");
			await expect(prepare()).rejects.toThrow();
			expect(await readFile(active, "utf8")).toBe("user data");
			expect(await readdir(parent)).toEqual(["active"]);
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("rolls back if a regular file appears during provisioning", async () => {
			await savePack();
			vi.mocked(runIndependentBeautyJob).mockImplementationOnce(async () => {
				await writeFile(active, "created by another process", { flag: "wx" });
			});
			await expect(prepare()).rejects.toThrow();
			expect(await readFile(active, "utf8")).toBe("created by another process");
			expect(await readdir(parent)).toEqual(["active"]);
		});

		it("refuses to cache a runtime inside a checkout even through an alias", async () => {
			const repo = path.join(directory, "checkout");
			await mkdir(repo);
			await writeFile(path.join(repo, ".git"), "gitdir: metadata");
			const alias = path.join(directory, "alias");
			await symlink(repo, alias);
			environment.QCUT_MODEL_CACHE = path.join(repo, "private");
			await expect(prepare()).rejects.toThrow(/outside Git/);
			environment.QCUT_MODEL_CACHE = path.join(alias, "private");
			await expect(prepare()).rejects.toThrow(/outside Git/);
			expect(await readdir(repo)).toEqual([".git"]);
			expect(ensureFeature).not.toHaveBeenCalled();
			expect(downloadAsset).not.toHaveBeenCalled();
		});

		it("fails offline on missing or tampered archive bytes without trying the network", async () => {
			await expect(prepare()).rejects.toThrow(/Offline/);
			await savePack({ bytes: Buffer.alloc(pack.length) });
			await expect(prepare()).rejects.toThrow(/Offline/);
			expect(downloadAsset).not.toHaveBeenCalled();
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
			expect(await readdir(parent)).toEqual([]);
		});

		it("fills concurrent entries from short positional reads and preserves empty files", async () => {
			await savePack();
			const empty = "research/empty.lua";
			payload.files.push({
				path: empty,
				...identity({ data: Buffer.alloc(0) }),
			});
			const read = await limitPackReads();
			const { root } = await prepare();
			expect(read.mock.calls.length).toBeGreaterThan(2);
			expect(await readFile(path.join(root, modelName))).toEqual(model);
			expect(await readFile(path.join(root, empty))).toEqual(Buffer.alloc(0));
			expect(await readFile(path.join(root, policyName))).toEqual(policy);
		});

		it("rejects early EOF after partial reads and cleans up before provisioning", async () => {
			await savePack();
			await limitPackReads({ end: pack.length - 1 });
			await expect(prepare()).rejects.toThrow(
				/Unexpected end of beauty runtime pack: research\/tracking\.json/
			);
			expect(await readdir(parent)).toEqual([]);
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("validates the manifest binding, total length and each extracted digest", async () => {
			await writeFile(path.join(engineRoot, "source-manifest.json"), "changed");
			await expect(beautyRuntimeProfile({ engineRoot })).rejects.toThrow(
				/engine source/
			);
			await writeFile(path.join(engineRoot, "source-manifest.json"), source);
			Object.assign(beautyRuntimeAsset, { bytes: pack.length + 1 });
			await expect(beautyRuntimeProfile({ engineRoot })).rejects.toThrow(
				/manifest disagree/
			);
			const damaged = Buffer.from(pack);
			damaged[damaged.length - 1] ^= 1;
			Object.assign(beautyRuntimeAsset, identity({ data: damaged }));
			await savePack({ bytes: damaged });
			await expect(prepare()).rejects.toThrow(
				/Invalid beauty runtime file: research\/tracking.json/
			);
			expect(await readdir(parent)).toEqual([]);
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("reuses the verified download for offline repair, retaining the previous runtime", async () => {
			environment.QCUT_MODEL_OFFLINE = "0";
			vi.mocked(downloadAsset).mockResolvedValueOnce(Readable.from([pack]));
			const old = await prepare({ includeSkeleton: false });
			expect(ensureFeature).not.toHaveBeenCalled();
			const file = path.join(old.root, policyName);
			await writeFile(file, Buffer.alloc(policy.length));
			await expect(prepare({ checkOnly: true })).rejects.toThrow(
				/tracking.json/
			);
			const repaired = await prepare({ offline: true });
			expect(repaired.cached).toBe(false);
			expect(repaired.root).not.toBe(old.root);
			expect(installedBeautyRoot({ environment })).toBe(repaired.root);
			expect(await readFile(path.join(repaired.root, policyName))).toEqual(
				policy
			);
			expect(await readFile(file)).toEqual(Buffer.alloc(policy.length));
			expect(downloadAsset).toHaveBeenCalledOnce();
		});

		it("keeps the old pointer and removes partial installs on a failed replacement", async () => {
			await savePack();
			const old = await prepare();
			await rm(path.join(old.root, policyName));
			vi.mocked(runIndependentBeautyJob).mockRejectedValueOnce(
				new Error("provision failed")
			);
			await expect(prepare()).rejects.toThrow("provision failed");
			expect(installedBeautyRoot({ environment })).toBe(old.root);
			expect(await readFile(path.join(old.root, modelName))).toEqual(model);
			expect((await readdir(parent)).sort()).toEqual([
				"active",
				path.basename(old.root),
			]);
		});

		it("detects a stale Python environment before cache reuse and can replace it", async () => {
			await savePack();
			const old = await prepare();
			const mismatch = new Error("unsupported NumPy");
			vi.mocked(runIndependentBeautyJob).mockRejectedValueOnce(mismatch);
			await expect(prepare({ checkOnly: true })).rejects.toThrow(
				/unsupported NumPy/
			);
			expect(installedBeautyRoot({ environment })).toBe(old.root);
			vi.mocked(runIndependentBeautyJob).mockRejectedValueOnce(mismatch);
			const replacement = await prepare();
			expect(replacement.cached).toBe(false);
			expect(replacement.root).not.toBe(old.root);
			expect(await readFile(path.join(old.root, policyName))).toEqual(policy);
			expect(installedBeautyRoot({ environment })).toBe(replacement.root);
		});

		it("does not activate a runtime when shared skeleton installation fails", async () => {
			await savePack();
			vi.mocked(ensureFeature).mockRejectedValueOnce(
				new Error("skeleton missing")
			);
			await expect(prepare()).rejects.toThrow("skeleton missing");
			expect(installedBeautyRoot({ environment })).toBeUndefined();
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
		});

		it("validates a local source, including the policy, before activation", async () => {
			environment.QCUT_BEAUTY_RUNTIME_SOURCE = "relative";
			await expect(prepare()).rejects.toThrow(/must be absolute/);
			const local = path.join(directory, "local");
			environment.QCUT_BEAUTY_RUNTIME_SOURCE = local;
			await mkdir(path.join(local, "Models"), { recursive: true });
			await mkdir(path.join(local, "research"));
			await writeFile(path.join(local, modelName), model);
			await expect(prepare()).rejects.toThrow(/tracking.json/);
			await symlink(path.join(local, modelName), path.join(local, policyName));
			await expect(prepare()).rejects.toThrow(/tracking.json/);
			await rm(path.join(local, policyName));
			await writeFile(path.join(local, policyName), policy);
			const installed = await prepare();
			expect(installed.root).not.toBe(local);
			expect(await readFile(path.join(installed.root, policyName))).toEqual(
				policy
			);
			expect(downloadAsset).not.toHaveBeenCalled();
		});

		it("cancels before any downloads or subprocesses", async () => {
			const controller = new AbortController();
			controller.abort(new Error("cancelled"));
			await expect(prepare({ signal: controller.signal })).rejects.toThrow(
				/cancelled/
			);
			expect(ensureFeature).not.toHaveBeenCalled();
			expect(runIndependentBeautyJob).not.toHaveBeenCalled();
			expect(downloadAsset).not.toHaveBeenCalled();
		});
	}
);
