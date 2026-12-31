/**
 * Duration, dimensions, frame rate and alpha for project media, read with
 * ffprobe.
 *
 * The media list is a directory scan, so without this a caller sees files with
 * no length or size and has to run ffprobe itself before it can place a clip.
 * Results are cached by path, size and modification time, and a file ffprobe
 * cannot read simply keeps its fields empty: a listing must never fail because
 * one file is odd.
 *
 * @module electron/claude/handlers/claude-media-probe
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFprobePath } from "../../ffmpeg/utils.js";
import { videoAlphaFromStream } from "../../ffmpeg/video-alpha.js";
import {
	displayDimensions,
	displayRotation,
	primaryVideoStream,
	type VideoStreamOrientation,
} from "../../ffmpeg/video-orientation.js";
import type { MediaFile } from "../../types/claude-api";

const PROBE_TIMEOUT_MS = 15_000;
const MAX_CONCURRENT_PROBES = 4;
const MAX_CACHED_PROBES = 1000;

export interface MediaProbeFields {
	rotation?: number;
	duration?: number;
	width?: number;
	height?: number;
	fps?: number;
	/** Video only: codec, pixel format, WebM alpha_mode and the alpha verdict. */
	codec?: string;
	pixelFormat?: string;
	alphaMode?: number;
	hasAlpha?: boolean;
}

interface ProbeStream extends VideoStreamOrientation {
	codec_type?: string;
	codec_name?: string;
	pix_fmt?: string;
	width?: number;
	height?: number;
	avg_frame_rate?: string;
	r_frame_rate?: string;
	duration?: string;
	nb_frames?: string;
	/**
	 * Matroska/WebM keep stream lengths here, as "HH:MM:SS.nnnnnnnnn", and a
	 * VP8/VP9 stream's alpha flag.
	 */
	tags?: {
		DURATION?: string;
		alpha_mode?: string;
		ALPHA_MODE?: string;
		rotate?: string;
	};
}

const probeCache = new Map<string, Promise<MediaProbeFields | null>>();

function positiveNumber(value: unknown): number | undefined {
	const parsed = typeof value === "string" ? Number.parseFloat(value) : value;
	return typeof parsed === "number" && Number.isFinite(parsed) && parsed > 0
		? parsed
		: undefined;
}

/** "24000/1001" → 23.976…; "0/0" and garbage → undefined. */
function parseFrameRate(value: string | undefined): number | undefined {
	if (!value) return;
	const [numerator, denominator = "1"] = value.split("/");
	const rate = Number(numerator) / Number(denominator);
	return positiveNumber(rate);
}

/** "00:00:01.709000000" → 1.709; anything else → undefined. */
function parseClockDuration(value: string | undefined): number | undefined {
	const match = value?.match(/^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/);
	if (!match) return;
	const [, hours, minutes, seconds] = match;
	return positiveNumber(
		Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
	);
}

/** A stream's own length: its duration, else its Matroska DURATION tag. */
function streamDuration(stream: ProbeStream | undefined): number | undefined {
	return (
		positiveNumber(stream?.duration) ??
		parseClockDuration(stream?.tags?.DURATION)
	);
}

/**
 * Reads ffprobe's JSON. A video's duration comes from its video stream, not
 * the container: the container also spans a longer audio track, and placing
 * a clip by the container length leaves it overhanging its own picture. So
 * the container length is used only when there is no audio to lengthen it;
 * otherwise an unknown picture length stays unknown.
 */
export function parseMediaProbe({
	stdout,
	type,
}: {
	stdout: string;
	type: MediaFile["type"];
}): MediaProbeFields {
	const parsed = JSON.parse(stdout) as {
		format?: { duration?: string };
		streams?: ProbeStream[];
	};
	const streams = parsed.streams ?? [];
	const video = primaryVideoStream({ streams });
	const audio = streams.find((stream) => stream.codec_type === "audio");
	const containerDuration = positiveNumber(parsed.format?.duration);

	if (type === "audio") {
		const duration = streamDuration(audio) ?? containerDuration;
		return duration ? { duration } : {};
	}

	const fields: MediaProbeFields = {};
	const width = positiveNumber(video?.width);
	const height = positiveNumber(video?.height);
	if (width && height) {
		fields.width = width;
		fields.height = height;
	}
	if (type === "video") {
		if (video) fields.rotation = displayRotation({ stream: video });
		const fps =
			parseFrameRate(video?.avg_frame_rate) ??
			parseFrameRate(video?.r_frame_rate);
		const frameCount = positiveNumber(video?.nb_frames);
		const duration =
			streamDuration(video) ??
			(frameCount && fps ? frameCount / fps : undefined) ??
			(audio ? undefined : containerDuration);
		if (duration) fields.duration = duration;
		if (fps) fields.fps = Number(fps.toFixed(3));
		if (video?.codec_name) {
			const alpha = videoAlphaFromStream({ stream: video });
			fields.codec = alpha.codec;
			fields.pixelFormat = alpha.pixelFormat;
			fields.alphaMode = alpha.alphaMode;
			fields.hasAlpha = alpha.hasAlpha;
		}
	}
	return fields;
}

