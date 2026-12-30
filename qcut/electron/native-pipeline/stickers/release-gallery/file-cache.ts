import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
	hasExpectedMagic,
	readVerifiedLocalStickerFile,
	resolveRegularDirectory,
} from "../local-reference-catalog/filesystem.js";
import { ReleaseGalleryError } from "./errors.js";
import type { ReleaseFile } from "./release-index.js";

export interface FileCache {
	/** Compares the size only. `read` is what proves the content. */
	has(options: { file: ReleaseFile }): Promise<boolean>;
	/** Returns nothing when the file is missing, damaged or behind a link. */
	read(options: { file: ReleaseFile }): Promise<Uint8Array | undefined>;
	/** Checks the bytes before writing, and leaves nothing behind on failure. */
	store(options: { bytes: Uint8Array; file: ReleaseFile }): Promise<void>;
}

async function requireRealFolder({ path }: { path: string }): Promise<void> {
	const canonicalPath = await resolveRegularDirectory({
		directoryPath: path,
		label: "Sticker cache",
	});
	if (canonicalPath !== path)
		throw new Error("Sticker cache folder must not be behind a link");
}

async function createRealFolder({ path }: { path: string }): Promise<void> {
	try {
		await mkdir(path, { mode: 0o700 });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
	}
	await requireRealFolder({ path });
}

function isExpected({
	bytes,
	file: { asset, mimeType },
}: {
	bytes: Uint8Array;
	file: ReleaseFile;
}): boolean {
	return (
		bytes.byteLength === asset.bytes &&
		createHash("sha256").update(bytes).digest("hex") === asset.sha256 &&
		hasExpectedMagic({ bytes, mimeType })
	);
}

/**
 * Keeps downloaded files under their digest, so no name or ID reaches the disk.
 * `root` must be an existing canonical path.
 */
export function createFileCache({ root }: { root: string }): FileCache {
	const filesFolder = join(root, "files");

	function folderOf({ file }: { file: ReleaseFile }): string {
		return join(filesFolder, file.asset.sha256.slice(0, 2));
	}

	function pathOf({ file }: { file: ReleaseFile }): string {
		return join(folderOf({ file }), file.asset.sha256);
	}

	/**
	 * Checks each level from the root down. This has to run right before every
	 * write, rename and removal, because a linked folder would redirect it.
	 */
	async function checkFolders({ file }: { file: ReleaseFile }): Promise<void> {
		await requireRealFolder({ path: root });
		await createRealFolder({ path: filesFolder });
		await createRealFolder({ path: folderOf({ file }) });
	}

	return {
		has: async ({ file }) => {
			try {
				const stats = await lstat(pathOf({ file }));
				return stats.isFile() && stats.size === file.asset.bytes;
			} catch {
				return false;
			}
		},
		read: async ({ file }) => {
			try {
				return await readVerifiedLocalStickerFile({
					batchRoot: root,
					expectedByteSize: file.asset.bytes,
					expectedChecksumSha256: file.asset.sha256,
					filePath: pathOf({ file }),
					mimeType: file.mimeType,
					stickerId: file.asset.sha256,
				});
			} catch {
				return undefined;
			}
		},
		store: async ({ bytes, file }) => {
			if (!isExpected({ bytes, file }))
				throw new ReleaseGalleryError({ code: "integrity" });
			const path = pathOf({ file });
			const temporaryPath = `${path}.${randomUUID()}.tmp`;
			await checkFolders({ file });
			try {
				await writeFile(temporaryPath, bytes, { flag: "wx", mode: 0o600 });
				await checkFolders({ file });
				await rename(temporaryPath, path);
			} catch (error) {
				try {
					await checkFolders({ file });
					await rm(temporaryPath, { force: true });
				} catch {
					// The first failure is the one worth reporting.
				}
				throw error;
			}
		},
	};
}
