import { createHash } from "node:crypto";
import { createReadStream, lstatSync, type Stats } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { basename, join, normalize } from "node:path";
import { createMediaId } from "../claude/handlers/claude-media-names.js";
import type { AssetRow } from "./asset-manifest.js";
import type { StudioLibraryItem } from "./contract.js";
import { librarySuffix, libraryType, mediaSuffix } from "./sync-library.js";

export interface LocalMedia {
	mediaId: string;
	name: string;
}

/** The stamp identifies the state of the file whose bytes were checked. */
export interface VerifiedMedia extends LocalMedia {
	stamp: string;
}

interface CachedDigest {
	stamp: string;
	digest: Promise<string | undefined>;
}

// Matches the manifest row limit, so one library never evicts its own entries.
const MAX_CACHED_DIGESTS = 20_000;
const READ_CHUNK_BYTES = 1024 * 1024;

function stateOf(stat: Stats) {
	if (!stat.isFile()) return;
	const { dev, ino, size, mtimeMs, ctimeMs } = stat;
	return { size, stamp: `${dev}:${ino}:${size}:${mtimeMs}:${ctimeMs}` };
}

async function fileState({ path }: { path: string }) {
	try {
		return stateOf(await lstat(path));
	} catch {
		return;
	}
}

/** One final stat without yielding to another editor request before saving. */
export function isUnchanged({ path, stamp }: { path: string; stamp: string }) {
	try {
		return stateOf(lstatSync(path))?.stamp === stamp;
	} catch {
		return false;
	}
}

/** The file's sha256, or undefined if it is unreadable or changed meanwhile. */
async function digestFile({ path, stamp }: { path: string; stamp: string }) {
	try {
		const hash = createHash("sha256");
		const stream = createReadStream(path, { highWaterMark: READ_CHUNK_BYTES });
		for await (const chunk of stream) hash.update(chunk);
		const after = await fileState({ path });
		return after?.stamp === stamp ? hash.digest("hex") : undefined;
	} catch {
		return;
	}
}

/** The library item ID of a file in the media folder, if it still has one. */
export type FindItem = (input: {
	media: string;
	name: string;
}) => string | undefined;

/**
 * Removing an item in the editor keeps its file on disk, so only the editor
 * knows what is in the library. Relinking an item keeps its ID but gives it
 * another file, so only the current path tells which file an item uses.
 */
export function createItemFinder({ items }: { items: unknown }): FindItem {
	if (!Array.isArray(items)) throw new Error("Invalid media library");
	const byPath = new Map<string, string>();
	for (const item of items as unknown[]) {
		const { id, path } = (item ?? {}) as Partial<StudioLibraryItem>;
		if (typeof id !== "string") throw new Error("Invalid media library");
		if (typeof path !== "string") continue;
		// Of several items with one file, prefer the one that sync registers.
		const syncId = createMediaId({ fileName: basename(path) });
		const key = normalize(path);
		if (byPath.get(key) !== syncId) byPath.set(key, id);
	}
	return ({ media, name }) => byPath.get(join(media, name));
}

/** Every registered file for each suffix, first the one that sync would use. */
async function mediaIndex({
	media,
	findItem,
}: {
	media: string;
	findItem: FindItem;
}) {
	const known = new Map<string, string[]>();
	try {
		if (!(await lstat(media)).isDirectory()) return known;
		// Sync favors the last directory entry. Visit it first without copying
		// the growing list of candidates for every duplicate.
		const names = await readdir(media);
		for (const name of names.reverse()) {
			const suffix = librarySuffix({ name });
			if (!suffix || findItem({ media, name }) === undefined) continue;
			const candidates = known.get(suffix);
			if (candidates) candidates.push(name);
			else known.set(suffix, [name]);
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}
	return known;
}

/**
 * Sync registers each checksum once, from the first row whose mirror file is
 * usable. Rows without a usable file come last: they can only point at an item
 * that an earlier sync registered.
 */
function rowsByChecksum({ rows }: { rows: AssetRow[] }) {
	const groups = new Map<string, AssetRow[]>();
	for (const available of [true, false]) {
		for (const row of rows) {
			if (row.available !== available || !libraryType(row)) continue;
			const group = groups.get(row.sha256);
			if (group) group.push(row);
			else groups.set(row.sha256, [row]);
		}
	}
	return groups;
}

/**
 * Finds the library items that Studio sync registered for manifest rows, keyed
 * by sha256. Read only. Files are hashed one at a time per call, and
 * overlapping calls share the work for the same file.
 */
export function createMediaResolver() {
	const cache = new Map<string, CachedDigest>();

	function cachedDigest({ path, stamp }: { path: string; stamp: string }) {
		const cached = cache.get(path);
		const entry =
			cached?.stamp === stamp
				? cached
				: { stamp, digest: digestFile({ path, stamp }) };
		// Reinserting keeps the map in least recently used order.
		cache.delete(path);
		cache.set(path, entry);
		if (cache.size > MAX_CACHED_DIGESTS) {
			const [oldest] = cache.keys();
			cache.delete(oldest);
		}
		return entry;
	}

	/** The stamp of the file if it has the bytes of the row. */
	async function verify({ path, row }: { path: string; row: AssetRow }) {
		const state = await fileState({ path });
		if (!state || state.size !== row.bytes) return;
		const entry = cachedDigest({ path, stamp: state.stamp });
		const digest = await entry.digest;
		// A failed or interrupted read must be retried by the next call.
		if (digest === undefined && cache.get(path) === entry) cache.delete(path);
		return digest === row.sha256 ? state.stamp : undefined;
	}

	/** The first registered file that has the bytes of one of the rows. */
	async function findMedia({
		media,
		group,
		known,
		findItem,
	}: {
		media: string;
		group: AssetRow[];
		known: Map<string, string[]>;
		findItem: FindItem;
	}): Promise<VerifiedMedia | undefined> {
		for (const row of group) {
			for (const name of known.get(mediaSuffix(row)) ?? []) {
				const mediaId = findItem({ media, name });
				if (!mediaId) continue;
				const stamp = await verify({ path: join(media, name), row });
				if (stamp) return { mediaId, name, stamp };
			}
		}
	}

	return async ({
		media,
		rows,
		wanted,
		findItem,
	}: {
		media: string;
		/** Files without a library item are ignored and not read. */
		findItem: FindItem;
		/** Every row, so shared bytes resolve to the item that sync chose. */
		rows: AssetRow[];
		/** Only read files for these checksums. */
		wanted?: Set<string>;
	}): Promise<Map<string, VerifiedMedia>> => {
		const resolved = new Map<string, VerifiedMedia>();
		const known = await mediaIndex({ media, findItem });
		for (const [sha256, group] of rowsByChecksum({ rows })) {
			if (wanted && !wanted.has(sha256)) continue;
			const found = await findMedia({ media, group, known, findItem });
			if (found) resolved.set(sha256, found);
		}
		return resolved;
	};
}