async function runProbe({
	path,
	type,
}: {
	path: string;
	type: MediaFile["type"];
}): Promise<MediaProbeFields | null> {
	try {
		// Bound per call rather than at load, so importing the media routes
		// never touches child_process.
		const { stdout } = await promisify(execFile)(
			await getFFprobePath(),
			[
				"-v",
				"error",
				"-show_entries",
				"format=duration:stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate,r_frame_rate,duration,nb_frames:stream_tags=DURATION,alpha_mode,ALPHA_MODE,rotate:stream_disposition=attached_pic:stream_side_data=rotation",
				"-of",
				"json",
				path,
			],
			{ timeout: PROBE_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }
		);
		return parseMediaProbe({ stdout, type });
	} catch {
		return null;
	}
}

/** Probe one file, reusing the result while the file is unchanged. */
export function probeMediaFile({
	path,
	type,
	size,
	modifiedAt,
}: {
	path: string;
	type: MediaFile["type"];
	size: number;
	modifiedAt: number;
}): Promise<MediaProbeFields | null> {
	const key = `${type}\u0000${path}\u0000${size}\u0000${modifiedAt}`;
	const cached = probeCache.get(key);
	if (cached) return cached;
	if (probeCache.size >= MAX_CACHED_PROBES) {
		const oldest = probeCache.keys().next().value;
		if (oldest !== undefined) probeCache.delete(oldest);
	}
	const pending = runProbe({ path, type });
	probeCache.set(key, pending);
	// A failure may be transient (a timeout under load), so let the next
	// listing try again instead of caching the empty result.
	pending.then((result) => {
		if (!result) probeCache.delete(key);
	});
	return pending;
}

function needsProbe(file: MediaFile): boolean {
	if (!file.path) return false;
	if (file.type === "audio") return file.duration === undefined;
	if (file.type === "image") return file.dimensions === undefined;
	return (
		file.duration === undefined ||
		file.dimensions === undefined ||
		file.rotation === undefined ||
		file.displayDimensions === undefined ||
		file.fps === undefined ||
		file.hasAlpha === undefined
	);
}

/** Fill only what the listing does not already know; never overwrite it. */
function withProbe(file: MediaFile, probe: MediaProbeFields | null): MediaFile {
	if (!probe) return file;
	const rotation = file.rotation ?? probe.rotation;
	return {
		...file,
		...(rotation !== undefined ? { rotation } : {}),
		...(file.displayDimensions === undefined &&
		rotation !== undefined &&
		probe.width &&
		probe.height
			? {
					displayDimensions: displayDimensions({
						width: probe.width,
						height: probe.height,
						rotation,
					}),
				}
			: {}),
		...(file.duration === undefined && probe.duration !== undefined
			? { duration: probe.duration }
			: {}),
		...(file.dimensions === undefined &&
		probe.width !== undefined &&
		probe.height !== undefined
			? { dimensions: { width: probe.width, height: probe.height } }
			: {}),
		...(file.fps === undefined && probe.fps !== undefined
			? { fps: probe.fps }
			: {}),
		...(file.hasAlpha === undefined && probe.hasAlpha !== undefined
			? {
					codec: probe.codec,
					pixelFormat: probe.pixelFormat,
					alphaMode: probe.alphaMode,
					hasAlpha: probe.hasAlpha,
				}
			: {}),
	};
}

/** Add duration, dimensions, frame rate and a video's alpha to a media listing. */
export async function withMediaProbes(
	files: MediaFile[]
): Promise<MediaFile[]> {
	const results = [...files];
	let next = 0;
	const worker = async () => {
		while (next < results.length) {
			const index = next++;
			const file = results[index];
			if (!needsProbe(file)) continue;
			const probe = await probeMediaFile({
				path: file.path,
				type: file.type,
				size: file.size,
				modifiedAt: file.modifiedAt,
			});
			results[index] = withProbe(file, probe);
		}
	};
	await Promise.all(
		Array.from(
			{ length: Math.min(MAX_CONCURRENT_PROBES, results.length) },
			worker
		)
	);
	return results;
}

/**
 * Import results with each copied file's length, size and frame rate, the
 * fields the media list reports, so a script can work out its trims without
 * listing the media again (Q5 of the 2026-11-08 report).
 *
 * Results come back as they are once `deadline` (epoch ms) passes: an import
 * must answer within its budget however slow the disk, and a probe still
 * running then finishes into the cache for the next media list.
 */
export async function withImportedMediaProbes<
	T extends { mediaFile?: MediaFile },
>({ results, deadline }: { results: T[]; deadline?: number }): Promise<T[]> {
	const files = results.flatMap((result) =>
		result.mediaFile ? [result.mediaFile] : []
	);
	if (files.length === 0) return results;
	const probing = withMediaProbes(files).then((probedFiles) => {
		const probed = new Map(probedFiles.map((file) => [file.path, file]));
		return results.map((result) =>
			result.mediaFile
				? {
						...result,
						mediaFile: probed.get(result.mediaFile.path) ?? result.mediaFile,
					}
				: result
		);
	});
	if (deadline === undefined) return probing;
	const remaining = deadline - Date.now();
	if (remaining <= 0) return results;
	let timer: NodeJS.Timeout | undefined;
	try {
		return await Promise.race([
			probing,
			new Promise<T[]>((resolve) => {
				timer = setTimeout(() => resolve(results), remaining);
			}),
		]);
	} finally {
		if (timer) clearTimeout(timer);
	}
}

/** Test hook: forget cached probes. */
export function clearMediaProbeCache(): void {
	probeCache.clear();
}
