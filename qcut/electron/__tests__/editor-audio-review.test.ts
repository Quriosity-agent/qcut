import { resolve } from "node:path";
import { describe, it, expect, vi } from "vitest";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";
import { handleGenerateExportCommand } from "../native-pipeline/editor/editor-handlers-generate.js";
import { parseCliArgs } from "../native-pipeline/cli/cli.js";

const outputPath = resolve("master.wav");
function fixture() {
	const post = vi.fn().mockResolvedValue({ jobId: "m1" });
	const pollJob = vi.fn().mockResolvedValue({
		jobId: "m1",
		status: "completed",
		result: {
			loudness: {
				engine: "browser",
				range: { startTime: 1, endTime: 3 },
				integratedLufs: -16,
			},
			audio: {
				outputPath,
				sampleRate: 48000,
				samples: 96000,
				channels: 2,
				fileSize: 768044,
			},
		},
	});
	const client = { post, pollJob } as unknown as EditorApiClient;
	const run = (...argv: string[]) =>
		handleGenerateExportCommand(
			client,
			parseCliArgs(["editor:export:audio", "--project-id", "p1", ...argv]),
			vi.fn()
		);
	return { post, pollJob, run };
}

describe("editor:export:audio WAV", () => {
	it("renders a range of the browser master with no picture export", async () => {
		const { post, run } = fixture();
		const result = await run(
			"--format",
			"wav",
			"--start-time",
			"1",
			"--end-time",
			"3",
			"--output",
			"master",
			"--reuse-render"
		);
		expect(post).toHaveBeenCalledWith("/api/claude/mix/p1/loudness", {
			engine: "browser",
			startTime: 1,
			endTime: 3,
			outputPath,
			reuseRender: true,
		});
		expect(result).toMatchObject({
			success: true,
			outputPath,
			data: {
				duration: 2,
				format: "wav",
				samples: 96000,
				loudness: { integratedLufs: -16 },
			},
		});
	});
	it("accepts an explicit WAV path and returns a job without polling on request", async () => {
		const { run, pollJob } = fixture();
		expect(await run("--output", outputPath, "--no-wait")).toMatchObject({
			success: true,
			data: { jobId: "m1" },
		});
		expect(pollJob).not.toHaveBeenCalled();
	});
	it("does not report success if an older server only measured loudness", async () => {
		const { run, pollJob } = fixture();
		pollJob.mockResolvedValueOnce({
			status: "completed",
			result: { loudness: { integratedLufs: -17 } },
		});
		expect(await run("--output", outputPath)).toMatchObject({
			success: false,
			error: expect.stringMatching(/confirm a WAV/),
		});
	});
	it.each([
		["--bitrate", "128"],
		["--sample-rate", "44100"],
		["--start-time", "3", "--end-time", "2"],
		["--engine", "native"],
		["--format", "mp3"],
	])("rejects incompatible options %s", async (...flags) => {
		const { post, run } = fixture();
		expect(await run("--output", outputPath, ...flags)).toMatchObject({
			success: false,
		});
		expect(post).not.toHaveBeenCalled();
	});
});
