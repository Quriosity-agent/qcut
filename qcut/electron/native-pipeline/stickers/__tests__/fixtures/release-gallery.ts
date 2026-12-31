import { createHash } from "node:crypto";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import type {
	AssetRange,
	ReleaseAsset,
} from "../../../../model-manager/release";
import type { DownloadAsset } from "../../release-gallery/pack-reader";

// Everything here is generated. No real sticker, thumbnail or catalog is used.

export const PNG_HEADER = [137, 80, 78, 71, 13, 10, 26, 10];
const GIF_HEADER = [...Buffer.from("GIF89a")];
const WEBM_HEADER = [
	0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d,
];

function syntheticFile({
	header,
	length,
	seed,
}: {
	header: number[];
	length: number;
	seed: number;
}): Buffer {
	const body = Array.from({ length }, (_, index) => (seed + index * 7) % 256);
	return Buffer.from([...header, ...body]);
}

export function sha256({ bytes }: { bytes: Uint8Array }): string {
	return createHash("sha256").update(bytes).digest("hex");
}

export function webpThumbnail({
	format = "VP8X",
	height = 96,
	padding = 0,
	width = 96,
}: {
	format?: "VP8 " | "VP8L" | "VP8X";
	height?: number;
	padding?: number;
	width?: number;
} = {}): string {
	const bytes = Buffer.alloc(30 + padding);
	bytes.write("RIFF", 0, "latin1");
	bytes.write("WEBP", 8, "latin1");
	bytes.write(format, 12, "latin1");
	if (format === "VP8 ") {
		bytes.writeUInt16LE(width, 26);
		bytes.writeUInt16LE(height, 28);
	} else if (format === "VP8L") {
		bytes.writeUInt32LE(((height - 1) << 14) | (width - 1), 21);
	} else {
		bytes.writeUIntLE(width - 1, 24, 3);
		bytes.writeUIntLE(height - 1, 27, 3);
	}
	return `data:image/webp;base64,${bytes.toString("base64")}`;
}

const animated = {
	kind: "animated",
	frameCount: 2,
	cycleDuration: 0.2,
	loop: true,
};

