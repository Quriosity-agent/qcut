import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkBinaryVersion } from "./health.js";
import { isPackagedFFmpegPath } from "./paths.js";
import { removeTemporaryDirectory } from "./temporary-files.js";

export interface PreparedFFmpegFilterScripts {
	args: string[];
	scriptPaths: string[];
	cleanup: () => Promise<boolean>;
}

const MAX_INLINE_FFMPEG_ARGUMENT_CODE_UNITS = 16_000;

export type FilterScriptOption = "-/filter_complex" | "-filter_complex_script";

// FFmpeg 6.0 needs the legacy spelling. FFmpeg 9.1 rejects it.
const SLASH_OPTION_MINIMUM_MAJOR = 7;
const filterScriptOptions = new Map<string, Promise<FilterScriptOption>>();

function needsFilterScript({
	args,
	commandLengthThreshold,
}: {
	args: readonly string[];
	commandLengthThreshold: number;
}): boolean {
	if (!args.includes("-filter_complex")) return false;
	const estimatedCommandCodeUnits = args.reduce(
		(total, argument) => total + argument.length + 3,
		0
	);
	return estimatedCommandCodeUnits > commandLengthThreshold;
}

interface FilterCommand {
	args: readonly string[];
	ffmpegPath: string;
	commandLengthThreshold?: number;
}

/** The packaged binary is pinned. Only large graphs on other binaries need a probe. */
export function selectFilterScriptOption({
	ffmpegPath,
	args,
	commandLengthThreshold = MAX_INLINE_FFMPEG_ARGUMENT_CODE_UNITS,
}: FilterCommand): Promise<FilterScriptOption> | undefined {
	if (!needsFilterScript({ args, commandLengthThreshold })) return;
	if (isPackagedFFmpegPath({ ffmpegPath })) return;
	const known = filterScriptOptions.get(ffmpegPath);
	if (known) return known;

	const selected = checkBinaryVersion({
		binaryPath: ffmpegPath,
		binaryName: "FFmpeg",
	}).then(({ ok, version, error }): FilterScriptOption => {
		if (!ok) {
			filterScriptOptions.delete(ffmpegPath);
			console.warn("[FFmpeg] Version check for a filter script failed", error);
			return "-/filter_complex";
		}
		// Nightlies without a release number use the current spelling.
		return Number.parseInt(version, 10) < SLASH_OPTION_MINIMUM_MAJOR
			? "-filter_complex_script"
			: "-/filter_complex";
	});
	filterScriptOptions.set(ffmpegPath, selected);
	return selected;
}

export async function prepareExportFilterScripts({
	ffmpegPath,
	args,
	commandLengthThreshold,
	temporaryDirectory,
}: FilterCommand & {
	temporaryDirectory?: string;
}): Promise<PreparedFFmpegFilterScripts> {
	const scriptOption = await selectFilterScriptOption({
		ffmpegPath,
		args,
		commandLengthThreshold,
	});
	return prepareFFmpegFilterComplexScripts({
		args,
		scriptOption,
		commandLengthThreshold,
		temporaryDirectory,
	});
}

function retryableDirectoryCleanup({
	directory,
}: {
	directory: string;
}): () => Promise<boolean> {
	let cleanupPromise: Promise<boolean> | undefined;
	return () => {
		if (cleanupPromise) return cleanupPromise;
		const pendingCleanup = removeTemporaryDirectory({ directory }).then(
			(removed) => {
				if (!removed) cleanupPromise = undefined;
				return removed;
			},
			(error) => {
				cleanupPromise = undefined;
				throw error;
			}
		);
		cleanupPromise = pendingCleanup;
		return pendingCleanup;
	};
}

export function prepareFFmpegFilterComplexScripts({
	args,
	scriptOption = "-/filter_complex",
	temporaryDirectory = os.tmpdir(),
	commandLengthThreshold = MAX_INLINE_FFMPEG_ARGUMENT_CODE_UNITS,
}: {
	args: readonly string[];
	/** From `selectFilterScriptOption`, for the binary that runs the command. */
	scriptOption?: FilterScriptOption;
	temporaryDirectory?: string;
	commandLengthThreshold?: number;
}): PreparedFFmpegFilterScripts {
	for (let index = 0; index < args.length; index += 1) {
		if (args[index] !== "-filter_complex") continue;
		if (typeof args[index + 1] !== "string") {
			throw new Error("FFmpeg filter_complex is missing its graph");
		}
		index += 1;
	}
	if (!needsFilterScript({ args, commandLengthThreshold })) {
		return {
			args: [...args],
			scriptPaths: [],
			cleanup: async () => true,
		};
	}

	const directory = fs.mkdtempSync(
		path.join(temporaryDirectory, "qcut-ffmpeg-filter-")
	);
	const scriptPaths: string[] = [];
	const cleanup = retryableDirectoryCleanup({ directory });

	try {
		const preparedArgs: string[] = [];
		for (let index = 0; index < args.length; index += 1) {
			const argument = args[index];
			if (argument !== "-filter_complex") {
				preparedArgs.push(argument);
				continue;
			}
			const filterGraph = args[index + 1];
			if (typeof filterGraph !== "string") {
				throw new Error("FFmpeg filter_complex is missing its graph");
			}
			const scriptPath = path.join(
				directory,
				`graph-${scriptPaths.length}-${randomUUID()}.ffscript`
			);
			fs.writeFileSync(scriptPath, filterGraph, {
				encoding: "utf8",
				mode: 0o600,
			});
			scriptPaths.push(scriptPath);
			preparedArgs.push(scriptOption, scriptPath);
			index += 1;
		}
		return { args: preparedArgs, scriptPaths, cleanup };
	} catch (error) {
		void cleanup().catch(() => undefined);
		throw error;
	}
}
