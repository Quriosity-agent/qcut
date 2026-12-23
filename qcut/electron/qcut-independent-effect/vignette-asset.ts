import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";
import { independentEffectLibrary, VIGNETTE } from "./profiles.js";
import { vignetteTextureName } from "./vignette.js";

// The five aspect-specific PNGs in this revision have identical bytes.
const EXPECTED_PNG =
	"54e5c8cb0167e4e96e02f9e255e0422b49840d90e14d1578d0b323405709acd6";
async function maskPng({
	name,
	signal,
}: {
	name: string;
	signal?: AbortSignal;
}) {
	const root = qcutManagedEffectPackageRoot();
	if (!root) return null;
	const file = path.join(
		root,
		VIGNETTE.effectId,
		VIGNETTE.packageHash,
		"amazingfeature",
		"texture",
		"fullScreen",
		name
	);
	const info = await lstat(file).catch(() => null);
	if (!info?.isFile() || info.size !== 39978) return null;
	const bytes = await readFile(file, { signal }).catch(() => null);
	signal?.throwIfAborted();
	return bytes &&
		createHash("sha256").update(bytes).digest("hex") === EXPECTED_PNG
		? bytes
		: null;
}

export async function discoverIndependentEffects() {
	const ready = await Promise.all(
		["9-16", "3-4", "1-1", "4-3", "16-9"].map((ratio) =>
			maskPng({ name: ratio + ".png" })
		)
	);
	return independentEffectLibrary({ vignetteInstalled: ready.every(Boolean) });
}

export async function decodeVignette({
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const bytes = await maskPng({
		name: vignetteTextureName({ width, height }),
		signal,
	});
	if (!bytes) throw new Error("Missing or invalid local QCut vignette mask.");
	const decoder = startFilterLabFfmpeg({
		signal,
		args: [
			"-f",
			"image2pipe",
			"-vcodec",
			"png",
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
	const texture = Buffer.concat(chunks);
	if (texture.length !== 720 * 720 * 4)
		throw new Error("Invalid vignette texture dimensions.");
	return { texture, textureWidth: 720, textureHeight: 720 };
}
