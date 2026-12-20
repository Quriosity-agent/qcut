import recipes from "./ae-media-recipes.json";

export const MEDIA_VERSIONS = recipes.map(
	({ id, resourceId, packageHash }) =>
		[id, `jianying-local-${resourceId}`, packageHash] as const
);

const HEADER_BYTES = 128;

function matchesMediaPack({
	fs,
	file,
	id,
	version,
}: {
	fs: typeof import("node:fs");
	file: string;
	id: string;
	version: string;
}) {
	try {
		const stat = fs.lstatSync(file);
		if (!stat.isFile() || stat.size <= HEADER_BYTES || stat.size > 2 ** 31)
			return false;
		const handle = fs.openSync(file, "r");
		try {
			const header = Buffer.alloc(HEADER_BYTES);
			const expected = `QCUTAE1 ${id} ${version} ${stat.size}`.padEnd(
				HEADER_BYTES - 1
			);
			return (
				fs.readSync(handle, header, 0, HEADER_BYTES, 0) === HEADER_BYTES &&
				header.toString("latin1") === `${expected}\n`
			);
		} finally {
			fs.closeSync(handle);
		}
	} catch {
		return false;
	}
}

// The catalog also runs in a sandboxed renderer. Only the main process and CLI
// may discover files. The renderer receives the installed IDs via inspection.
export function installedMediaIds() {
	if (
		typeof process === "undefined" ||
		process.platform !== "darwin" ||
		("type" in process && process.type === "renderer") ||
		typeof process.getBuiltinModule !== "function"
	)
		return [];
	const fs = process.getBuiltinModule("node:fs");
	const path = process.getBuiltinModule("node:path");
	const root =
		process.env.QCUT_TRANSITION_MEDIA_ROOT ||
		path.join(
			process.getBuiltinModule("node:os").homedir(),
			"Library",
			"Application Support",
			"QCut",
			"TransitionMedia",
			"v1"
		);
	return MEDIA_VERSIONS.flatMap(([id, nativeId, version]) =>
		matchesMediaPack({ fs, file: path.join(root, `${id}.qcae`), id, version })
			? [nativeId]
			: []
	);
}
