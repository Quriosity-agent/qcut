import * as path from "node:path";
import type { AudioMixJob as MixJob } from "../../claude/http/claude-http-audio-mix-jobs.js";
import type { ClaudeMixStem } from "../../types/claude-audio-mix-api.js";
import type { CLIResult, CLIRunOptions } from "../cli/cli-runner/types.js";
import type { EditorApiClient } from "./editor-api-client.js";
import { readTimeRangeFlags } from "./editor-time-range-flags.js";

export class MixFlagError extends Error {}
export function mixPath(projectId: string): string {
	return `/api/claude/mix/${encodeURIComponent(projectId)}`;
}

/** Stem rendering runs the whole mix once per bus. */
const DEFAULT_RENDER_WAIT_SECONDS = 1800;

/**
 * Waits for a mix render job. A poll that runs out of time names the job
 * and the command that keeps following it; the render goes on in the app.
 */
async function waitForMixJob({
	client,
	projectId,
	jobId,
	opts,
	timeoutMs,
}: {
	client: EditorApiClient;
	projectId: string;
	jobId: string;
	opts: Pick<CLIRunOptions, "timeout" | "pollInterval">;
	timeoutMs?: number;
}): Promise<MixJob> {
	const budgetMs =
		timeoutMs ?? (opts.timeout ?? DEFAULT_RENDER_WAIT_SECONDS) * 1000;
	const pollIntervalSeconds = opts.pollInterval;
	if (
		pollIntervalSeconds !== undefined &&
		(!Number.isFinite(pollIntervalSeconds) || pollIntervalSeconds <= 0)
	) {
		throw new MixFlagError(
			"--poll-interval must be a positive number of seconds"
		);
	}
	try {
		return await client.pollJob<MixJob>(
			`${mixPath(projectId)}/jobs/${encodeURIComponent(jobId)}`,
			{
				interval:
					pollIntervalSeconds === undefined
						? undefined
						: pollIntervalSeconds * 1000,
				timeout: budgetMs,
			}
		);
	} catch (error) {
		if (
			error instanceof Error &&
			error.message.startsWith("Polling timed out")
		) {
			throw new MixFlagError(
				`Waited ${Math.round(budgetMs / 1000)} s; the render is still running in QCut (jobId=${jobId}). ` +
					`Follow it with: qcut editor mix job-status --project-id ${projectId} --job-id ${jobId}`
			);
		}
		throw error;
	}
}

/**
 * Writes one WAV per bus (and one for tracks feeding the master) into
 * `outputDir`, waiting for the render.
 */
export async function writeMixStems({
	client,
	projectId,
	outputDir,
	fileNamePrefix,
	opts = {},
	timeoutMs,
}: {
	client: EditorApiClient;
	projectId: string;
	outputDir: string;
	fileNamePrefix?: string;
	opts?: Pick<CLIRunOptions, "timeout" | "pollInterval">;
	timeoutMs?: number;
}): Promise<{ jobId: string; outputDir: string; stems: ClaudeMixStem[] }> {
	const started = await client.post<{ jobId: string }>(
		`${mixPath(projectId)}/stems`,
		{
			outputDir: path.resolve(outputDir),
			...(fileNamePrefix ? { fileNamePrefix } : {}),
		}
	);
	const job = await waitForMixJob({
		client,
		projectId,
		jobId: started.jobId,
		opts,
		timeoutMs,
	});
	return {
		jobId: job.jobId,
		outputDir: job.result?.outputDir ?? path.resolve(outputDir),
		stems: job.result?.stems ?? [],
	};
}

/** `editor:export:start --stems` puts them beside the export: `<name>-<bus>.wav`. */
export function stemsBesideExport(outputPath: string): {
	outputDir: string;
	fileNamePrefix: string;
} {
	const parsed = path.parse(outputPath);
	return { outputDir: parsed.dir, fileNamePrefix: `${parsed.name}-` };
}

export async function measureEditorMix({
	client,
	projectId,
	opts,
	outputPath,
}: {
	client: EditorApiClient;
	projectId: string;
	opts: CLIRunOptions;
	outputPath?: string;
}): Promise<CLIResult> {
	const engine = opts.engine ?? (outputPath ? "browser" : "native");
	if (engine !== "native" && engine !== "browser")
		return { success: false, error: "--engine must be native or browser" };
	const reuseRender = "reuse-render" in opts && opts["reuse-render"] === true;
	if (engine !== "browser" && (outputPath || reuseRender))
		return {
			success: false,
			error: "WAV and --reuse-render need --engine browser",
		};
	const { range, error } = readTimeRangeFlags(opts);
	if (error) return { success: false, error };
	const started = await client.post<{ jobId: string }>(
		`${mixPath(projectId)}/loudness`,
		{
			engine,
			...range,
			...(outputPath ? { outputPath } : {}),
			...(reuseRender ? { reuseRender } : {}),
		}
	);
	if (opts.noWait) return { success: true, data: { projectId, ...started } };
	const job = await waitForMixJob({
		client,
		projectId,
		jobId: started.jobId,
		opts,
	});
	const { audio, loudness } = job.result ?? {};
	if (range && engine === "browser" && !loudness?.range)
		return {
			success: false,
			error: "Editor did not confirm the measured time range",
		};
	if (!outputPath)
		return {
			success: true,
			data: { projectId, jobId: job.jobId, ...loudness },
		};
	if (audio?.outputPath !== outputPath || !loudness)
		return {
			success: false,
			error: "Editor did not confirm a WAV export. Check the desktop version.",
		};
	return {
		success: true,
		outputPath,
		data: {
			projectId,
			jobId: job.jobId,
			engine,
			status: job.status,
			format: "wav",
			duration: audio.samples / audio.sampleRate,
			...audio,
			loudness,
		},
	};
}
