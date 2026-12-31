import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { inspectFileStreams } from "../../../ffmpeg/export-inspection.js";
import { probeVideoFile } from "../../../ffmpeg/probe.js";
import type { CLIResult, CLIRunOptions } from "../../cli/cli-runner/types.js";
import type { EditorApiClient } from "../editor-api-client.js";
import { verifyExportFrames } from "../editor-export-verification.js";
import {
	isRecord,
	type TimelineSnapshot,
} from "../editor-timeline-manifest.js";
import { checkReferenceAudio } from "./audio-reference.js";
import { auditDecode } from "./decode.js";
import { compareEditorFrames } from "./preview.js";
import { auditTimelineText } from "./text.js";

export function verificationTimes({ value }: { value?: string }) {
	if (value === undefined) return [];
	const entries = value.split(",").map((s) => s.trim());
	const invalid = entries.filter(
		(s) => !s || !Number.isFinite(Number(s)) || Number(s) < 0
	);
	if (invalid.length)
		throw new Error(
			`Invalid --verify-frames values: ${invalid.join(", ")}. Use non-negative file times in seconds.`
		);
	return entries.map(Number);
}

export function wantsAudit({ opts }: { opts: CLIRunOptions }) {
	return (
		opts.exportAudit || opts.comparePreview || opts.audioReference !== undefined
	);
}

async function checkFile({ file }: { file: string }) {
	if (!file || !(await stat(file)).isFile())
		throw new Error("Expected a local media file");
}

export async function validateAuditRequest({ opts }: { opts: CLIRunOptions }) {
	const times = verificationTimes({ value: opts.verifyFrames });
	if (opts.comparePreview && !(times.length && opts.projectId))
		throw new Error("--compare-preview needs --verify-frames and --project-id");
	if (opts.audioReference !== undefined)
		await checkFile({ file: opts.audioReference });
	for (const [key, n] of Object.entries({
		width: opts.width,
		height: opts.height,
		fps: opts.fps,
		timeout: opts.timeout,
	})) {
		if (n !== undefined && (!Number.isFinite(n) || n <= 0))
			throw new Error(`Invalid --${key}`);
	}
	if (
		opts.startTime !== undefined &&
		(!Number.isFinite(opts.startTime) || opts.startTime < 0)
	)
		throw new Error("Invalid --start-time");
}

interface Target {
	width?: number;
	height?: number;
	fps?: number;
	duration?: number;
}

function targetFor({
	opts,
	receipt,
}: {
	opts: CLIRunOptions;
	receipt?: Record<string, unknown>;
}): Target {
	const settings = isRecord(receipt?.settings) ? receipt.settings : {};
	const duration =
		receipt?.plannedDuration ?? (receipt ? undefined : opts.duration);
	if (
		duration !== undefined &&
		(!Number.isFinite(Number(duration)) || Number(duration) <= 0)
	)
		throw new Error("Invalid expected duration");
	return {
		width:
			opts.width ??
			(typeof settings.width === "number" ? settings.width : undefined),
		height:
			opts.height ??
			(typeof settings.height === "number" ? settings.height : undefined),
		fps:
			opts.fps ?? (typeof settings.fps === "number" ? settings.fps : undefined),
		duration: duration !== undefined ? Number(duration) : undefined,
	};
}

