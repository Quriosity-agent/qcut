import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRANSITION_PARITY_CASES } from "../../apps/web/src/components/editor/media-panel/views/transitions/transition-parity-ten";
import { buildFFmpegArgs } from "../ffmpeg-args-builder";
import {
	prepareExportFilterScripts,
	prepareFFmpegFilterComplexScripts,
	selectFilterScriptOption,
} from "../ffmpeg/filter-complex-script";
import * as health from "../ffmpeg/health";
import * as paths from "../ffmpeg/paths";
import type { VideoSource, VideoTransition } from "../ffmpeg/types";

function createTemporaryRoot(): string {
	return fs.mkdtempSync(path.join(os.tmpdir(), "qcut-filter-test-"));
}

describe("filter script option selection", () => {
	const args = ["-filter_complex", "[0:v]hflip[out]"];
	const forced = { args, commandLengthThreshold: 1 };

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("skips probes for inline commands, missing filters and the packaged binary", async () => {
		const ffmpegPath = "/bin/no-probe";
		const check = vi.spyOn(health, "checkBinaryVersion");
		expect(selectFilterScriptOption({ ffmpegPath, args })).toBeUndefined();
		expect(
			selectFilterScriptOption({
				ffmpegPath,
				args: ["-i", "a".repeat(32_000)],
			})
		).toBeUndefined();
		vi.spyOn(paths, "isPackagedFFmpegPath").mockReturnValue(true);
		const prepared = await prepareExportFilterScripts({
			...forced,
			ffmpegPath,
		});
		try {
			expect(prepared.args[0]).toBe("-/filter_complex");
			expect(check).not.toHaveBeenCalled();
		} finally {
			await prepared.cleanup();
		}
	});

	it.each([
		{ version: "6.0", option: "-filter_complex_script" },
		{ version: "7.0", option: "-/filter_complex" },
		{ version: "8.1.2", option: "-/filter_complex" },
		{ version: "9.1", option: "-/filter_complex" },
		{ version: "unknown", option: "-/filter_complex" },
	])("uses the selected FFmpeg $version with a single shared probe", async ({
		version,
		option,
	}) => {
		const ffmpegPath = `/bin/ffmpeg-${version}`;
		const check = vi
			.spyOn(health, "checkBinaryVersion")
			.mockResolvedValue({ ok: true, version, error: "" });
		const pending = selectFilterScriptOption({ ...forced, ffmpegPath });
		expect(selectFilterScriptOption({ ...forced, ffmpegPath })).toBe(pending);
		expect(await pending).toBe(option);
		const prepared = await prepareExportFilterScripts({
			...forced,
			ffmpegPath,
		});
		try {
			expect(prepared.args).toEqual([option, prepared.scriptPaths[0]]);
			expect(check).toHaveBeenCalledOnce();
			expect(check).toHaveBeenCalledWith({
				binaryName: "FFmpeg",
				binaryPath: ffmpegPath,
			});
		} finally {
			await prepared.cleanup();
		}
	});

	it("retries after an unsuccessful version probe", async () => {
		const command = { ...forced, ffmpegPath: "/bin/retry" };
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const check = vi
			.spyOn(health, "checkBinaryVersion")
			.mockResolvedValueOnce({ ok: false, version: "", error: "timeout" })
			.mockResolvedValueOnce({ ok: true, version: "6.0", error: "" });
		expect(await selectFilterScriptOption(command)).toBe("-/filter_complex");
		expect(await selectFilterScriptOption(command)).toBe(
			"-filter_complex_script"
		);
		expect(check).toHaveBeenCalledTimes(2);
	});
});

