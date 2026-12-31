import { createHash } from "node:crypto";
import type {
	AssetRange,
	downloadAsset,
	ReleaseAsset,
} from "../../../model-manager/release.js";
import { ReleaseGalleryError, withErrorCode } from "./errors.js";
import type { ReleaseSlice } from "./release-index.js";

export type DownloadAsset = typeof downloadAsset;

/**
 * Starts a download and reports how much of it has arrived, from 0 to 1. A
 * refused download and one that broke off half way get different codes.
 */
export async function openReleaseStream({
	asset,
	download,
	onFraction,
	range,
}: {
	asset: ReleaseAsset;
	download: DownloadAsset;
	onFraction: (fraction: number) => void;
	range?: AssetRange;
}): Promise<AsyncGenerator<Buffer>> {
	const stream = await withErrorCode({
		fallback: "release-mismatch",
		run: () => download({ asset, range, source: "stickers" }),
	});
	const total = range?.bytes ?? asset.bytes;
	async function* chunks(): AsyncGenerator<Buffer> {
		let received = 0;
		try {
			for await (const chunk of stream) {
				received += chunk.length;
				onFraction(Math.min(received / total, 1));
				yield chunk as Buffer;
			}
		} catch {
			throw new ReleaseGalleryError({ code: "interrupted" });
		}
	}
	return chunks();
}

/** Returns nothing when the server sent more or less than was asked for. */
async function readRange({
	asset,
	download,
	onFraction,
	range,
}: {
	asset: ReleaseAsset;
	download: DownloadAsset;
	onFraction: (fraction: number) => void;
	range: AssetRange;
}): Promise<Buffer | undefined> {
	const stream = await openReleaseStream({
		asset,
		download,
		onFraction,
		range: range.bytes === asset.bytes ? undefined : range,
	});
	const bytes = Buffer.alloc(range.bytes);
	let received = 0;
	for await (const chunk of stream) {
		// Leaving the loop also stops the download.
		if (received + chunk.length > bytes.length) return undefined;
		received += chunk.copy(bytes, received);
	}
	return received === bytes.length ? bytes : undefined;
}

function matches({
	bytes,
	sha256,
}: {
	bytes: Uint8Array;
	sha256: string;
}): boolean {
	return createHash("sha256").update(bytes).digest("hex") === sha256;
}

/**
 * Returns nothing unless every file has its own expected digest. Each file is
 * copied: IPC sends the whole buffer behind a view, which would hand the
 * renderer everything else in the pack.
 */
function cutFiles({
	bytes,
	slices,
	start,
}: {
	bytes: Buffer;
	slices: ReleaseSlice[];
	start: number;
}): Uint8Array[] | undefined {
	const files = slices.map(({ bytes: length, offset }) => {
		const position = offset - start;
		return new Uint8Array(bytes.subarray(position, position + length));
	});
	const isVerified = slices.every(({ sha256 }, position) =>
		matches({ bytes: files[position], sha256 })
	);
	return isVerified ? files : undefined;
}

/**
 * Reads files from one pack in a single request. Memory use never exceeds the
 * pack, and only bytes that match their digest are returned.
 */
export async function readPackFiles({
	download,
	onFraction,
	pack,
	slices,
}: {
	download: DownloadAsset;
	onFraction: (fraction: number) => void;
	pack: ReleaseAsset;
	slices: ReleaseSlice[];
}): Promise<Uint8Array[]> {
	const start = Math.min(...slices.map(({ offset }) => offset));
	const end = Math.max(...slices.map(({ offset, bytes }) => offset + bytes));
	const part = await readRange({
		asset: pack,
		download,
		onFraction,
		range: { start, bytes: end - start },
	});
	const files = part && cutFiles({ bytes: part, slices, start });
	if (files) return files;

	// The range may have been ignored on the way. The whole pack can still be checked.
	const whole = await readRange({
		asset: pack,
		download,
		onFraction,
		range: { start: 0, bytes: pack.bytes },
	});
	const wholeFiles =
		whole && matches({ bytes: whole, sha256: pack.sha256 })
			? cutFiles({ bytes: whole, slices, start: 0 })
			: undefined;
	if (!wholeFiles) throw new ReleaseGalleryError({ code: "integrity" });
	return wholeFiles;
}