export async function auditExport({
	client,
	opts,
	outputPath,
	receipt,
}: {
	client: EditorApiClient;
	opts: CLIRunOptions;
	outputPath: string;
	receipt?: Record<string, unknown>;
}): Promise<CLIResult> {
	const file = resolve(outputPath);
	await checkFile({ file });
	const target = targetFor({ opts, receipt });
	const range = isRecord(receipt?.range) ? receipt.range : undefined;
	const start =
		typeof range?.startTime === "number"
			? range.startTime
			: (opts.startTime ?? 0);
	const probe = await probeVideoFile(file);
	const { artifact, duration, warnings } = await inspectFileStreams({
		probe,
		target,
		plannedDuration: target.duration,
	});
	const fps = artifact?.fps;
	if (!fps || !duration || !probe.width || !probe.height)
		throw new Error("Missing output geometry, duration or frame rate");
	const failures: string[] = [];
	const { picture, audio } = await auditDecode({
		file,
		width: probe.width,
		height: probe.height,
		fps,
		hasAudio: probe.hasAudio,
		timeoutMs: (opts.timeout ?? 600) * 1000,
	});
	if (
		probe.frameCount !== undefined &&
		probe.frameCount !== picture.decodedFrames
	)
		failures.push(
			`Decoded ${picture.decodedFrames} of ${probe.frameCount} reported frames`
		);
	if (
		(target.width && target.width !== probe.width) ||
		(target.height && target.height !== probe.height) ||
		((target.width || target.height) && probe.rotation)
	)
		failures.push("Unexpected output dimensions or orientation");
	if (target.fps && Math.abs(target.fps - fps) >= 0.001)
		failures.push("Unexpected frame rate");
	if (
		target.duration &&
		Math.abs(target.duration - duration) > 1 / fps + 0.00001
	)
		failures.push("Unexpected output duration");
	if (picture.black.frames)
		warnings.push("Check black frames, including deliberate fades");
	if (Object.values(picture.bands).some((side) => side.frames))
		warnings.push("Check dark strips at the edges of the picture");
	if (picture.stationary.frames)
		warnings.push(
			"Check near-static runs, including photos and intentional holds"
		);
	if (audio && audio.truePeakDbtp >= 0)
		warnings.push("Audio true peak reaches or exceeds 0 dBTP");
	if (opts.audioReference && !audio)
		failures.push("No audio to compare to the reference");
	const reference =
		opts.audioReference && audio
			? await checkReferenceAudio({
					file,
					referencePath: resolve(opts.audioReference),
					duration,
				})
			: undefined;
	if (reference) {
		if (!reference.matched)
			warnings.push(
				"No conclusive waveform alignment with the audio reference"
			);
		if (reference.repeatedDelays.length)
			warnings.push("Possible delayed duplicate of the reference audio");
		if ((reference.maxAbsLagSamples ?? 0) > reference.sampleRate / fps)
			warnings.push("Reference audio differs by more than one frame");
	}
	const timeline = opts.projectId
		? await client.get<TimelineSnapshot & { projectId?: string }>(
				`/api/claude/timeline/${encodeURIComponent(opts.projectId)}`
			)
		: undefined;
	if (timeline?.projectId && timeline.projectId !== opts.projectId)
		throw new Error("The active timeline changed while checking the export");
	const text = timeline
		? auditTimelineText({ timeline, start, duration })
		: undefined;
	if (
		text &&
		(text.timing.length || text.overlaps.length || text.outOfBounds.length)
	)
		warnings.push("Check title or caption timing, bounds and overlaps");
	const times = verificationTimes({ value: opts.verifyFrames });
	const verification = times.length
		? await verifyExportFrames(file, times, {
				fps,
				duration,
			})
		: undefined;
	const preview =
		opts.comparePreview && opts.projectId && verification
			? await compareEditorFrames({
					client,
					opts,
					projectId: opts.projectId,
					frames: verification.frames,
					start,
					width: probe.width,
					height: probe.height,
					fps,
				})
			: undefined;
	if (preview?.some((p) => p.meanAbsoluteError > 8))
		warnings.push("Review preview differences above 8 mean RGB levels");
	const audit = {
		status: failures.length ? "failed" : warnings.length ? "review" : "passed",
		failures,
		warnings,
		artifact,
		picture,
		audio,
		reference,
		text,
		preview,
	};
	return {
		success: failures.length === 0,
		...(failures.length ? { error: failures.join(". ") } : {}),
		outputPath: file,
		data: {
			...receipt,
			outputPath: file,
			artifact,
			duration,
			verification,
			audit,
		},
	};
}
