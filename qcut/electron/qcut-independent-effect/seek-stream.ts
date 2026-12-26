import { createCanvas, loadImage } from "@napi-rs/canvas";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { prepareIndexedPalette, straightPalette } from "./palette-texture.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { sequenceFrameIndex } from "./sequence.js";
import { textureBytes } from "./sequence-material.js";
import {
	isSequenceInstalled,
	loadVerifiedSequence,
	type SequenceFiles,
} from "./sequence-stream.js";
import { textureCache } from "./texture-cache.js";

interface Strip extends Omit<SequenceFiles, "effectId" | "packageHash"> {
	width: number;
	height: number;
}
export interface TextureSequence {
	fps: number;
	indexed?: boolean;
	paletteAlpha?: boolean;
	straightAlpha?: boolean;
	rgbaAlpha?: boolean;
	uniformTiles?: boolean;
	hold?: boolean;
	pingPongFrom?: number;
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
	const strips = new Set(profile.streams.flatMap(({ strips }) => strips));
	const present = await Promise.all(
		Array.from(strips, (strip) =>
			isSequenceInstalled({ root, profile: { ...profile, ...strip } })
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
// Alternating time seeks keep two frame tables per player. Skipped invisible
// updates and backward seeks can leave both pointing in the same direction.
export function alternatingPlayback({
	frames,
	fps,
}: {
	frames: number;
	fps: number;
}) {
	const duration = Math.fround(frames / fps);
	if (
		!Number.isSafeInteger(frames) ||
		frames < 1 ||
		!(duration > 0) ||
		!Number.isFinite(duration)
	)
		throw new RangeError("Invalid sequence duration.");
	let last = 0;
	let reverse: boolean | undefined;
	let pending = false;
	return ({ seconds }: { seconds: number }) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid sequence time.");
		const cycle = Math.floor(seconds / duration + 1e-6);
		if (reverse === undefined) {
			reverse = cycle % 2 === 1;
			pending = !reverse;
		}
		if (cycle > last && (cycle - last) % 2 === 1) {
			reverse = pending;
			pending = cycle % 2 === 0;
		}
		last = cycle;
		const offset = Math.floor((seconds * frames) / duration + 1e-6) % frames;
		return reverse ? frames - 1 - offset : offset;
	};
}

export function streamIndex({
	seconds,
	fps,
	frames,
	speed = 1,
	indexed = false,
	hold = false,
	pingPongFrom,
}: {
	seconds: number;
	fps: number;
	frames: number;
	speed?: number;
	indexed?: boolean;
	hold?: boolean;
	pingPongFrom?: number;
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
	if (!indexed) {
		if (pingPongFrom !== undefined && pingPongFrom !== 0)
			throw new RangeError("Time-based sequence loops must start at zero.");
		// The clip duration includes both held endpoints on a return trip.
		const count = pingPongFrom === 0 ? frames * 2 : frames;
		const phase = sequenceFrameIndex({
			seconds,
			profile: { frames: count, fps, initialSpeed: speed, hold },
		});
		return phase < frames ? phase : count - 1 - phase;
	}
	const index = Math.floor((Math.round(seconds * 1e6) / 1e6) * fps * speed);
	if (pingPongFrom === undefined) return index % frames;
	if (
		!Number.isInteger(pingPongFrom) ||
		pingPongFrom < 0 ||
		pingPongFrom >= frames
	)
		throw new RangeError("Invalid sequence loop.");
	if (index < frames) return index;
	// The turnarounds repeat each endpoint, including the last frame of the intro.
	const length = frames - pingPongFrom;
	const phase = (index - frames) % (2 * length);
	return phase < length ? frames - 1 - phase : pingPongFrom + phase - length;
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
	const sequences = profile.streams ?? [];
	if (!sequences.length) return;
	// Repeated layers share immutable verified bytes. Decoding also depends on
	// the palette and alpha settings, so share a decoder only for the same preset.
	const unique = [...new Set(sequences)];
	const files = new Map<Strip, ReturnType<typeof loadVerifiedSequence>>();
	const perStripBytes = (32 * 1024 * 1024) / unique.length;
	const shared = {
		available: perStripBytes * unique.filter((s) => s.rgbaAlpha).length,
	};
	const readers = await Promise.all(
		unique.map(async (sequence) => {
			const { strips, fps, indexed, hold, pingPongFrom } = sequence;
			const strip = selectStrip({ strips, width, height, nearest });
			let verified = files.get(strip);
			if (!verified) {
				verified = loadVerifiedSequence({
					profile: { ...profile, ...strip },
					signal,
				});
				files.set(strip, verified);
			}
			const bytes = await verified;
			const pending = new Map<number, Promise<Buffer>>();
			const cache =
				strip.frames === 1
					? undefined
					: textureCache({
							width: strip.width,
							height: strip.height,
							sparse: !!sequence.rgbaAlpha,
							budget: sequence.rgbaAlpha
								? shared
								: { available: perStripBytes },
						});
			const canvas = sequence.rgbaAlpha
				? null
				: createCanvas(strip.width, strip.height);
			async function decode({ png }: { png: Buffer }) {
				// Indexed animation strips can contain individual true-color frames.
				if (
					!canvas ||
					((sequence.paletteAlpha || sequence.uniformTiles) && png[25] === 6)
				)
					return decodeLayerPng({
						png,
						width: strip.width,
						height: strip.height,
						uniformTiles: sequence.uniformTiles,
						signal,
					});
				const indexed = sequence.straightAlpha
					? straightPalette({ png })
					: undefined;
				const image = await loadImage(
					sequence.paletteAlpha
						? prepareIndexedPalette({ png })
						: (indexed?.indices ?? png)
				);
				signal.throwIfAborted();
				if (image.width !== strip.width || image.height !== strip.height)
					throw new Error("Invalid streamed material dimensions.");
				const context = canvas.getContext("2d");
				context.clearRect(0, 0, strip.width, strip.height);
				context.drawImage(image, 0, 0);
				const pixels = Buffer.from(canvas.data());
				return indexed ? indexed.expand({ pixels }) : pixels;
			}
			return {
				texture: { width: strip.width, height: strip.height, stream: true },
				async read({
					previous,
					seconds,
					requested,
				}: {
					previous: number;
					seconds: number;
					requested?: number;
				}) {
					const index =
						requested ??
						streamIndex({
							seconds,
							fps,
							frames: strip.frames,
							hold,
							pingPongFrom,
							indexed,
							speed,
						});
					if (
						!Number.isSafeInteger(index) ||
						index < 0 ||
						index >= strip.frames
					)
						throw new RangeError("Invalid requested texture frame.");
					if (previous === index) return { index, chunks: [Buffer.from([0])] };
					const hit = cache?.restore({ index });
					if (hit) return { index, chunks: [Buffer.from([1]), hit] };
					let work = pending.get(index);
					if (!work) {
						work = decode({ png: textureBytes({ png: bytes[index] }) })
							.then((frame) => {
								cache?.store({ index, frame });
								return frame;
							})
							.finally(() => pending.delete(index));
						pending.set(index, work);
					}
					const frame = await work;
					return { index, chunks: [Buffer.from([1]), frame] };
				},
			};
		})
	);
	const streams = sequences.map(
		(sequence) => readers[unique.indexOf(sequence)]
	);
	const cursors = sequences.map(() => -1);
	return {
		textures: streams.map((s) => s.texture),
		async prepare({
			seconds,
			timing,
			indices,
		}: {
			seconds: number;
			timing: Buffer;
			indices?: readonly number[];
		}) {
			signal.throwIfAborted();
			const updates = await Promise.all(
				streams.map((s, i) =>
					s.read({ previous: cursors[i], seconds, requested: indices?.[i] })
				)
			);
			// Advance all cursors together so a failed second decode leaves the worker in sync.
			for (const [i, update] of updates.entries()) cursors[i] = update.index;
			return [timing, ...updates.flatMap((u) => u.chunks)];
		},
	};
}
