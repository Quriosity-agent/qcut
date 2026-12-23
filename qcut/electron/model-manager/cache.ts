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
	signal?: AbortSignal;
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

async function valid({
	file,
	expected,
	signal,
}: {
	file: string;
	expected: Identity;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const stat = await inspect({ file });
	if (!stat?.isFile() || stat.size !== expected.bytes) return false;
	const hash = createHash("sha256");
	for await (const buffer of createReadStream(file)) {
		signal?.throwIfAborted();
		hash.update(buffer);
	}
	return hash.digest("hex") === expected.sha256;
}

async function writeChecked({
	input,
	file,
	expected,
	signal,
}: {
	signal?: AbortSignal;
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
		createWriteStream(file, { mode: 0o600, flags: "wx" }),
		{ signal }
	);
	if (bytes !== expected.bytes || hash.digest("hex") !== expected.sha256)
		throw new Error("Model size or SHA-256 mismatch");
}

interface SharedJob {
	controller?: AbortController;
	done: Promise<string>;
	users: number;
}

const pending = new Map<string, SharedJob>();
async function share({
	key,
	signal,
	run,
}: {
	key: string;
	signal?: AbortSignal;
	run: (options: { signal?: AbortSignal }) => Promise<string>;
}): Promise<string> {
	signal?.throwIfAborted();
	let job = pending.get(key);
	if (job?.controller?.signal.aborted) {
		// A retry must wait for the cancelled writer to release its staging directory.
		await job.done.catch(() => {});
		return share({ key, signal, run });
	}
	if (!job) {
		const controller = signal ? new AbortController() : undefined;
		const done = run({ signal: controller?.signal }).finally(() =>
			pending.delete(key)
		);
		job = { controller, done, users: 0 };
		pending.set(key, job);
	}
	job.users += 1;
	if (!signal) return job.done;
	const active = job;
	return new Promise<string>((resolve, reject) => {
		const cancel = () => {
			active.users -= 1;
			if (active.users) return reject(signal.reason);
			// Only the last caller stops the writer and waits for cleanup.
			active.controller?.abort(signal.reason);
		};
		signal.addEventListener("abort", cancel, { once: true });
		active.done.then(
			(file) => {
				signal.removeEventListener("abort", cancel);
				if (signal.aborted) reject(signal.reason);
				else resolve(file);
			},
			(error: unknown) => {
				signal.removeEventListener("abort", cancel);
				reject(signal.aborted ? signal.reason : error);
			}
		);
	});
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
		signal: source.signal,
		run: async ({ signal }) => {
			if (
				(await directory({ root: folder })) &&
				(await valid({ file, expected: asset, signal }))
			)
				return file;
			if (source.archives) {
				const local = path.join(source.archives, asset.tag, asset.name);
				if (await valid({ file: local, expected: asset, signal })) return local;
			}
			if (source.offline)
				throw new Error("Offline: no verified local copy of " + asset.name);
			await directory({ root: folder, create: true });
			const tmp = await mkdtemp(path.join(folder, ".download-"));
			try {
				signal?.throwIfAborted();
				const tempFile = path.join(tmp, asset.name);
				await writeChecked({
					input: await source.fetchAsset({ asset, signal }),
					signal,
					file: tempFile,
					expected: asset,
				});
				signal?.throwIfAborted();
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
	signal,
	archive,
	entry,
	root,
}: {
	archive: string;
	signal?: AbortSignal;
	entry: ModelEntry;
	root: string;
}) {
	signal?.throwIfAborted();
	const file = path.join(root, artifactName({ entry }));
	if (!entry.member) {
		await writeChecked({
			input: createReadStream(archive),
			signal,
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
		pipeline(input, inflate, { signal }),
		writeChecked({ input: inflate, file, expected: entry, signal }),
	]);
}

async function complete({
	signal,
	root,
	entries,
}: {
	root: string;
	entries: ModelEntry[];
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	if (!(await directory({ root }))) return false;
	const checks = await Promise.all(
		entries.map((entry) =>
			valid({
				file: path.join(root, artifactName({ entry })),
				expected: entry,
				signal,
			})
		)
	);
	signal?.throwIfAborted();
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
	if (await complete({ root, entries, signal: source.signal }))
		return { root, cached: true };
	if (checkOnly) throw new Error("Model pack missing or damaged");
	const key = JSON.stringify([root, source.offline, source.archives]);
	await share({
		key,
		signal: source.signal,
		run: async ({ signal }) => {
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
						const archive = await sourceFile({
							asset,
							source: { ...source, signal },
						});
						await allOrFail({
							tasks: group.map((entry) =>
								materialize({ archive, entry, root: tmp, signal })
							),
						});
					}),
				});
				if (await complete({ root, entries, signal })) return root;
				// Keep an invalid previous install recoverable until a complete replacement exists.
				const prior = (await directory({ root }))
					? root + ".invalid-" + randomUUID()
					: undefined;
				signal?.throwIfAborted();
				if (prior) await rename(root, prior);
				try {
					signal?.throwIfAborted();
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
