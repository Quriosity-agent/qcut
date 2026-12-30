import {
	lstat,
	mkdir,
	readdir,
	readFile,
	rename,
	symlink,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFileCache } from "../release-gallery/file-cache";
import type { ReleaseFile } from "../release-gallery/release-index";
import {
	createRelease,
	createTemporaryFolder,
	sha256,
} from "./fixtures/release-gallery";

const { files } = createRelease();
const bytes = new Uint8Array(files.original);
const file: ReleaseFile = {
	asset: {
		pack: 0,
		offset: 0,
		bytes: bytes.byteLength,
		sha256: sha256({ bytes }),
	},
	fileName: "示例.png",
	mimeType: "image/png",
};
const prefix = file.asset.sha256.slice(0, 2);

describe("Private sticker file cache", () => {
	let folder: Awaited<ReturnType<typeof createTemporaryFolder>>;
	let outside: string;
	let root: string;
	let path: string;

	beforeEach(async () => {
		folder = await createTemporaryFolder();
		outside = join(folder.path, "outside");
		root = join(folder.path, "cache");
		path = join(root, "files", prefix, file.asset.sha256);
		await Promise.all([mkdir(outside), mkdir(root)]);
	});
	afterEach(() => folder.remove());

	it("stores verified bytes under their digest only", async () => {
		const cache = createFileCache({ root });
		expect(await cache.has({ file })).toBe(false);
		expect(await cache.read({ file })).toBeUndefined();

		await cache.store({ bytes, file });

		expect(await cache.has({ file })).toBe(true);
		expect(await cache.read({ file })).toEqual(bytes);
		expect(await readdir(root, { recursive: true })).toEqual(
			expect.arrayContaining([
				"files",
				join("files", prefix),
				join("files", prefix, file.asset.sha256),
			])
		);
		expect(await readdir(dirname(path))).toEqual([file.asset.sha256]);
	});

	it.each([
		["changed bytes", new Uint8Array(bytes).fill(9, 20), file],
		["missing bytes", bytes.slice(1), file],
		["another file type", bytes, { ...file, mimeType: "image/gif" as const }],
	])("refuses %s before touching the disk", async (_label, content, target) => {
		const cache = createFileCache({ root });
		await expect(
			cache.store({ bytes: content, file: target })
		).rejects.toMatchObject({ code: "integrity" });
		expect(await readdir(root)).toEqual([]);
	});

	it.each([
		"root",
		"files folder",
		"digest folder",
	])("never writes, renames or removes through a linked %s", async (level) => {
		const linked = {
			root,
			"files folder": join(root, "files"),
			"digest folder": join(root, "files", prefix),
		}[level] as string;
		// The target already holds the paths a write or a removal would hit.
		const target = join(outside, "target");
		const inside = path.slice(linked.length + 1);
		const existing = join(target, inside);
		await mkdir(dirname(existing), { recursive: true });
		await writeFile(existing, "keep");
		await mkdir(dirname(linked), { recursive: true });
		if (linked === root) await rename(root, join(folder.path, "moved"));
		await symlink(target, linked);

		const cache = createFileCache({ root });
		await expect(cache.store({ bytes, file })).rejects.toThrow();

		expect(await readFile(existing, "utf8")).toBe("keep");
		expect(await readdir(dirname(existing))).toEqual([file.asset.sha256]);
		expect((await lstat(linked)).isSymbolicLink()).toBe(true);
		expect(await cache.read({ file })).toBeUndefined();
	});

	it("refuses a root that sits behind a link", async () => {
		const alias = join(folder.path, "alias");
		await symlink(folder.path, alias);
		const cache = createFileCache({ root: join(alias, "cache") });
		await expect(cache.store({ bytes, file })).rejects.toThrow();
		expect(await readdir(root)).toEqual([]);
	});

	it("does not follow a link in place of the file itself", async () => {
		const target = join(outside, "target.png");
		await writeFile(target, bytes);
		await mkdir(dirname(path), { recursive: true });
		await symlink(target, path);

		const cache = createFileCache({ root });
		expect(await cache.has({ file })).toBe(false);
		expect(await cache.read({ file })).toBeUndefined();

		await writeFile(target, "keep");
		await cache.store({ bytes, file });
		expect(await readFile(target, "utf8")).toBe("keep");
		expect((await lstat(path)).isFile()).toBe(true);
		expect(await cache.read({ file })).toEqual(bytes);
	});

	it("treats a damaged file as missing and can replace it", async () => {
		const cache = createFileCache({ root });
		await cache.store({ bytes, file });
		await writeFile(path, new Uint8Array(bytes.byteLength));
		expect(await cache.read({ file })).toBeUndefined();
		await cache.store({ bytes, file });
		expect(await cache.read({ file })).toEqual(bytes);
	});

	it("leaves no partial file behind when the final step fails", async () => {
		// A folder in place of the file makes the rename fail.
		await mkdir(join(path, "blocked"), { recursive: true });
		const cache = createFileCache({ root });
		await expect(cache.store({ bytes, file })).rejects.toThrow();
		expect(await readdir(dirname(path))).toEqual([file.asset.sha256]);
	});

	it("lets several files share folders at the same time", async () => {
		const cache = createFileCache({ root });
		await Promise.all(
			Array.from({ length: 8 }, () => cache.store({ bytes, file }))
		);
		expect(await readdir(dirname(path))).toEqual([file.asset.sha256]);
	});
});
