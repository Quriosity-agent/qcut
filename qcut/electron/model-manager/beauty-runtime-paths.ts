import { lstatSync, readlinkSync } from "node:fs";
import path from "node:path";
import { modelCacheRoot } from "./paths.js";

export function beautyRuntimeParent({
	environment,
}: {
	environment: NodeJS.ProcessEnv;
}) {
	return path.join(
		modelCacheRoot({ environment }),
		"runtimes",
		"independent-beauty-v1"
	);
}

export function installedBeautyRoot({
	environment,
}: {
	environment: NodeJS.ProcessEnv;
}) {
	const parent = beautyRuntimeParent({ environment });
	let name: string;
	try {
		name = readlinkSync(path.join(parent, "active"));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
	if (!/^runtime-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(name))
		throw new Error("Invalid active beauty runtime");
	const folder = path.join(parent, name);
	if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
		throw new Error("Missing or linked beauty runtime directory");
	return folder;
}

export function beautyExecutionPaths({
	environment,
	defaultRuntime,
	defaultPython,
}: {
	environment: NodeJS.ProcessEnv;
	defaultRuntime: string;
	defaultPython?: string;
}) {
	const explicitRoot = environment.QCUT_INDEPENDENT_BEAUTY_RUNTIME;
	const explicitPython = environment.QCUT_INDEPENDENT_BEAUTY_PYTHON;
	const installed =
		explicitRoot || explicitPython
			? undefined
			: installedBeautyRoot({ environment });
	const runtimeRoot = explicitRoot ?? installed ?? defaultRuntime;
	const python =
		explicitPython ??
		(installed
			? path.join(installed, ".venv/bin/python")
			: (defaultPython ?? path.join(runtimeRoot, ".venv/bin/python")));
	return { runtimeRoot, python };
}
