import { openFrameWorker } from "./lumi-session.js";
import { lumiBinary } from "./lumi-host.js";
import { decodeMaterialTextures, type Premultiply } from "./screen-asset.js";
import { openTextureSequences, type TextureSequence } from "./seek-stream.js";
import { openLayerClips, type ClipPin } from "./layer-video.js";
import type { GraphSession } from "./seek-graph.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { compositionTime, createPlateClock, remap } from "./plate.js";

interface LayerTiming {
	activeUntil?: number;
	duration?: number;
	loopStart?: number;
	speed?: number;
	initialSpeed?: number;
	primeOnce?: boolean;
	wrapAtEnd?: boolean;
}
// Rounding the slider to float before taking the remainder changes late Bezier segments.
export function layerSpeed({
	speed,
	initialSpeed = 1,
}: Pick<LayerTiming, "speed" | "initialSpeed">) {
	return speed === undefined ? initialSpeed : 0.5 + 1.5 * speed;
}
interface LayerClip extends ClipPin {
	keyDuration?: number;
	sourceOffset?: number;
	loop?: boolean;
	endHold?: boolean;
	playableFrames?: number;
}

export const loopTrim = 0.00001;
export const trimmedCycle = 3 - loopTrim;

// These managers exclude the last 10 µs from each composition loop.
// Keyframes and footage still span the full authored duration.
export function layerCycle({ kind }: Pick<GraphSession["profile"], "kind">) {
	switch (kind) {
		case "stitched-tunnel":
			return 30 - loopTrim;
		case "vinyl-memory":
		case "opening-stars":
		case "spring-bubbles":
		case "double-rays":
		case "amber-leak":
		case "floating-frame":
		case "color-quad":
		case "countdown-two":
		case "finder-push":
		case "fullscreen-switch":
		case "color-afterimages":
		case "bent-glitch":
		case "focus-dispersion":
		case "fluorescent-sky":
			return trimmedCycle;
		default:
			return 3;
	}
}

export function layerVideoClock({
	clip,
	timing,
	frameRate,
}: {
	clip: LayerClip;
	timing: LayerTiming;
	frameRate: number;
}) {
	const { playableFrames: frames = clip.frames } = clip;
	if (!Number.isSafeInteger(frames) || frames < 1 || frames > clip.frames)
		throw new Error("Invalid video layer duration.");
	return createPlateClock({
		profile: {
			...clip,
			frames,
			initialSpeed: layerSpeed(timing),
			cycleDuration: timing.duration ?? 3,
		},
		loopStart: timing.loopStart,
		primeOnce: timing.primeOnce,
		wrapAtEnd: timing.wrapAtEnd,
		frameRate,
	});
}
export function layerSequenceIndex({
	time,
	cycle,
	fps,
	frames,
}: {
	time: number;
	cycle: number;
	fps: number;
	frames: number;
}) {
	// The end guard shortens the composition loop only. The sequence track still spans its authored keys.
	return imageIndex({
		time,
		span: cycle === trimmedCycle ? 3 : cycle,
		fps,
		frames,
	});
}

export function imageIndex({
	time,
	span,
	fps,
	frames,
	loop = false,
	offset = 0,
}: {
	time: number;
	span: number;
	fps: number;
	frames: number;
	loop?: boolean;
	offset?: number;
}) {
	const t = remap({ progress: (time + offset) / span }) * span;
	const position = Math.floor(Math.fround(t + 0.5 / fps) * fps);
	return loop ? position % frames : Math.min(frames - 1, position);
}

function selectAnimation({
	sequence,
	width,
	height,
}: {
	sequence: TextureSequence;
	width: number;
	height: number;
}) {
	if (sequence.strips.length !== 2) return sequence;
	const portrait = width / height < 0.875;
	return { ...sequence, strips: [sequence.strips[portrait ? 1 : 0]] };
}