describe("FFmpeg filter complex scripts", () => {
	it("leaves commands without complex filters unchanged", async () => {
		const prepared = prepareFFmpegFilterComplexScripts({
			args: ["-i", "input.mp4", "-vf", "scale=320:240", "output.mp4"],
		});

		expect(prepared.args).toEqual([
			"-i",
			"input.mp4",
			"-vf",
			"scale=320:240",
			"output.mp4",
		]);
		expect(prepared.scriptPaths).toEqual([]);
		await prepared.cleanup();
	});

	it("keeps short complex filters inline", async () => {
		const temporaryRoot = createTemporaryRoot();
		try {
			const args = [
				"-i",
				"input.mp4",
				"-filter_complex",
				"[0:v]scale=320:240[out]",
				"-map",
				"[out]",
				"output.mp4",
			];
			const prepared = prepareFFmpegFilterComplexScripts({
				args,
				temporaryDirectory: temporaryRoot,
			});

			expect(prepared.args).toEqual(args);
			expect(prepared.scriptPaths).toEqual([]);
			expect(fs.readdirSync(temporaryRoot)).toEqual([]);
			await prepared.cleanup();
		} finally {
			fs.rmSync(temporaryRoot, { recursive: true, force: true });
		}
	});

	it("moves every complex graph out of the process arguments", async () => {
		const temporaryRoot = createTemporaryRoot();
		try {
			const longGraph = `[0:v]${"null,".repeat(20_000)}null[first]`;
			const graphs = [longGraph, "[0:a][1:a]amix=inputs=2[aout]"];
			const prepared = prepareFFmpegFilterComplexScripts({
				args: [
					"-i",
					"input.mp4",
					"-filter_complex",
					graphs[0],
					"-map",
					"[first]",
					"-filter_complex",
					graphs[1],
					"-map",
					"[aout]",
					"output.mp4",
				],
				temporaryDirectory: temporaryRoot,
			});

			expect(prepared.args).not.toContain("-filter_complex");
			expect(
				prepared.args.filter((value) => value === "-/filter_complex")
			).toHaveLength(2);
			expect(Buffer.byteLength(longGraph)).toBeGreaterThan(32_767);
			expect(Buffer.byteLength(prepared.args.join("\0"))).toBeLessThan(1_000);
			expect(
				prepared.scriptPaths.map((scriptPath) =>
					fs.readFileSync(scriptPath, "utf8")
				)
			).toEqual(graphs);
			if (process.platform !== "win32") {
				for (const scriptPath of prepared.scriptPaths) {
					expect(fs.statSync(scriptPath).mode & 0o777).toBe(0o600);
				}
			}

			const [directory] = prepared.scriptPaths.map((scriptPath) =>
				path.dirname(scriptPath)
			);
			await prepared.cleanup();
			await prepared.cleanup();
			expect(fs.existsSync(directory)).toBe(false);
		} finally {
			fs.rmSync(temporaryRoot, { recursive: true, force: true });
		}
	});

	it("rejects a missing graph without leaking its temporary directory", () => {
		const temporaryRoot = createTemporaryRoot();
		try {
			expect(() =>
				prepareFFmpegFilterComplexScripts({
					args: ["-i", "input.mp4", "-filter_complex"],
					temporaryDirectory: temporaryRoot,
				})
			).toThrowError("FFmpeg filter_complex is missing its graph");
			expect(fs.readdirSync(temporaryRoot)).toEqual([]);
		} finally {
			fs.rmSync(temporaryRoot, { recursive: true, force: true });
		}
	});
});

const clipDuration = 2;

function buildExactTenProductionArgs({
	inputDirectory,
}: {
	inputDirectory: string;
}): string[] {
	const videoSources: VideoSource[] = Array.from(
		{ length: TRANSITION_PARITY_CASES.length + 1 },
		(_, index) => {
			const clipPath = path.join(inputDirectory, `clip-${index}.mp4`);
			fs.writeFileSync(clipPath, "");
			return {
				elementId: `clip-${index}`,
				trackId: "main",
				trackOrder: 0,
				elementOrder: index,
				path: clipPath,
				startTime: index * clipDuration,
				duration: clipDuration,
			};
		}
	);
	const videoTransitions: VideoTransition[] = TRANSITION_PARITY_CASES.map(
		({ qcutPresetId, expectedConfig }, index) => ({
			id: `transition-${index}`,
			trackId: "main",
			fromElementId: `clip-${index}`,
			toElementId: `clip-${index + 1}`,
			presetId: qcutPresetId,
			duration: 0.4,
			easing: "easeInOut",
			...expectedConfig,
		})
	);

	return buildFFmpegArgs({
		inputDir: inputDirectory,
		outputFile: path.join(inputDirectory, "output.mp4"),
		width: 1920,
		height: 1080,
		fps: 30,
		quality: "medium",
		duration: videoSources.length * clipDuration,
		videoSources,
		videoTransitions,
	});
}

