import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const overrides = {
	bun: "QCUT_INDEPENDENT_BEAUTY_BUN",
	uv: "QCUT_BEAUTY_UV",
	"python3.12": "QCUT_BEAUTY_BASE_PYTHON",
} as const;

export async function resolveBeautyTool({
	name,
	environment,
}: {
	name: keyof typeof overrides;
	environment: NodeJS.ProcessEnv;
}) {
	const override = environment[overrides[name]];
	const folders = [
		...(environment.PATH ?? "").split(path.delimiter),
		path.join(os.homedir(), ".local/bin"),
		path.join(os.homedir(), ".bun/bin"),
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
				if (!(await stat(file)).isFile()) return;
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