export interface LayerSession extends GraphSession {
	frameRate: number;
	values: readonly (number | undefined)[];
}
export function layerElapsed({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	return (Math.round(seconds * 1e6) / 1e6) * speed;
}
export function pastLayerEnd({
	seconds,
	speed,
	activeUntil,
}: {
	seconds: number;
	speed: number;
	activeUntil: number;
}) {
	return layerElapsed({ seconds, speed }) > activeUntil;
}
export async function openLayerSession({
	profile,
	width,
	height,
	frameRate,
	data,
	signal,
	graph,
	captureLayer,
	atlases = [],
	clips = profile.clips ?? [],
	timing: requestedTiming = {},
	localTime = compositionTime,
	images,
	video,
	premultiply,
}: GraphSession & {
	graph: LayerGraph;
	captureLayer?: number;
	atlases?: readonly { width: number; height: number; pixels: Buffer }[];
	premultiply?: Premultiply;
	frameRate: number;
	clips?: readonly LayerClip[];
	timing?: LayerTiming;
	localTime?: typeof compositionTime;
	images?: (frame: FrameTime) => number[];
	video?: (frame: FrameTime) => number[];
}) {
	for (const { width: columns, height: rows, pixels } of atlases) {
		if (
			!Number.isInteger(columns) ||
			!Number.isInteger(rows) ||
			columns < 1 ||
			rows < 1 ||
			columns > 4096 ||
			rows > 4096 ||
			pixels.length !== columns * rows * 4
		)
			throw new RangeError("Invalid effect data texture.");
	}
	const { duration: cycle = layerCycle(profile), loopStart = 0 } =
		requestedTiming;
	const timing = { ...requestedTiming, duration: cycle };
	const speed = layerSpeed(timing);
	const { activeUntil } = timing;
	const selected = (profile.streams ?? []).map((sequence) =>
		selectAnimation({ sequence, width, height })
	);
	const [file, stills, streams] = await Promise.all([
		lumiBinary(),
		decodeMaterialTextures({ profile, signal, data, premultiply }),
		openTextureSequences({
			profile: { ...profile, streams: selected },
			width,
			height,
			signal,
			nearest: true,
		}),
	]);
	const clocks = clips.map((clip) =>
		layerVideoClock({ clip, timing, frameRate })
	);
	const videos = await openLayerClips({ profile, clips, signal });
	try {
		const worker = openFrameWorker({
			width,
			height,
			file,
			signal: videos.signal,
			material: {
				textures: [
					...stills.textures,
					...(streams?.textures ?? []),
					...videos.textures,
					...atlases.map(({ width, height }) => ({ width, height })),
				],
				passes: graph.passes,
				history:
					captureLayer === undefined
						? undefined
						: [{ source: captureLayer, depth: 1, stride: 1, indexed: true }],
				extendedClock: true,
				clockSlots: graph.clockSlots,
			},
			pixels: [
				...stills.pixels,
				...atlases.map((t) => t.pixels),
				...graph.geometry,
			],
			bypass:
				activeUntil === undefined
					? undefined
					: ({ seconds }) => pastLayerEnd({ seconds, speed, activeUntil }),
			prepare: async ({ seconds, duration, spectrum }) => {
				const elapsed = layerElapsed({ seconds, speed });
				const time = localTime({ elapsed, cycle, speed, loopStart });
				const frame = { seconds, duration, time, spectrum };
				const clocksData = graph.timing(frame);
				const timing =
					captureLayer === undefined
						? clocksData
						: Buffer.concat([clocksData, Buffer.from([1])]);
				const indices = images
					? images(frame)
					: selected.map(({ strips, fps }) =>
							layerSequenceIndex({ time, cycle, fps, frames: strips[0].frames })
						);
				const clips = await videos.prepare({
					indices: video
						? video(frame)
						: clocks.map((clock) => clock({ seconds }).index),
				});
				const updates = streams
					? await streams.prepare({ indices, seconds, timing })
					: [timing];
				clips.commit();
				return [...updates, ...clips.packets];
			},
		});
		return {
			draw: worker.draw,
			async close() {
				try {
					await worker.close();
				} finally {
					await videos.close();
				}
			},
		};
	} catch (error) {
		await videos.close();
		throw error;
	}
}