describe("forced FFmpeg filter complex scripts", () => {
	let tempRoot: string;

	beforeEach(() => {
		tempRoot = createTemporaryRoot();
	});

	afterEach(() => {
		fs.rmSync(tempRoot, { recursive: true, force: true });
	});

	it("keeps a short filter command in argv without writing a script", async () => {
		const originalArgs = [
			"-i",
			"input.mp4",
			"-filter_complex",
			"[0:v]scale=1280:720[out]",
			"-map",
			"[out]",
		];

		const prepared = prepareFFmpegFilterComplexScripts({
			args: originalArgs,
			commandLengthThreshold: Number.MAX_SAFE_INTEGER,
			temporaryDirectory: tempRoot,
		});

		expect(prepared.args).toEqual(originalArgs);
		expect(prepared.scriptPaths).toEqual([]);
		expect(fs.readdirSync(tempRoot)).toEqual([]);
		await prepared.cleanup();
		expect(fs.readdirSync(tempRoot)).toEqual([]);
	});

	it("replaces an oversized filter graph with a byte-identical script", async () => {
		const filterGraph =
			"[0:v]scale=1920:1080[scaled];\n" +
			"[scaled]drawtext=text='逐字一致; []':x=10:y=20[out]";
		const originalArgs = [
			"-i",
			"input.mp4",
			"-filter_complex",
			filterGraph,
			"-map",
			"[out]",
		];

		const prepared = prepareFFmpegFilterComplexScripts({
			args: originalArgs,
			commandLengthThreshold: 1,
			temporaryDirectory: tempRoot,
		});

		const [filterScriptPath] = prepared.scriptPaths;
		if (!filterScriptPath) {
			throw new Error("Expected an FFmpeg filter script path");
		}
		expect(prepared.args).toEqual([
			"-i",
			"input.mp4",
			"-/filter_complex",
			filterScriptPath,
			"-map",
			"[out]",
		]);
		expect(fs.readFileSync(filterScriptPath, "utf8")).toBe(filterGraph);
		await prepared.cleanup();
	});

	it("scripts the production exact-ten transition graph at the default threshold", async () => {
		const originalArgs = buildExactTenProductionArgs({
			inputDirectory: tempRoot,
		});
		const prepared = prepareFFmpegFilterComplexScripts({
			args: originalArgs,
			temporaryDirectory: tempRoot,
		});

		const [filterScriptPath] = prepared.scriptPaths;
		if (!filterScriptPath) {
			throw new Error("Expected an FFmpeg filter script path");
		}
		const scriptDirectory = path.dirname(filterScriptPath);
		const filterGraph = fs.readFileSync(filterScriptPath, "utf8");

		expect(prepared.args).toContain("-/filter_complex");
		expect(prepared.args).not.toContain("-filter_complex");
		expect(filterGraph.match(/xfade=transition=custom/g)).toHaveLength(10);
		expect(fs.existsSync(scriptDirectory)).toBe(true);

		await prepared.cleanup();
		expect(fs.existsSync(scriptDirectory)).toBe(false);
	});

	it("removes the generated directory once when cleanup is repeated", async () => {
		const prepared = prepareFFmpegFilterComplexScripts({
			args: ["-filter_complex", "[0:v]null[out]"],
			commandLengthThreshold: 1,
			temporaryDirectory: tempRoot,
		});
		const [filterScriptPath] = prepared.scriptPaths;
		if (!filterScriptPath) {
			throw new Error("Expected an FFmpeg filter script path");
		}
		const scriptDirectory = path.dirname(filterScriptPath);
		expect(fs.existsSync(scriptDirectory)).toBe(true);

		await prepared.cleanup();
		expect(fs.existsSync(scriptDirectory)).toBe(false);
		await expect(prepared.cleanup()).resolves.toBe(true);
		expect(fs.existsSync(scriptDirectory)).toBe(false);
	});

	it("falls back to asynchronous removal when Windows keeps the directory busy", async () => {
		const prepared = prepareFFmpegFilterComplexScripts({
			args: ["-filter_complex", "[0:v]null[out]"],
			commandLengthThreshold: 1,
			temporaryDirectory: tempRoot,
		});
		const [filterScriptPath] = prepared.scriptPaths;
		if (!filterScriptPath) {
			throw new Error("Expected an FFmpeg filter script path");
		}
		const scriptDirectory = path.dirname(filterScriptPath);
		const permissionError = Object.assign(
			new Error("operation not permitted"),
			{
				code: "EPERM",
			}
		);
		const rmSyncSpy = vi.spyOn(fs, "rmSync").mockImplementationOnce(() => {
			throw permissionError;
		});
		const rmSpy = vi.spyOn(fs, "rm");

		try {
			await expect(prepared.cleanup()).resolves.toBe(true);
			expect(rmSyncSpy).toHaveBeenCalledWith(scriptDirectory, {
				recursive: true,
				force: true,
			});
			expect(rmSyncSpy).toHaveBeenCalledTimes(1);
			expect(rmSpy).toHaveBeenCalledWith(
				scriptDirectory,
				{
					recursive: true,
					force: true,
					maxRetries: 5,
					retryDelay: 100,
				},
				expect.any(Function)
			);
			expect(fs.existsSync(scriptDirectory)).toBe(false);
		} finally {
			rmSyncSpy.mockRestore();
			rmSpy.mockRestore();
		}

		expect(fs.existsSync(scriptDirectory)).toBe(false);
	});

	it("reports a final cleanup failure and allows a later retry", async () => {
		const prepared = prepareFFmpegFilterComplexScripts({
			args: ["-filter_complex", "[0:v]null[out]"],
			commandLengthThreshold: 1,
			temporaryDirectory: tempRoot,
		});
		const [filterScriptPath] = prepared.scriptPaths;
		if (!filterScriptPath) {
			throw new Error("Expected an FFmpeg filter script path");
		}
		const scriptDirectory = path.dirname(filterScriptPath);
		const permissionError = Object.assign(
			new Error("operation not permitted"),
			{ code: "EPERM" }
		);
		const rmSyncSpy = vi.spyOn(fs, "rmSync").mockImplementation(() => {
			throw permissionError;
		});
		const rmSpy = vi
			.spyOn(fs, "rm")
			.mockImplementation(
				(
					_path,
					_options,
					callback: (error: NodeJS.ErrnoException | null) => void
				) => callback(permissionError)
			);
		const warnSpy = vi
			.spyOn(console, "warn")
			.mockImplementation(() => undefined);

		try {
			await expect(prepared.cleanup()).resolves.toBe(false);
			await expect(prepared.cleanup()).resolves.toBe(false);
			expect(rmSyncSpy).toHaveBeenCalledTimes(2);
			expect(rmSpy).toHaveBeenCalledTimes(2);
			expect(warnSpy).toHaveBeenCalledTimes(2);
			expect(fs.existsSync(scriptDirectory)).toBe(true);
		} finally {
			rmSyncSpy.mockRestore();
			rmSpy.mockRestore();
			warnSpy.mockRestore();
			fs.rmSync(scriptDirectory, { recursive: true, force: true });
		}
	});

	it("rejects a filter_complex flag without its graph argument", () => {
		expect(() =>
			prepareFFmpegFilterComplexScripts({
				args: ["-hide_banner", "-filter_complex"],
				commandLengthThreshold: 1,
				temporaryDirectory: tempRoot,
			})
		).toThrow("FFmpeg filter_complex is missing its graph");
		expect(fs.readdirSync(tempRoot)).toEqual([]);
	});
});
