import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getFFmpegPath } from "../ffmpeg/paths";
import { normalizeVideo, probeVideoFile } from "../ffmpeg/probe";

const ffmpeg = getFFmpegPath();
const available =
	spawnSync(ffmpeg, ["-version"], { windowsHide: true }).status === 0;

function run({ args }: { args: string[] }) {
	return execFileSync(ffmpeg, ["-nostdin", "-v", "error", ...args], {
		windowsHide: true,
		timeout: 20_000,
	});
}

function sample({ path, matrix }: { path: string; matrix?: string }) {
	const filters = ["crop=8:8:0:0"];
	if (matrix) filters.push(`scale=in_color_matrix=${matrix}`);
	return run({
		args: [
			"-i",
			path,
			"-frames:v",
			"1",
			"-vf",
			filters.join(","),
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgb24",
			"-threads",
			"1",
			"pipe:1",
		],
	}).subarray(0, 3);
}

describe.skipIf(!available)("desktop picture normalization", () => {
	it.each([
		{ height: 720, matrix: "bt709" },
		{ height: 480, matrix: "bt601" },
	])("reads untagged $height-line clips like the preview and writes tagged SDR", async ({
		height,
		matrix,
	}) => {
		const directory = mkdtempSync(join(tmpdir(), "qcut-sdr-"));
		try {
			const input = join(directory, "source.mp4");
			const output = join(directory, "normalized.mp4");
			run({
				args: [
					"-f",
					"lavfi",
					"-i",
					`color=lime:size=128x${height}:rate=30:duration=0.2`,
					"-pix_fmt",
					"yuv420p",
					"-c:v",
					"libx264",
					"-threads",
					"1",
					input,
				],
			});
			await normalizeVideo(
				input,
				output,
				128,
				height,
				30,
				0.2,
				0,
				0,
				undefined,
				{
					frameCount: 6,
					fitMode: "cover",
				}
			);
			expect(await probeVideoFile(output)).toMatchObject({
				frameCount: 6,
				hasAudio: false,
				sourceColor: {
					space: "bt709",
					range: "tv",
					primaries: "bt709",
					transfer: "bt709",
				},
			});
			const expected = sample({ path: input, matrix });
			const actual = sample({ path: output });
			expect(actual.length).toBe(3);
			for (const [i, value] of expected.entries()) {
				expect(Math.abs(value - actual[i])).toBeLessThanOrEqual(4);
			}
		} finally {
			rmSync(directory, { force: true, recursive: true });
		}
	}, 60_000);
});
