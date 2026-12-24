import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MaterialPin } from "./screen-asset.js";
import { readEffectAsset } from "./texture-asset.js";
import { openVideoTexture } from "./video-texture.js";

export interface ClipPin extends MaterialPin {
	width: number;
	height: number;
	frames: number;
	fps: number;
	packed?: boolean;
}
// Only the video runs at the slider rate. The three-second composition
// resets the key, while the decoder only primes on the first traversal.
export function keyedPlateFrame({
	seconds,
	sourceTime,
	rate,
	clip,
}: {
	seconds: number;
	sourceTime: number;
	rate: number;
	clip: Pick<ClipPin, "fps" | "frames">;
}) {
	const index = sourceTime * rate * clip.fps;
	const prime = seconds < 3 && index < clip.frames;
	return Math.max(0, (Math.floor(index) % clip.frames) - Number(prime));
}
interface ClipProfile {
	effectId: string;
	packageHash: string;
	clips?: readonly ClipPin[];
}

async function readClip({
	profile,
	clip,
	signal,
}: {
	profile: ClipProfile;
	clip: ClipPin;
	signal?: AbortSignal;
}) {
	return readEffectAsset({
		effectId: profile.effectId,
		packageHash: profile.packageHash,
		segments: clip.file.split("/"),
		size: clip.size,
		sha256: clip.sha256,
		signal,
	});
}
export async function hasLayerClips({ profile }: { profile: ClipProfile }) {
	if (!profile.clips?.length) return true;
	return (
		await Promise.all(
			profile.clips.map(async (clip) =>
				Boolean(await readClip({ profile, clip }))
			)
		)
	).every(Boolean);
}

export async function openLayerClips({
	profile,
	clips,
	signal,
}: {
	profile: ClipProfile;
	clips: readonly ClipPin[];
	signal: AbortSignal;
}) {
	signal.throwIfAborted();
	const directory = clips.length
		? await mkdtemp(join(tmpdir(), "qcut-layers-"))
		: undefined;
	const decoders: ReturnType<typeof openVideoTexture>[] = [];
	const controller = new AbortController();
	const active = AbortSignal.any([controller.signal, signal]);
	const stop = async () => {
		controller.abort();
		await Promise.all(decoders.map(({ completion }) => completion));
		if (directory)
			await rm(directory, { force: true, recursive: true, maxRetries: 3 });
	};
	try {
		if (directory) {
			const files = await Promise.allSettled(
				clips.map(async (clip, i) => {
					const bytes = await readClip({ profile, clip, signal: active });
					if (!bytes) throw new Error("Missing or invalid layer video.");
					const filename = join(directory, i + ".mp4");
					await writeFile(filename, bytes, { flag: "wx", signal: active });
					return filename;
				})
			);
			const paths = files.map((result) => {
				if (result.status === "rejected") throw result.reason;
				return result.value;
			});
			for (const [i, filename] of paths.entries()) {
				const { width, height, frames } = clips[i];
				decoders.push(
					openVideoTexture({
						filename,
						active,
						count: frames,
						frameBytes: width * height * 1.5,
						cacheBytes: (64 * 1024 * 1024) / clips.length,
					})
				);
			}
		}
		active.throwIfAborted();
		let current: number[] = [];
		const changed = Buffer.of(1),
			same = Buffer.of(0);
		return {
			signal: active,
			textures: clips.map(({ width, height, packed }) => ({
				width,
				height,
				packed,
				yuv420p: true,
				stream: true,
			})),
			async prepare({ indices }: { indices: number[] }) {
				active.throwIfAborted();
				if (indices.length !== decoders.length)
					throw new Error("Missing video frame index.");
				const chunks = await Promise.all(
					decoders.map(async (decoder, i) => {
						const index = indices[i];
						return index === current[i]
							? [same]
							: [changed, await decoder.read({ index })];
					})
				);
				active.throwIfAborted();
				return {
					packets: chunks.flat(),
					commit: () => {
						current = indices;
					},
				};
			},
			close: stop,
		};
	} catch (error) {
		await stop();
		throw error;
	}
}
