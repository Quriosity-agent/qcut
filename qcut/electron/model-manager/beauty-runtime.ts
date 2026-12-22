import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, lstat, mkdir, rename, rm, symlink } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { verifyIndependentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment.js";
import { installIndependentBeautyRuntime } from "../beauty-lab/beauty-lab-runtime-install.js";
import { verifyIndependentBeautyRuntime } from "../beauty-lab/beauty-lab-runtime-payload.js";
import {
	beautyRuntimeProfile,
	withBeautyRuntimeSource,
} from "./beauty-runtime-pack.js";
import {
	beautyRuntimeParent,
	installedBeautyRoot,
} from "./beauty-runtime-paths.js";
import { checkCachePath } from "./cache.js";
import { ensureFeature } from "./manager.js";
import { modelCacheRoot } from "./paths.js";

interface Options {
	engineRoot: string;
	environment?: NodeJS.ProcessEnv;
	offline?: boolean;
	checkOnly?: boolean;
	includeSkeleton?: boolean;
	signal?: AbortSignal;
}

async function executable({
	name,
	override,
	environment,
}: {
	name: string;
	override?: string;
	environment: NodeJS.ProcessEnv;
}) {
	const folders = [
		...(environment.PATH ?? "").split(path.delimiter),
		path.join(homedir(), ".local/bin"),
		path.join(homedir(), ".bun/bin"),
		"/opt/homebrew/bin",
		"/usr/local/bin",
	];
	const candidates = override
		? [override]
		: folders
				.filter((folder) => path.isAbsolute(folder))
				.map((folder) => path.join(folder, name));
	const found = await Promise.all(
		candidates.map(async (file) => {
			if (!path.isAbsolute(file)) return;
			try {
				await access(file, constants.X_OK);
				return file;
			} catch {
				return;
			}
		})
	);
	const result = found.find(Boolean);
	if (!result)
		throw new Error(
			"Beauty runtime needs " + name + " on PATH or an absolute tool path"
		);
	return result;
}

async function checkPointer({ active }: { active: string }) {
	const entry = await lstat(active).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ENOENT") return;
		throw error;
	});
	if (entry && !entry.isSymbolicLink())
		throw new Error("Refusing to replace a non-link active beauty runtime");
}

export async function ensureBeautyRuntime({
	engineRoot,
	environment = process.env,
	offline = false,
	checkOnly = false,
	includeSkeleton = true,
	signal = new AbortController().signal,
}: Options) {
	if (process.platform !== "darwin")
		throw new Error("Independent beauty requires macOS with Metal");
	signal.throwIfAborted();
	const localOnly =
		checkOnly || offline || environment.QCUT_MODEL_OFFLINE === "1";
	const parent = beautyRuntimeParent({ environment });
	await checkCachePath({
		cache: modelCacheRoot({ environment }),
		root: parent,
	});
	const active = path.join(parent, "active");
	await checkPointer({ active });
	const profile = await beautyRuntimeProfile({ engineRoot });
	const bun = await executable({
		name: "bun",
		override: environment.QCUT_INDEPENDENT_BEAUTY_BUN,
		environment,
	});
	const options: NodeJS.ProcessEnv = {
		...environment,
		UV_PYTHON_DOWNLOADS: "never",
		...(localOnly ? { UV_OFFLINE: "1" } : {}),
	};
	if (localOnly && options.UV_FIND_LINKS) options.UV_NO_INDEX = "1";
	if (includeSkeleton)
		await ensureFeature({
			feature: "body-photo",
			environment,
			offline: localOnly,
			checkOnly,
		});
	signal.throwIfAborted();
	try {
		const root = installedBeautyRoot({ environment });
		if (root) {
			await verifyIndependentBeautyRuntime({
				runtimeRoot: root,
				sourceManifestSha256: profile.sourceManifestSha256,
				requirements: profile,
			});
			await verifyIndependentBeautyEnvironment({
				python: path.join(root, ".venv/bin/python"),
				bun,
				cwd: root,
				environment: options,
				signal,
			});
			return { root, cached: true, verifiedFiles: profile.files.length };
		}
	} catch (error) {
		if (checkOnly || signal.aborted) throw error;
	}
	if (checkOnly)
		throw new Error("Beauty runtime and video tracking are not installed");
	const [uv, basePython] = await Promise.all([
		executable({
			name: "uv",
			override: environment.QCUT_BEAUTY_UV,
			environment,
		}),
		executable({
			name: "python3.12",
			override: environment.QCUT_BEAUTY_BASE_PYTHON,
			environment,
		}),
	]);
	await mkdir(parent, { recursive: true, mode: 0o700 });
	const id = randomUUID();
	const name = "runtime-" + id;
	const destination = path.join(parent, name);
	const pending = path.join(parent, ".active-" + id);
	const receipt = await withBeautyRuntimeSource({
		parent,
		profile,
		environment,
		offline: localOnly,
		signal,
		install: ({ sourceRoot }) =>
			installIndependentBeautyRuntime({
				sourceRoot,
				engineRoot,
				destination,
				basePython,
				uv,
				bun,
				environment: options,
				signal,
				requirements: profile,
			}),
	});
	// The venv embeds its absolute path. Publish a pointer and keep any running worker's directory intact.
	try {
		signal.throwIfAborted();
		await symlink(name, pending);
		await checkPointer({ active });
		signal.throwIfAborted();
		await rename(pending, active);
	} catch (error) {
		await rm(pending, { force: true });
		await rm(destination, { recursive: true, force: true });
		throw error;
	}
	return {
		root: receipt.runtimeRoot,
		cached: false,
		verifiedFiles: receipt.verifiedFiles,
	};
}
