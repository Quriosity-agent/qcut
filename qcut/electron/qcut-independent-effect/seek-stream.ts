import { createCanvas, loadImage } from "@napi-rs/canvas";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { sequenceFrameIndex } from "./sequence.js";
import { textureBytes } from "./sequence-material.js";
import {
	isSequenceInstalled,
	loadVerifiedSequence,
	type SequenceFiles,
} from "./sequence-stream.js";

interface Strip extends Omit<SequenceFiles, "effectId" | "packageHash"> {
	width: number;
	height: number;
}
export interface TextureSequence {
	fps: number;
	indexed?: boolean;
	strips: readonly Strip[];
}
interface Profile {
	effectId: string;
	packageHash: string;
	streams?: readonly TextureSequence[];
}
export async function hasTextureSequences({ profile }: { profile: Profile }) {
	if (!profile.streams?.length) return true;
	const root = qcutManagedEffectPackageRoot();
	if (!root) return false;
	const present = await Promise.all(
		profile.streams.flatMap(({ strips }) =>
			strips.map((strip) =>
				isSequenceInstalled({ root, profile: { ...profile, ...strip } })
			)
		)
	);
	return present.every(Boolean);
}

export function selectStrip({
	strips,
	width,
	height,
	nearest = false,
}: {
	strips: readonly Strip[];
	width: number;
	height: number;
	nearest?: boolean;
}) {
	if (strips.length === 1) return strips[0];
	if (strips.length !== 5) throw new Error("Unexpected sequence layouts.");
	const aspect = width / height;
	if (nearest) {
		const ratios = [1, 0.75, 1.3333, 0.5625, 1.77777];
		const distances = ratios.map((r) => Math.abs(aspect - r));
		return strips[distances.indexOf(Math.min(...distances))];
	}
	if (aspect > 14 / 9) return strips[4];
	if (aspect > 7 / 6) return strips[2];
	if (aspect > 6 / 7) return strips[0];
	return aspect > 9 / 14 ? strips[1] : strips[3];
}
export function streamIndex({
	seconds,
	fps,
	frames,
	speed = 1,
	indexed = false,
}: {
	seconds: number;
	fps: number;
	frames: number;
	speed?: number;
	indexed?: boolean;
}) {
	if (
		!Number.isSafeInteger(frames) ||
		frames < 1 ||
		!Number.isFinite(fps) ||
		fps <= 0 ||
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(speed) ||
		speed < 0
	)
		throw new RangeError("Invalid sequence position.");
	// Only direct frame seeks bypass the float32 clip duration used by time seeks.
	if (!indexed)
		return sequenceFrameIndex({
			seconds,
			profile: { frames, fps, initialSpeed: speed },
		});
	return Math.floor((Math.round(seconds * 1e6) / 1e6) * fps * speed) % frames;
}

export async function openTextureSequences({
	profile,
	width,
	height,
	signal,
	speed,
	nearest,
}: {
	profile: Profile;
	width: number;
	height: number;
	signal: AbortSignal;
	speed?: number;
	nearest?: boolean;
}) {
	const streams = await Promise.all(
		(profile.streams ?? []).map(async ({ strips, fps, indexed }) => {
			const strip = selectStrip({ strips, width, height, nearest });
			const bytes = await loadVerifiedSequence({
				profile: { ...profile, ...strip },
				signal,
			});
			let previous = -1;
			const canvas = createCanvas(strip.width, strip.height);
			const context = canvas.getContext("2d");
			return {
				texture: { width: strip.width, height: strip.height, stream: true },
				async read({ seconds }: { seconds: number }) {
					const index = streamIndex({
						seconds,
						fps,
						frames: strip.frames,
						indexed,
						speed,
					});
					if (previous === index) return { index, chunks: [Buffer.from([0])] };
					const image = await loadImage(textureBytes({ png: bytes[index] }));
					signal.throwIfAborted();
					if (image.width !== strip.width || image.height !== strip.height)
						throw new Error("Invalid streamed material dimensions.");
					context.clearRect(0, 0, strip.width, strip.height);
					context.drawImage(image, 0, 0);
					return {
						index,
						chunks: [Buffer.from([1]), Buffer.from(canvas.data())],
					};
				},
				commit({ index }: { index: number }) {
					previous = index;
				},
			};
		})
	);
	if (!streams.length) return;
	return {
		textures: streams.map((s) => s.texture),
		async prepare({ seconds, timing }: { seconds: number; timing: Buffer }) {
			signal.throwIfAborted();
			const updates = await Promise.all(
				streams.map((s) => s.read({ seconds }))
			);
			// Advance all cursors together so a failed second decode leaves the worker in sync.
			for (const [i, update] of updates.entries()) streams[i].commit(update);
			return [timing, ...updates.flatMap((u) => u.chunks)];
		},
	};
}
