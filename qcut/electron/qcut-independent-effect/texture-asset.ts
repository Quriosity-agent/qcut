import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";

export interface EffectAsset {
	segments: readonly string[];
	size: number;
	sha256: string;
}

export async function readEffectAssets({
	profile,
	assets,
	signal,
}: {
	profile: { effectId: string; packageHash: string };
	assets: readonly EffectAsset[];
	signal?: AbortSignal;
}) {
	const { effectId, packageHash } = profile;
	const files = await Promise.all(
		assets.map(({ segments, size, sha256 }) =>
			readEffectAsset({
				effectId,
				packageHash,
				segments: [...segments],
				size,
				sha256,
				signal,
			})
		)
	);
	if (files.every((file) => file !== null)) return files;
}

export async function readEffectAsset({
	effectId,
	packageHash,
	segments,
	size,
	sha256,
	signal,
}: {
	effectId: string;
	packageHash: string;
	segments: string[];
	size: number;
	sha256: string;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const root = qcutManagedEffectPackageRoot();
	if (!root) return null;
	const file = path.join(root, effectId, packageHash, ...segments);
	const info = await lstat(file).catch(() => null);
	signal?.throwIfAborted();
	if (!info?.isFile() || info.size !== size) return null;
	const bytes = await readFile(file, { signal }).catch(() => null);
	signal?.throwIfAborted();
	return bytes && createHash("sha256").update(bytes).digest("hex") === sha256
		? bytes
		: null;
}

export async function decodeEffectImage({
	bytes,
	pixels,
	signal,
}: {
	bytes: Buffer;
	pixels: number;
	signal: AbortSignal;
}) {
	signal.throwIfAborted();
	const decoder = startFilterLabFfmpeg({
		signal,
		args: [
			"-f",
			"image2pipe",
			"-vcodec",
			bytes.readUInt16BE(0) === 0xffd8 ? "mjpeg" : "png",
			"-i",
			"pipe:0",
			"-frames:v",
			"1",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"pipe:1",
		],
	});
	const chunks: Buffer[] = [];
	decoder.process.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
	await Promise.all([
		decoder.completion,
		pipeline([bytes], decoder.process.stdin, { signal }),
	]);
	signal.throwIfAborted();
	const rgba = Buffer.concat(chunks);
	if (rgba.length !== pixels * 4)
		throw new Error("Invalid effect texture dimensions.");
	return rgba;
}
export { decodeEffectImage as decodeEffectPng };