/** One original, a GIF, an image sequence and an alpha video, over two packs. */
export function createRelease() {
	const files = {
		original: syntheticFile({ header: PNG_HEADER, length: 40, seed: 1 }),
		gif: syntheticFile({ header: GIF_HEADER, length: 60, seed: 2 }),
		sequence: syntheticFile({ header: GIF_HEADER, length: 30, seed: 3 }),
		frameTwo: syntheticFile({ header: PNG_HEADER, length: 20, seed: 4 }),
		frameOne: syntheticFile({ header: PNG_HEADER, length: 25, seed: 5 }),
		video: syntheticFile({ header: GIF_HEADER, length: 35, seed: 6 }),
		alpha: syntheticFile({ header: WEBM_HEADER, length: 50, seed: 7 }),
	};
	const layout = [
		[files.original, files.gif, files.sequence, files.frameTwo, files.frameOne],
		[files.video, files.alpha],
	];
	const packs = layout.map((entries) => Buffer.concat(entries));
	const slice = ({ file }: { file: Buffer }) => {
		const pack = layout.findIndex((entries) => entries.includes(file));
		const before = layout[pack].slice(0, layout[pack].indexOf(file));
		return {
			pack,
			offset: before.reduce((total, { length }) => total + length, 0),
			bytes: file.length,
			sha256: sha256({ bytes: file }),
		};
	};
	const frame = ({ source, start }: { source: string; start: number }) => ({
		source,
		startSeconds: start,
		durationSeconds: 0.1,
	});
	const playOnce = { repeat: { kind: "infinite" }, completion: "freeze-last" };
	const reference = {
		batchId: "jianying-2026-01-02-batch-3-v2",
		categoryId: "201",
		categoryLabel: "示例参考",
		origin: "reference",
		thumbnail: webpThumbnail(),
	};
	const index = {
		version: 1,
		packs: packs.map((bytes, position) => ({
			name: `pack-000${position}.bin`,
			bytes: bytes.length,
			sha256: sha256({ bytes }),
		})),
		items: [
			{
				id: "sample-star",
				categoryId: "sample-shapes",
				categoryLabel: "示例图形",
				displayName: "示例星星",
				fileName: "sample-star.png",
				mimeType: "image/png",
				sourceKind: "static-image",
				playback: { kind: "static" },
				thumbnail: webpThumbnail({ height: 64 }),
				origin: "qcut",
				asset: slice({ file: files.original }),
			},
			{
				...reference,
				id: "9001",
				displayName: "示例动图",
				fileName: "示例 动图.gif",
				mimeType: "image/gif",
				sourceKind: "direct-gif",
				playback: animated,
				asset: slice({ file: files.gif }),
			},
			{
				...reference,
				id: "9002",
				displayName: "示例序列",
				fileName: "sequence.gif",
				mimeType: "image/gif",
				sourceKind: "png-sequence",
				playback: animated,
				asset: slice({ file: files.sequence }),
				runtimePackage: {
					descriptor: {
						kind: "png-sequence",
						cycleDurationSeconds: 0.2,
						frames: [
							frame({ source: "frames/1.png", start: 0 }),
							frame({ source: "frames/2.png", start: 0.1 }),
						],
						...playOnce,
					},
					// Not sorted on purpose: import names resources by position.
					resources: [
						{
							resourceName: "frames/2.png",
							fileName: "2.png",
							mimeType: "image/png",
							asset: slice({ file: files.frameTwo }),
						},
						{
							resourceName: "frames/1.png",
							fileName: "1.png",
							mimeType: "image/png",
							asset: slice({ file: files.frameOne }),
						},
					],
				},
			},
			{
				...reference,
				id: "9003",
				categoryId: "202",
				categoryLabel: "示例视频",
				displayName: "示例透明视频",
				fileName: "video.gif",
				mimeType: "image/gif",
				sourceKind: "alpha-video",
				playback: animated,
				asset: slice({ file: files.video }),
				runtimePackage: {
					descriptor: {
						kind: "alpha-video",
						source: "alpha.webm",
						sourceDurationSeconds: 0.2,
						cycleDurationSeconds: 0.2,
						layout: { kind: "embedded-alpha" },
						progressKeyframes: [
							{ atSeconds: 0, sourceProgress: 0, interpolation: "linear" },
							{ atSeconds: 0.2, sourceProgress: 1, interpolation: "linear" },
						],
						...playOnce,
					},
					resources: [
						{
							resourceName: "alpha.webm",
							fileName: "alpha.webm",
							mimeType: "video/webm",
							asset: slice({ file: files.alpha }),
						},
					],
				},
			},
		] satisfies [unknown, ...unknown[]],
	};
	return { files, index, packs };
}

/** Compresses an index and returns the pin that belongs to it. */
export function packIndex({ index }: { index: unknown }): {
	bytes: Buffer;
	pin: ReleaseAsset;
} {
	const bytes = gzipSync(Buffer.from(JSON.stringify(index), "utf8"));
	return {
		bytes,
		pin: {
			tag: "test-v1",
			name: "index-test.json.gz",
			bytes: bytes.length,
			sha256: sha256({ bytes }),
		},
	};
}

/** Stands in for the private release and records what was asked of it. */
export function createFakeDownload({
	assets,
	chunkBytes = 16,
	ignoreRange = false,
}: {
	assets: Record<string, Uint8Array>;
	chunkBytes?: number;
	ignoreRange?: boolean;
}) {
	const requests: Array<{ name: string; range?: AssetRange }> = [];
	const sent = { bytes: 0 };
	const download: DownloadAsset = async ({ asset, range, source }) => {
		if (source !== "stickers") throw new Error("Wrong release source");
		requests.push({ name: asset.name, ...(range && { range }) });
		const stored = Buffer.from(assets[asset.name]);
		const body =
			range && !ignoreRange
				? stored.subarray(range.start, range.start + range.bytes)
				: stored;
		function* chunks() {
			for (let start = 0; start < body.length; start += chunkBytes) {
				const chunk = body.subarray(start, start + chunkBytes);
				sent.bytes += chunk.length;
				yield chunk;
			}
		}
		return Readable.from(chunks(), { highWaterMark: 1, objectMode: false });
	};
	return { download, requests, sent };
}

/** Uses the canonical path, because the system temp folder can be a link. */
export async function createTemporaryFolder(): Promise<{
	path: string;
	remove: () => Promise<void>;
}> {
	const path = await realpath(
		await mkdtemp(join(tmpdir(), "qcut-release-gallery-"))
	);
	return { path, remove: () => rm(path, { recursive: true, force: true }) };
}
