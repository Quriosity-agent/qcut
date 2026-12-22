import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, mkdtemp, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInflateRaw } from "node:zlib";
import type { ReleaseAsset, downloadAsset } from "./release.js";

interface Identity {
	bytes: number;
	sha256: string;
}
export interface ModelEntry extends Identity {
	id: string;
	asset: string;
	member: string;
	offset?: number;
	compressedBytes?: number;
}

interface Source {
	cache: string;
	archives?: string;
	offline: boolean;
	fetchAsset: typeof downloadAsset;
}

async function inspect({ file }: { file: string }) {
	try {
		return await lstat(file);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
}

async function directory({
	root,
	create = false,
}: {
	root: string;
	create?: boolean;
}) {
	if (create) await mkdir(root, { recursive: true, mode: 0o700 });
	const stat = await inspect({ file: root });
	if (stat && !stat.isDirectory())
		throw new Error("Model directory must be a regular directory");
	return Boolean(stat);
}

function ancestors({ root }: { root: string }) {
	const result = [root];
	let current = root;
	while (path.dirname(current) !== current) {
		current = path.dirname(current);
		result.push(current);
	}
	return result;
}

async function rejectWorktree({ root }: { root: string }) {
	// The cache can be missing, and its nearest existing parent can be an alias into a checkout.
	const logical = ancestors({ root });
	const found = await Promise.all(logical.map((file) => inspect({ file })));
	const parent = logical.find((_, index) => found[index]);
	if (!parent) throw new Error("Cannot identify model cache parent");
	const physical = ancestors({ root: await realpath(parent) });
	const candidates = new Set([...logical, ...physical]);
	const markers = await Promise.all(
		Array.from(candidates, (folder) =>
			inspect({ file: path.join(folder, ".git") })
		)
	);
	if (markers.some(Boolean))
		throw new Error(
			"Keep QCUT_MODEL_CACHE outside Git worktrees. Choose a private storage folder."
		);
}

export async function checkCachePath({
	cache,
	root,
}: {
	cache: string;
	root: string;
}) {
	const relative = path.relative(cache, root);
	if (
		!path.isAbsolute(cache) ||
		!relative ||
		path.isAbsolute(relative) ||
		relative.split(path.sep).includes("..")
	) {
		throw new Error("Invalid model cache destination");
	}
	const folders = [cache];
	for (const part of relative.split(path.sep))
		folders.push(path.join(folders[folders.length - 1], part));
	await Promise.all(folders.map((root) => directory({ root })));
	await rejectWorktree({ root });
}

async function valid({ file, expected }: { file: string; expected: Identity }) {
	const stat = await inspect({ file });
	if (!stat?.isFile() || stat.size !== expected.bytes) return false;
	const hash = createHash("sha256");
	for await (const buffer of createReadStream(file)) hash.update(buffer);
	return hash.digest("hex") === expected.sha256;
}

async function writeChecked({
	input,
	file,
	expected,
}: {
	input: Readable;
	file: string;
	expected: Identity;
}) {
	const hash = createHash("sha256");
	let bytes = 0;
	const check = new Transform({
		transform(chunk, _encoding, callback) {
			bytes += chunk.length;
			if (bytes > expected.bytes)
				return callback(new Error("Model exceeds declared size"));
			hash.update(chunk);
			callback(null, chunk);
		},
	});
	await pipeline(
		input,
		check,
		createWriteStream(file, { mode: 0o600, flags: "wx" })
	);
	if (bytes !== expected.bytes || hash.digest("hex") !== expected.sha256)
		throw new Error("Model size or SHA-256 mismatch");
}

const pending = new Map<string, Promise<string>>();
function share({ key, run }: { key: string; run: () => Promise<string> }) {
	const current = pending.get(key);
	if (current) return current;
	const job = run().finally(() => pending.delete(key));
	pending.set(key, job);
	return job;
}

export async function sourceFile({
	asset,
	source,
}: {
	asset: ReleaseAsset;
	source: Source;
}) {
	const folder = path.join(source.cache, "downloads", asset.sha256);
	await checkCachePath({ cache: source.cache, root: folder });
	const file = path.join(folder, asset.name);
	const key = JSON.stringify([file, source.offline, source.archives]);
	return share({
		key,
		run: async () => {
			if (
				(await directory({ root: folder })) &&
				(await valid({ file, expected: asset }))
			)
				return file;
			if (source.archives) {
				const local = path.join(source.archives, asset.tag, asset.name);
				if (await valid({ file: local, expected: asset })) return local;
			}
			if (source.offline)
				throw new Error("Offline: no verified local copy of " + asset.name);
			await directory({ root: folder, create: true });
			const tmp = await mkdtemp(path.join(folder, ".download-"));
			try {
				const tempFile = path.join(tmp, asset.name);
				await writeChecked({
					input: await source.fetchAsset({ asset }),
					file: tempFile,
					expected: asset,
				});
				await rename(tempFile, file);
				return file;
			} finally {
				await rm(tmp, { recursive: true, force: true });
			}
		},
	});
}

export function artifactName({ entry }: { entry: ModelEntry }) {
	const name = path.posix.basename(entry.member || entry.asset);
	if (!/^[a-zA-Z0-9_][a-zA-Z0-9._-]*$/.test(name))
		throw new Error("Unsafe model filename");
	return name;
}

async function materialize({
	archive,
	entry,
	root,
}: {
	archive: string;
	entry: ModelEntry;
	root: string;
}) {
	const file = path.join(root, artifactName({ entry }));
	if (!entry.member) {
		await writeChecked({
			input: createReadStream(archive),
			file,
			expected: entry,
		});
		return;
	}
	const { offset, compressedBytes } = entry;
	if (!offset || !compressedBytes) throw new Error("Missing archive range");
	// Ranges are tied to the digest of the whole ZIP. No archive path is extracted.
	const input = createReadStream(archive, {
		start: offset,
		end: offset + compressedBytes - 1,
	});
	const inflate = createInflateRaw();
	await Promise.all([
		pipeline(input, inflate),
		writeChecked({ input: inflate, file, expected: entry }),
	]);
}

async function complete({
	root,
	entries,
}: {
	root: string;
	entries: ModelEntry[];
}) {
	if (!(await directory({ root }))) return false;
	const checks = await Promise.all(
		entries.map((entry) =>
			valid({ file: path.join(root, artifactName({ entry })), expected: entry })
		)
	);
	return checks.every(Boolean);
}

export async function install({
	root,
	entries,
	assets,
	source,
	checkOnly = false,
}: {
	root: string;
	entries: ModelEntry[];
	assets: ReleaseAsset[];
	source: Source;
	checkOnly?: boolean;
}) {
	if (
		!entries.length ||
		new Set(entries.map((entry) => artifactName({ entry }))).size !==
			entries.length
	)
		throw new Error("Missing or duplicate model files");
	await checkCachePath({ cache: source.cache, root });
	if (await complete({ root, entries })) return { root, cached: true };
	if (checkOnly) throw new Error("Model pack missing or damaged");
	const key = JSON.stringify([root, source.offline, source.archives]);
	await share({
		key,
		run: async () => {
			const parent = path.dirname(root);
			await directory({ root: parent, create: true });
			const tmp = await mkdtemp(path.join(parent, ".install-"));
			try {
				const groups = new Map<string, ModelEntry[]>();
				for (const entry of entries) {
					const group = groups.get(entry.asset) ?? [];
					group.push(entry);
					groups.set(entry.asset, group);
				}
				await allOrFail({
					tasks: Array.from(groups, async ([name, group]) => {
						const asset = assets.find((a) => a.name === name);
						if (!asset) throw new Error("Unknown model archive");
						const archive = await sourceFile({ asset, source });
						await allOrFail({
							tasks: group.map((entry) =>
								materialize({ archive, entry, root: tmp })
							),
						});
					}),
				});
				if (await complete({ root, entries })) return root;
				// Keep an invalid previous install recoverable until a complete replacement exists.
				const prior = (await directory({ root }))
					? root + ".invalid-" + randomUUID()
					: undefined;
				if (prior) await rename(root, prior);
				try {
					await rename(tmp, root);
				} catch (error) {
					if (await complete({ root, entries })) return root;
					if (prior && !(await inspect({ file: root })))
						await rename(prior, root);
					throw error;
				}
				return root;
			} finally {
				await rm(tmp, { recursive: true, force: true });
			}
		},
	});
	return { root, cached: false };
}

async function allOrFail({ tasks }: { tasks: Promise<void>[] }) {
	// Wait for every writer before removing a failed staging directory.
	for (const result of await Promise.allSettled(tasks))
		if (result.status === "rejected") throw result.reason;
}
