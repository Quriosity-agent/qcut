// @vitest-environment node
import { createHash } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	installPrivateFonts,
	PrivateFontOfflineError,
	privateFontPackSummary,
} from "../jianying-font/private-font-pack";

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return { ...actual, readFile: vi.fn(actual.readFile) };
});

const digest = ({ value }: { value: Buffer | string }) =>
	createHash("sha256").update(value).digest("hex");
const ttf = Buffer.from([0, 1, 0, 0, 1]);
const otf = Buffer.from("OTTO-test");
const first = digest({ value: ttf }) + ".ttf";
const second = digest({ value: otf }) + ".otf";

async function fixture({
	name = first,
	content = ttf,
	symlinkEntry = false,
} = {}) {
	const zip = new JSZip();
	zip.file(name, content, {
		unixPermissions: symlinkEntry ? 0o120777 : 0o100600,
	});
	zip.file(second, otf, { unixPermissions: 0o100600 });
	const data = await zip.generateAsync({
		type: "nodebuffer",
		platform: "UNIX",
		compression: "DEFLATE",
	});
	const pack = {
		tag: "test-fonts",
		name: "test.zip",
		bytes: data.length,
		sha256: digest({ value: data }),
		count: 2,
		unpackedBytes: ttf.length + otf.length,
		fileListSha256: digest({ value: [first, second].sort().join("\n") }),
	};
	return { pack, fetchAsset: vi.fn(async () => Readable.from([data])) };
}

describe("Private font installation", () => {
	let folder: string;
	let root: string;
	beforeEach(async () => {
		folder = await mkdtemp(join(tmpdir(), "font-pack-"));
		root = join(folder, "PrivateAssets", "JianyingFonts");
	});
	afterEach(async () => {
		await rm(folder, { recursive: true, force: true });
	});

	it("installs only verified fonts, preserves unrelated files and verifies extra caches offline", async () => {
		const request = await fixture();
		await mkdir(root, { recursive: true });
		const extra = join(root, "e".repeat(64) + ".ttf");
		await writeFile(extra, "mine");
		const result = await installPrivateFonts({
			root,
			...request,
			offline: false,
		});
		expect(result).toEqual({ tag: "test-fonts", count: 2, downloaded: true });
		expect(request.fetchAsset).toHaveBeenCalledWith(
			expect.objectContaining({ source: "fonts" })
		);
		expect(await readFile(join(root, first))).toEqual(ttf);
		expect(await readFile(join(root, second))).toEqual(otf);
		expect(await readFile(extra, "utf8")).toEqual("mine");
		const entries = [first, second].map((file) => ({
			sha256: file.slice(0, 64),
			filePaths: [join(root, file)],
		}));
		expect(
			await privateFontPackSummary({ root, pack: request.pack, entries })
		).toEqual({
			cached: true,
			count: 2,
			bytes: request.pack.bytes,
		});
		entries[1].filePaths = [join(folder, second)];
		expect(
			await privateFontPackSummary({ root, pack: request.pack, entries })
		).toMatchObject({ cached: false });
		expect(await readdir(join(folder, "PrivateAssets"))).toEqual([
			"JianyingFonts",
		]);
		expect(
			await installPrivateFonts({ root, ...request, offline: true })
		).toMatchObject({ downloaded: false });
		expect(request.fetchAsset).toHaveBeenCalledTimes(1);
	});

	it("does not need a receipt or a login for an intact existing cache", async () => {
		const request = await fixture();
		await mkdir(root, { recursive: true });
		await writeFile(join(root, first), ttf);
		await writeFile(join(root, second), otf);
		expect(await installPrivateFonts({ root, ...request })).toMatchObject({
			downloaded: false,
		});
		expect(request.fetchAsset).not.toHaveBeenCalled();
	});

	it.each([
		{ offline: true },
		{ offline: false },
	])("propagates denied font reads without attempting a download (offline=$offline)", async ({
		offline,
	}) => {
		const request = await fixture();
		await mkdir(root, { recursive: true });
		await writeFile(join(root, first), ttf);
		await writeFile(join(root, second), otf);
		const denied = Object.assign(new Error("denied"), { code: "EACCES" });
		vi.mocked(readFile).mockRejectedValueOnce(denied);
		await expect(
			installPrivateFonts({ root, ...request, offline })
		).rejects.toBe(denied);
		expect(request.fetchAsset).not.toHaveBeenCalled();
	});

	it("checks content even with a valid receipt and repairs corruption after an explicit retry", async () => {
		const request = await fixture();
		await installPrivateFonts({ root, ...request, offline: false });
		await writeFile(join(root, first), Buffer.alloc(ttf.length));
		await expect(
			installPrivateFonts({ root, ...request, offline: true })
		).rejects.toBeInstanceOf(PrivateFontOfflineError);
		expect(request.fetchAsset).toHaveBeenCalledTimes(1);
		await installPrivateFonts({ root, ...request, offline: false });
		expect(await readFile(join(root, first))).toEqual(ttf);
		expect(request.fetchAsset).toHaveBeenCalledTimes(2);
	});

	it.each([
		{ name: "unknown.ttf" },
		{ name: "folder/" + first },
		{ content: Buffer.alloc(ttf.length) },
		{ symlinkEntry: true },
	])("rejects untrusted entries before any publication", async (input) => {
		const request = await fixture(input);
		await expect(
			installPrivateFonts({ root, ...request, offline: false })
		).rejects.toThrow();
		expect(await readdir(join(folder, "PrivateAssets"))).toEqual([]);
	});

	it("rejects the wrong archive hash, a failed permission check and a short transfer", async () => {
		const request = await fixture();
		const call = { root, ...request, offline: false };
		await expect(
			installPrivateFonts({
				...call,
				pack: { ...request.pack, sha256: "a".repeat(64) },
			})
		).rejects.toThrow("SHA-256");
		request.fetchAsset.mockRejectedValueOnce(new Error("access denied"));
		await expect(installPrivateFonts(call)).rejects.toThrow("access denied");
		request.fetchAsset.mockResolvedValueOnce(
			Readable.from([Buffer.from("short")])
		);
		await expect(installPrivateFonts(call)).rejects.toThrow("SHA-256");
		expect(await readdir(join(folder, "PrivateAssets"))).toEqual([]);
	});

	it("does no network I/O for offline, cancelled or in-repository installs", async () => {
		const request = await fixture();
		await expect(
			installPrivateFonts({ root, ...request, offline: true })
		).rejects.toBeInstanceOf(PrivateFontOfflineError);
		await expect(
			installPrivateFonts({ root, ...request, signal: AbortSignal.abort() })
		).rejects.toThrow();
		await mkdir(join(folder, ".git"));
		await expect(
			installPrivateFonts({ root, ...request, offline: false })
		).rejects.toThrow("Git worktrees");
		expect(request.fetchAsset).not.toHaveBeenCalled();
	});

	it.skipIf(process.platform === "win32")(
		"refuses symlinked files before publishing any font",
		async () => {
			await mkdir(root, { recursive: true });
			const outside = join(folder, "mine");
			await writeFile(outside, "keep");
			await symlink(outside, join(root, second));
			await expect(
				installPrivateFonts({ root, ...(await fixture()), offline: false })
			).rejects.toThrow("regular private font");
			expect(await readFile(outside, "utf8")).toBe("keep");
			expect(await readdir(root)).toEqual([second]);
		}
	);
});
