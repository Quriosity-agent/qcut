import { createHash } from "node:crypto";
import {
	lstat,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	realpath,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { mapWithConcurrency } from "../lib/map-with-concurrency.js";
import { checkCachePath, sourceFile } from "../model-manager/cache.js";
import { downloadAsset, type ReleaseAsset } from "../model-manager/release.js";
import {
	jianyingPrivateFontRoot,
	readPrivateJianyingFont,
} from "./jianying-font-private-cache.js";

export class PrivateFontOfflineError extends Error {}

interface FontPack extends ReleaseAsset {
	count: number;
	unpackedBytes: number;
	fileListSha256: string;
}

export const privateFontPack: FontPack = {
	tag: "fonts-2026.12.29.1",
	name: "qcut-fonts-2026.12.29.1.zip",
	bytes: 272460855,
	sha256: "505328e66661242226c4ef962c724c5ff38b2a24e5959854c5202132127fc7b4",
	count: 147,
	unpackedBytes: 467685232,
	fileListSha256:
		"ef6d1c01146b92b6d6f49399b40e19143892c3ff6819bf2c93c60f83870e215e",
};

const fontFile = /^[a-f0-9]{64}\.(?:ttf|otf)$/;
const maxBytes = 128 * 1024 * 1024;

function matchesPack({ files, pack }: { files: string[]; pack: FontPack }) {
	return (
		files.length === pack.count &&
		files.every((file) => fontFile.test(file)) &&
		createHash("sha256")
			.update([...files].sort().join("\n"))
			.digest("hex") === pack.fileListSha256
	);
}

async function inspectFile({ path }: { path: string }) {
	try {
		const metadata = await lstat(path);
		if (!metadata.isFile())
			throw new Error("Expected a regular private font file.");
		return metadata;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
}

async function localMembers({
	root,
	pack,
	receipt,
}: {
	root: string;
	pack: FontPack;
	receipt: string;
}) {
	const path = join(root, receipt);
	const meta = await inspectFile({ path });
	// Extra user fonts may share the directory. A receipt identifies the pack, never proves its bytes.
	if (meta && meta.size <= pack.count * 69) {
		const members = (await readFile(path, "utf8")).split("\n");
		if (matchesPack({ files: members, pack })) return members;
	}
	const files = (await readdir(root)).filter((file) => fontFile.test(file));
	return matchesPack({ files, pack }) ? files : [];
}

export async function privateFontPackSummary({
	entries,
	root = jianyingPrivateFontRoot(),
	pack = privateFontPack,
}: {
	entries: ReadonlyArray<{ sha256: string; filePaths: string[] }>;
	root?: string;
	pack?: FontPack;
}) {
	const { count, bytes } = pack;
	if (entries.length < count) return { count, bytes, cached: false };
	const members = await localMembers({
		root,
		receipt: receiptName({ pack }),
		pack,
	}).catch(() => []);
	const catalog = new Map(
		entries.map(({ sha256, filePaths }) => [sha256, filePaths])
	);
	const cached =
		members.length === count &&
		members.every((file) =>
			catalog.get(file.slice(0, 64))?.includes(join(root, file))
		);
	return { count, bytes, cached };
}

function receiptName({ pack }: { pack: FontPack }) {
	return ".qcut-" + pack.fileListSha256;
}

function readMember({ root, file }: { root: string; file: string }) {
	return readPrivateJianyingFont({
		root,
		propagateReadErrors: true,
		sha256: file.slice(0, 64),
		format: file.endsWith(".ttf") ? "ttf" : "otf",
	});
}

async function verifyMembers({
	root,
	files,
	pack,
	signal,
}: {
	root: string;
	files: string[];
	pack: FontPack;
	signal?: AbortSignal;
}) {
	if (!matchesPack({ files, pack })) return false;
	const sizes = await mapWithConcurrency({
		items: files,
		limit: 1,
		task: async ({ item }) => {
			signal?.throwIfAborted();
			if (!(await inspectFile({ path: join(root, item) }))) return 0;
			const bytes = await readMember({ root, file: item });
			if (!bytes || bytes.length < 4) return 0;
			const signature = bytes.readUInt32BE(0);
			return signature === 0x00010000 ||
				signature === 0x4f54544f ||
				signature === 0x74727565
				? bytes.length
				: 0;
		},
	});
	return (
		!sizes.includes(0) &&
		sizes.reduce((sum, size) => sum + size, 0) === pack.unpackedBytes
	);
}

async function unpack({
	archive,
	destination,
	pack,
	signal,
}: {
	archive: string;
	destination: string;
	pack: FontPack;
	signal?: AbortSignal;
}) {
	const { default: extract } = await import("extract-zip");
	const names = new Set<string>();
	let total = 0;
	await extract(archive, {
		dir: destination,
		defaultFileMode: 0o600,
		onEntry: (entry) => {
			signal?.throwIfAborted();
			const { fileName, externalFileAttributes, uncompressedSize } = entry;
			const type = (externalFileAttributes >>> 16) & 0xf000;
			total += uncompressedSize;
			if (
				!fontFile.test(fileName) ||
				names.has(fileName) ||
				names.size >= pack.count ||
				(type !== 0 && type !== 0x8000) ||
				uncompressedSize <= 0 ||
				uncompressedSize > maxBytes ||
				total > pack.unpackedBytes
			) {
				throw new Error("Invalid private font archive entry.");
			}
			names.add(fileName);
		},
	});
	const files = [...names].sort();
	if (!(await verifyMembers({ root: destination, files, pack, signal })))
		throw new Error("Private font inventory or checksum mismatch.");
	return files;
}

export async function installPrivateFonts({
	root = jianyingPrivateFontRoot(),
	pack = privateFontPack,
	offline = process.env.QCUT_FONT_OFFLINE === "1",
	fetchAsset = downloadAsset,
	signal,
}: {
	root?: string;
	pack?: FontPack;
	offline?: boolean;
	fetchAsset?: typeof downloadAsset;
	signal?: AbortSignal;
} = {}) {
	signal?.throwIfAborted();
	const parent = dirname(root);
	await checkCachePath({ cache: dirname(parent), root });
	const receipt = receiptName({ pack });
	const result = { tag: pack.tag, count: pack.count };
	const members = await localMembers({ root, receipt, pack }).catch(
		(error: unknown) => {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
			throw error;
		}
	);
	if (await verifyMembers({ root, files: members, pack, signal }))
		return { ...result, downloaded: false };
	if (offline)
		throw new PrivateFontOfflineError(
			"Offline: the private font pack is missing or damaged."
		);
	await mkdir(parent, { recursive: true, mode: 0o700 });
	const stage = await mkdtemp(join(await realpath(parent), ".font-install-"));
	try {
		const archive = await sourceFile({
			asset: pack,
			source: {
				cache: stage,
				offline,
				signal,
				fetchAsset: ({ asset, signal }) =>
					fetchAsset({ asset, signal, source: "fonts" }),
			},
		});
		const destination = join(stage, "verified");
		const files = await unpack({ archive, destination, pack, signal });
		await checkCachePath({ cache: dirname(parent), root });
		const existing = await Promise.all(
			files.map((file) => inspectFile({ path: join(root, file) }))
		);
		await writeFile(join(stage, receipt), files.join("\n"), {
			mode: 0o600,
			flag: "wx",
		});
		signal?.throwIfAborted();
		await mkdir(root, { recursive: true, mode: 0o700 });
		await mapWithConcurrency({
			items: files,
			limit: 1,
			task: async ({ item, index }) => {
				if (existing[index] && (await readMember({ root, file: item }))) return;
				await rename(join(destination, item), join(root, item));
			},
		});
		await rename(join(stage, receipt), join(root, receipt));
		return { ...result, downloaded: true };
	} finally {
		await rm(stage, { recursive: true, force: true });
	}
}
