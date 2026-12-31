import type { ExportArtifact } from "../types/claude-api.js";
import type { VideoProbeResult } from "./types.js";
import { probeMediaDurationMs, probeVideoFile } from "./probe.js";
import { positiveRate, shortFinalFrameRate } from "./short-final-frame.js";

type PictureTarget = { width: number; height: number; fps: number };
interface Inspection {
	artifact?: ExportArtifact;
	duration?: number;
	warnings: string[];
}

interface StreamInspection {
	probe: VideoProbeResult;
	target: Partial<PictureTarget>;
	plannedDuration?: number;
}

export async function inspectFileStreams({
	probe,
	...options
}: StreamInspection): Promise<Inspection> {
	const presentationFps = await shortFinalFrameRate({ probe });
	return inspectStreams({ probe, ...options, presentationFps });
}

export function inspectStreams({
	probe,
	target,
	plannedDuration,
	presentationFps,
}: StreamInspection & { presentationFps?: number }): Inspection {
	const {
		width,
		height,
		rotation = 0,
		frameCount,
		containerDuration,
		videoStart,
		videoDuration,
		audioStart,
		audioDuration,
	} = probe;
	const averageFps = positiveRate({ rate: probe.averageFps });
	const fps =
		presentationFps ?? averageFps ?? positiveRate({ rate: probe.fps });
	const audioStartOffset =
		audioStart !== undefined && videoStart !== undefined
			? audioStart - videoStart
			: undefined;
	const audioEndOffset =
		audioStartOffset !== undefined &&
		audioDuration !== undefined &&
		videoDuration !== undefined
			? audioStartOffset + audioDuration - videoDuration
			: undefined;
	const audioStreamCount = probe.audioStreamCount ?? Number(probe.hasAudio);
	const artifact = {
		width,
		height,
		rotation,
		fps,
		averageFps,
		frameCount,
		containerDuration,
		videoStart,
		videoDuration,
		audioStreamCount,
		audioStart,
		audioDuration,
		audioStartOffset,
		audioEndOffset,
	};
	const warnings: string[] = [];
	const tolerance = 1 / (target.fps ?? fps ?? 30) + 0.00001;
	if (
		(target.width !== undefined && width !== target.width) ||
		(target.height !== undefined && height !== target.height) ||
		rotation !== 0
	) {
		warnings.push(
			`Encoded picture is ${width}x${height} with rotation ${rotation}°. Requested ${target.width ?? width}x${target.height ?? height} upright.`
		);
	}
	if (
		target.fps !== undefined &&
		(fps === undefined || Math.abs(fps - target.fps) >= 0.001)
	) {
		warnings.push(
			`Measured frame rate ${fps?.toFixed(3) ?? "unavailable"}. Requested ${target.fps} fps.`
		);
	}
	const duration = videoDuration ?? containerDuration;
	if (duration === undefined || duration <= 0)
		warnings.push("No positive output duration was reported.");
	else if (
		plannedDuration !== undefined &&
		Math.abs(duration - plannedDuration) > tolerance
	) {
		warnings.push(
			`Measured duration ${duration.toFixed(6)} s differs from the plan (${plannedDuration.toFixed(6)} s) by more than a frame.`
		);
	}
	if (audioStreamCount > 1)
		warnings.push(
			`Output contains ${audioStreamCount} audio streams. Offsets refer to the first.`
		);
	for (const [edge, offset] of [
		["start", audioStartOffset],
		["end", audioEndOffset],
	] as const) {
		if (offset !== undefined && Math.abs(offset) > tolerance)
			warnings.push(
				`Audio ${edge} differs from video by ${(offset * 1000).toFixed(2)} ms.`
			);
	}
	return { artifact, duration, warnings };
}

/** A missing probe cannot turn a requested duration into a measurement. */
export async function inspectExport({
	outputPath,
	target,
	plannedDuration,
}: {
	outputPath: string;
	target: PictureTarget & { format?: string };
	plannedDuration?: number;
}): Promise<Inspection> {
	try {
		if (target.format === "mp3") {
			const duration =
				(await probeMediaDurationMs({ mediaPath: outputPath })) / 1000;
			if (!Number.isFinite(duration) || duration <= 0)
				throw new Error("No positive MP3 duration");
			return { duration, warnings: [] };
		}
		return await inspectFileStreams({
			probe: await probeVideoFile(outputPath),
			target,
			plannedDuration,
		});
	} catch (error) {
		return {
			warnings: [
				`Output stream verification unavailable. ${error instanceof Error ? error.message : String(error)}`,
			],
		};
	}
}
