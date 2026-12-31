import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CLIPipelineRunner } from "../native-pipeline/cli/cli-runner.js";
import { parseCliArgs } from "../native-pipeline/cli/cli.js";
import { comparePictures } from "../native-pipeline/editor/export-audit/preview.js";
import {
	inspectExport,
	inspectFileStreams,
} from "../ffmpeg/export-inspection.js";
import { probeVideoFile } from "../ffmpeg/probe.js";
import { getFFmpegPath } from "../ffmpeg/paths.js";

const ffmpeg = getFFmpegPath();
const available =
	spawnSync(ffmpeg, ["-version"], { windowsHide: true }).status === 0;
describe.skipIf(!available)("local render QA with a real decoder", () => {
	let directory = "";
	let input = "";
	beforeAll(() => {
		directory = mkdtempSync(join(tmpdir(), "export-qa-"));
		input = join(directory, "synthetic portrait.mp4");
		execFileSync(
			ffmpeg,
			[
				"-nostdin",
				"-v",
				"error",
				"-f",
				"lavfi",
				"-i",
				"color=c=black:s=90x160:r=30:d=1,drawbox=color=white:x=0:y=30:w=90:h=100:t=fill:enable='between(n,1,15)',drawbox=color=yellow:t=fill:enable='gt(n,15)'",
				"-f",
				"lavfi",
				"-i",
				"anoisesrc=d=1:r=48000:a=0.1:seed=17",
				"-c:v",
				"libx264",
				"-preset",
				"ultrafast",
				"-c:a",
				"aac",
				input,
			],
			{ windowsHide: true, timeout: 30000 }
		);
	}, 40000);
	afterAll(() => {
		if (directory) rmSync(directory, { force: true, recursive: true });
	});

	it("reports the duration of an audio-only artifact without requesting a picture", async () => {
		const outputPath = join(directory, "audio.mp3");
		execFileSync(
			ffmpeg,
			[
				"-nostdin",
				"-v",
				"error",
				"-i",
				input,
				"-vn",
				"-c:a",
				"libmp3lame",
				outputPath,
			],
			{ windowsHide: true, timeout: 20000 }
		);
		const receipt = await inspectExport({
			outputPath,
			target: { format: "mp3", width: 90, height: 160, fps: 30 },
			plannedDuration: 5,
		});
		expect(receipt.warnings).toEqual([]);
		expect(receipt.duration).toBeGreaterThanOrEqual(0.99);
		expect(receipt.duration).toBeLessThan(1.1);
		expect(receipt.artifact).toBeUndefined();
	}, 30000);
	function check({ args, file = input }: { args: string[]; file?: string }) {
		return new CLIPipelineRunner().run(
			parseCliArgs(["editor:export:check", "--input", file, "--json", ...args]),
			vi.fn()
		);
	}
	function trimLastFrame({ jitter }: { jitter: boolean }) {
		const file = join(directory, jitter ? "jitter.mp4" : "partial.mp4");
		const duration = "duration='if(eq(N,29),DURATION/2,DURATION)'";
		const shift = jitter ? ":ts='if(eq(N,13),TS+DURATION/4,TS)'" : "";
		execFileSync(
			ffmpeg,
			[
				"-nostdin",
				"-v",
				"error",
				"-i",
				input,
				"-an",
				"-c:v",
				"copy",
				"-bsf:v",
				`setts=${duration}${shift}`,
				file,
			],
			{ windowsHide: true, timeout: 20_000 }
		);
		return file;
	}
	it("uses presentation times for a partial last frame in both receipts and offline checks", async () => {
		const file = trimLastFrame({ jitter: false });
		const receipt = await inspectExport({
			outputPath: file,
			target: { width: 90, height: 160, fps: 30 },
		});
		expect(receipt.warnings).toEqual([]);
		expect(receipt.artifact?.fps).toBe(30);
		expect(receipt.artifact?.averageFps).toBeCloseTo(1800 / 59, 4);
		const result = await check({
			file,
			args: ["--fps", "30", "--verify-frames", "0.565,0.98"],
		});
		expect(result.success, result.error).toBe(true);
		expect(result.data).toMatchObject({
			artifact: { fps: 30, frameCount: 30 },
			audit: { failures: [] },
			verification: { frames: [{ frame: 16 }, { frame: 29 }] },
		});
	}, 30_000);
	it("rejects interior timing changes even when a file claims the expected rate", async () => {
		const file = trimLastFrame({ jitter: true });
		const probe = await probeVideoFile(file);
		const result = await inspectFileStreams({
			probe: { ...probe, fps: "30/1" },
			target: { fps: 30 },
		});
		expect(result.artifact?.fps).toBeCloseTo(1800 / 59, 4);
		expect(result.warnings.join()).toContain("Measured frame rate");
		const offline = await check({ file, args: ["--fps", "30"] });
		expect(offline.success).toBe(false);
		expect(offline.error).toContain("Unexpected frame rate");
	}, 30_000);
	it("works offline, finds non-black frames with black edges, extracts the containing frame and measures loudness", async () => {
		const result = await check({
			args: [
				"--width",
				"90",
				"--height",
				"160",
				"--fps",
				"30",
				"--duration",
				"1",
				"--verify-frames",
				"0.03,0.05",
			],
		});
		expect(result.success, result.error).toBe(true);
		expect(result.data).toMatchObject({
			artifact: { width: 90, height: 160, audioStreamCount: 1, frameCount: 30 },
			audit: {
				status: "review",
				picture: {
					decodedFrames: 30,
					black: { frames: 1 },
					bands: { top: { frames: 15 }, bottom: { frames: 15 } },
					stationary: { count: 0 },
				},
				audio: {
					truePeakDbtp: expect.any(Number),
					integratedLufs: expect.any(Number),
				},
			},
			verification: {
				frames: [
					{ frame: 0, visuallyUniform: true },
					{ frame: 1, visuallyUniform: false },
				],
			},
		});
		const {
			verification: { frames },
		} = result.data as { verification: { frames: { framePath: string }[] } };
		const compare = await comparePictures({
			exported: frames[1].framePath,
			preview: frames[0].framePath,
			width: 90,
			height: 160,
		});
		expect(compare.meanAbsoluteError).toBeGreaterThan(100);
		expect(existsSync(compare.diffPath)).toBe(true);
	}, 45000);
	it("fails a mismatched target and retains diagnostics", async () => {
		const result = await check({
			args: ["--width", "180", "--duration", "5", "--fps", "60"],
		});
		expect(result.success).toBe(false);
		expect(result.data).toMatchObject({
			audit: { status: "failed", picture: { decodedFrames: 30 } },
		});
		expect(result.error).toMatch(/dimensions.*frame rate.*duration/);
	}, 30000);
});
