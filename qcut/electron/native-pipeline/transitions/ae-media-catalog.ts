import { JIANYING_TRANSITIONS } from "../../jianying-transition/jianying-transition-catalog.js";
import recipes from "./ae-media-recipes.json";
import sequences from "./sequence-recipes.json";

const byResource = new Map(
	JIANYING_TRANSITIONS.map((item) => [item.resourceId, item])
);

export const MEDIA_VERSIONS = [...recipes, ...sequences].flatMap(
	({ id, resourceId, packageHash }) => {
		const item = byResource.get(resourceId);
		return item?.metadataMd5 === packageHash
			? [[id, item.id, packageHash] as const]
			: [];
	}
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
function mediaDirectory() {
	if (
		typeof process === "undefined" ||
		process.platform !== "darwin" ||
		("type" in process && process.type === "renderer") ||
		typeof process.getBuiltinModule !== "function"
	)
		return;
	const fs = process.getBuiltinModule("node:fs");
	const path = process.getBuiltinModule("node:path");
	const override = process.env.QCUT_TRANSITION_MEDIA_ROOT;
	const graphs =
		!override && process.resourcesPath
			? path.join(process.resourcesPath, "bin", "transition-graphs")
			: undefined;
	const root =
		override ||
		path.join(
			process.getBuiltinModule("node:os").homedir(),
			"Library",
			"Application Support",
			"QCut",
			"TransitionMedia",
			"v1"
		);
	function mediaPath({ id }: { id: string }) {
		const name = `${id}.qcae`;
		if (graphs && id.startsWith("ae-")) {
			const file = path.join(graphs, name);
			if (fs.lstatSync(file, { throwIfNoEntry: false })) return file;
		}
		return path.join(root, name);
	}
	return { fs, mediaPath };
}

export function installedMediaIds() {
	const directory = mediaDirectory();
	if (!directory) return [];
	const { fs, mediaPath } = directory;
	return MEDIA_VERSIONS.flatMap(([id, nativeId, version]) =>
		matchesMediaPack({ fs, file: mediaPath({ id }), id, version })
			? [nativeId]
			: []
	);
}

export function mediaPreviewKey({ id }: { id: string | undefined }) {
	// Both preview caches also store built-in effects with unchanged package hashes.
	if (id === "window-surround") return [id, "projected-panels-v1"];
	if (id === "camera-crane") return [id, "folded-panels-v1"];
	if (id === "camera-orbit") return [id, "coplanar-depth-v1"];
	if (id === "spiral-push") return [id, "precise-angle-v1"];
	if (!id || !MEDIA_VERSIONS.some(([preset]) => preset === id)) return id;
	const directory = mediaDirectory();
	if (!directory) return id;
	const { fs, mediaPath } = directory;
	const file = mediaPath({ id });
	// Import replaces the archive atomically. An unchanged source ID can still have new pixels.
	const stats = fs.lstatSync(file, { bigint: true });
	return [
		id,
		"rgba8-q4-texel",
		String(stats.dev),
		String(stats.ino),
		String(stats.size),
		String(stats.mtimeNs),
	];
}
