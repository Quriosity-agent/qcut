import { createHash, randomUUID } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import {
	copyFile,
	link,
	lstat,
	mkdir,
	readdir,
	readFile,
	unlink,
} from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { createMediaId } from "../claude/handlers/claude-media-names.js";
import { getMediaType } from "../claude/utils/helpers.js";
import type { ClaudeMediaImportedEvent } from "../types/claude-media-bridge-api.js";
import { isCloudProjectId, isLocalProjectId } from "./control.js";

export interface Mirror {
	root: string;
	projectId: string;
	cloudProjectId: string;
}
export type Acknowledge = (item: ClaudeMediaImportedEvent) => Promise<void>;

export function mirrorPaths({ root, projectId, cloudProjectId }: Mirror) {
	if (!isLocalProjectId(projectId) || !isCloudProjectId(cloudProjectId))
		throw new Error("Invalid Studio binding");
	const project = join(root, projectId);
	const parent = join(project, "ai-studio");
	const directory = join(parent, cloudProjectId);
	const media = join(project, "media");
	return { directory, media, chain: [project, parent, directory, media] };
}

export async function prepareMirror(mirror: Mirror) {
	const { directory, media, chain } = mirrorPaths(mirror);
	await mkdir(mirror.root, { recursive: true });
	for (const path of chain) {
		try {
			await mkdir(path, { mode: 0o700 });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
		if (!(await lstat(path)).isDirectory())
			throw new Error("Expected a local directory");
	}
	return { directory, media };
}

export interface Entry {
	file: string;
	type: ClaudeMediaImportedEvent["type"] | "subtitle" | "document";
	bytes: number;
	sha256: string;
	assetId: string;
}

export async function readManifest({
	directory,
	cloudProjectId,
}: {
	directory: string;
	cloudProjectId: string;
}) {
	const path = join(directory, "manifest.json");
	const stat = await lstat(path);
	if (!stat.isFile() || stat.size > 32 * 1024 * 1024)
		throw new Error("Invalid sync manifest");
	const data = JSON.parse(await readFile(path, "utf8"));
	if (
		data?.format !== "wzrd.project-sync" ||
		data.version !== 2 ||
		data.projectId !== cloudProjectId ||
		!Array.isArray(data.files)
	) {
		throw new Error("Unexpected sync manifest");
	}
	return {
		title: typeof data.title === "string" ? data.title : undefined,
		revision: Number.isSafeInteger(data.revision)
			? (data.revision as number)
			: undefined,
		entries: data.files as Entry[],
	};
}

export function hasValidSource({ file, bytes, sha256, assetId }: Entry) {
	return (
		typeof file === "string" &&
		Number.isSafeInteger(bytes) &&
		bytes > 0 &&
		isCloudProjectId(assetId) &&
		typeof sha256 === "string" &&
		/^[a-f0-9]{64}$/.test(sha256) &&
		/^(?:media\/)?(?:originals|images|videos|audio|subtitles)\/[^./\\:*?"<>|\x00-\x1f][^/\\:*?"<>|\x00-\x1f]*\.[a-z0-9]+$/.test(
			file
		)
	);
}

export async function sourceFile({
	directory,
	entry,
}: {
	directory: string;
	entry: Entry;
}) {
	if (!hasValidSource(entry)) throw new Error("Invalid Studio file");
	const { file, bytes } = entry;
	const components = file.split("/");
	const name = components.pop();
	if (!name) throw new Error("Invalid Studio filename");
	let parent = directory;
	for (const component of components) {
		parent = join(parent, component);
		if (!(await lstat(parent)).isDirectory())
			throw new Error("Invalid Studio directory");
	}
	const path = join(parent, name);
	const stat = await lstat(path);
	if (!stat.isFile() || stat.size !== bytes)
		throw new Error("Missing or incomplete Studio file");
	return path;
}

export async function verify({
	path,
	entry,
	signal,
}: {
	path: string;
	entry: Entry;
	signal: AbortSignal;
}) {
	const stat = await lstat(path);
	if (!stat.isFile() || stat.size !== entry.bytes)
		throw new Error("Invalid media file");
	const hash = createHash("sha256");
	for await (const chunk of createReadStream(path, { signal }))
		hash.update(chunk);
	if (hash.digest("hex") !== entry.sha256)
		throw new Error("Studio checksum mismatch");
	return stat.mtimeMs;
}

// Publish only a verified file. A competing import or a user's file must never be replaced.
async function publish({
	source,
	destination,
	entry,
	signal,
}: {
	source: string;
	destination: string;
	entry: Entry;
	signal: AbortSignal;
}) {
	const staging = join(dirname(destination), "." + randomUUID() + ".tmp");
	const exclusive = constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE;
	await copyFile(source, staging, exclusive);
	try {
		const verifiedMtime = await verify({ path: staging, entry, signal });
		signal.throwIfAborted();
		try {
			await link(staging, destination);
			return verifiedMtime;
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== "EPERM" && code !== "ENOTSUP" && code !== "EOPNOTSUPP")
				throw error;
			await copyFile(staging, destination, exclusive);
			return await verify({ path: destination, entry, signal });
		}
	} finally {
		await unlink(staging);
	}
}

/** The part of a library filename that mediaSuffix gives its manifest entry. */
export function librarySuffix({ name }: { name: string }) {
	return /-[a-f0-9]{12}\.[a-z0-9]+$/.exec(name)?.[0];
}

// A repair can change the mirror basename. The suffix only finds a
// candidate: callers check the full digest before adopting it.
async function indexMedia({ media }: { media: string }) {
	const known = new Map<string, string>();
	for (const name of await readdir(media)) {
		const suffix = librarySuffix({ name });
		if (suffix) known.set(suffix, name);
	}
	return known;
}

export function mediaSuffix({ file, sha256 }: Pick<Entry, "file" | "sha256">) {
	return "-" + sha256.slice(0, 12) + extname(file);
}

export function libraryType({ file, type }: Pick<Entry, "file" | "type">) {
	const ext = extname(file);
	const actual =
		ext === ".webm" && type === "audio" ? "audio" : getMediaType(ext);
	return actual && actual === type ? actual : undefined;
}

async function registerFile({
	source,
	media,
	known,
	projectId,
	entry,
	cache,
	acknowledge,
	signal,
}: {
	source: string;
	media: string;
	known: Map<string, string>;
	projectId: string;
	entry: Entry;
	cache: Map<string, number>;
	acknowledge: Acknowledge;
	signal: AbortSignal;
}) {
	const type = libraryType(entry);
	if (!type) throw new Error("Unsupported Studio media");
	const base = basename(source, extname(source));
	const shortId = "-" + entry.assetId.slice(0, 8);
	const label = base.endsWith(shortId) ? base.slice(0, -shortId.length) : base;
	const stem = Array.from(label).slice(0, 48).join("");
	const suffix = mediaSuffix(entry);
	const name = known.get(suffix) ?? stem + suffix;
	const path = join(media, name);
	const cacheKey = entry.sha256 + ":" + path;
	const current = await lstat(path).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== "ENOENT") throw error;
	});
	if (
		current &&
		current.isFile() &&
		current.size === entry.bytes &&
		cache.get(cacheKey) === current.mtimeMs
	)
		return false;
	const verifiedMtime = current
		? await verify({ path, entry, signal })
		: await publish({ source, destination: path, entry, signal });
	signal.throwIfAborted();
	await acknowledge({
		id: createMediaId({ fileName: name }),
		projectId,
		path,
		name,
		type,
		size: entry.bytes,
	});
	cache.set(cacheKey, verifiedMtime);
	return !current;
}

export async function importMirror({
	mirror,
	acknowledge,
	cache,
	signal,
}: {
	mirror: Mirror;
	acknowledge: Acknowledge;
	cache: Map<string, number>;
	signal: AbortSignal;
}) {
	const { directory, media } = await prepareMirror(mirror);
	const { title, entries } = await readManifest({
		directory,
		cloudProjectId: mirror.cloudProjectId,
	});
	const seen = new Set<string>();
	const known = await indexMedia({ media });
	let imported = 0;
	let sidecars = 0;
	let issues = 0;
	// The renderer loads one File at a time. Failed acknowledgements stay retryable.
	for (const entry of entries) {
		signal.throwIfAborted();
		try {
			const path = await sourceFile({ directory, entry });
			if (entry.type === "document" || entry.type === "subtitle") {
				sidecars++;
				continue;
			}
			if (seen.has(entry.sha256)) continue;
			const added = await registerFile({
				source: path,
				media,
				known,
				projectId: mirror.projectId,
				entry,
				cache,
				acknowledge,
				signal,
			});
			if (added) imported++;
			seen.add(entry.sha256);
		} catch {
			signal.throwIfAborted();
			issues++;
		}
	}
	return { title, directory, imported, media: seen.size, sidecars, issues };
}
