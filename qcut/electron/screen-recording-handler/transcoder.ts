import { spawn } from "node:child_process";
import { open } from "node:fs/promises";
import { getFFmpegPath } from "../ffmpeg/utils.js";
import {
	SCREEN_RECORDING_OUTPUT_FORMAT,
	FILE_EXTENSION,
	type ActiveScreenRecordingSession,
} from "./types.js";
import { log } from "./logger.js";
import { replaceExtension } from "./path-utils.js";
import { removeFileIfExists, moveFile } from "./file-ops.js";
import { buildScreenRecordingTranscodeArgs } from "./transcode-settings.js";

export async function transcodeWebmToMp4({
	inputPath,
	outputPath,
}: {
	inputPath: string;
	outputPath: string;
}): Promise<void> {
	try {
		const ffmpegPath = getFFmpegPath();
		const args = buildScreenRecordingTranscodeArgs({
			inputPath,
			outputPath,
		});

		await new Promise<void>((resolve, reject) => {
			try {
				const ffmpegProcess = spawn(ffmpegPath, args, {
					stdio: ["ignore", "ignore", "pipe"],
					windowsHide: true,
				});

				/** Short recordings should finish well within one minute at the fast preset. */
				const TRANSCODE_TIMEOUT_MS = 60_000;
				const timeout = setTimeout(() => {
					ffmpegProcess.kill();
					reject(
						new Error(
							`FFmpeg conversion timed out after ${TRANSCODE_TIMEOUT_MS}ms`
						)
					);
				}, TRANSCODE_TIMEOUT_MS);

				let stderrOutput = "";

				ffmpegProcess.stderr?.on("data", (chunk: Buffer) => {
					stderrOutput += chunk.toString();
				});

				ffmpegProcess.on("error", (error) => {
					clearTimeout(timeout);
					reject(
						new Error(
							`Failed to start FFmpeg process: ${error instanceof Error ? error.message : String(error)}`
						)
					);
				});

				ffmpegProcess.on("close", (code) => {
					clearTimeout(timeout);
					if (code === 0) {
						resolve();
						return;
					}
					reject(
						new Error(
							`FFmpeg conversion failed with code ${String(code)}: ${stderrOutput.trim() || "unknown error"}`
						)
					);
				});
			} catch (error: unknown) {
				reject(
					new Error(
						`Failed to configure FFmpeg process: ${error instanceof Error ? error.message : String(error)}`
					)
				);
			}
		});
	} catch (error: unknown) {
		throw new Error(
			`Failed to transcode recording to MP4: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

// Chromium uses the same EBML container signature for WebM and Matroska.
function hasMatroskaDocType({ header }: { header: Buffer }): boolean {
	if (header.length < 5 || header.readUInt32BE(0) !== 0x1a45dfa3) return false;
	let offset = 4;
	function readSize(): number {
		const first = header[offset++];
		const width = Math.clz32(first) - 23;
		if (width > 8 || offset + width - 1 > header.length) return -1;
		let size = first & (0xff >>> width);
		for (let i = 1; i < width; i++) size = size * 256 + header[offset++];
		return size;
	}

	const size = readSize();
	const end = offset + size;
	if (size < 0 || end > header.length) return false;
	while (offset < end) {
		const idWidth = Math.clz32(header[offset]) - 23;
		if (idWidth > 4 || offset + idWidth >= end) return false;
		const id = header.readUIntBE(offset, idWidth);
		offset += idWidth;
		const length = readSize();
		if (length < 0 || offset + length > end) return false;
		if (id === 0x4282) {
			return (
				length === 8 &&
				header.toString("latin1", offset, offset + length) === "matroska"
			);
		}
		offset += length;
	}
	return false;
}

async function getCaptureExtension({
	filePath,
}: {
	filePath: string;
}): Promise<string> {
	try {
		const file = await open(filePath, "r");
		try {
			const { buffer, bytesRead } = await file.read(Buffer.alloc(256));
			if (hasMatroskaDocType({ header: buffer.subarray(0, bytesRead) }))
				return ".mkv";
		} finally {
			await file.close();
		}
	} catch {
		// A failed header read must not discard the recording.
	}
	return FILE_EXTENSION.WEBM;
}

async function preserveCapture({
	sourcePath,
	targetPath,
}: {
	sourcePath: string;
	targetPath: string;
}): Promise<string> {
	// Reserve the destination before rename, which would overwrite a prior recording.
	try {
		const reservation = await open(targetPath, "wx");
		await reservation.close();
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		const alternate = replaceExtension({
			filePath: sourcePath,
			extension: ".mkv",
		});
		if (targetPath.endsWith(FILE_EXTENSION.WEBM) || targetPath === alternate)
			return sourcePath;
		return preserveCapture({ sourcePath, targetPath: alternate });
	}
	try {
		await moveFile({ sourcePath, targetPath });
		return targetPath;
	} catch (error) {
		await removeFileIfExists({ filePath: targetPath });
		throw error;
	}
}

export async function finalizeRecordingOutput({
	sessionData,
}: {
	sessionData: Pick<
		ActiveScreenRecordingSession,
		"captureFilePath" | "filePath" | "outputFormat"
	>;
}): Promise<string> {
	try {
		if (sessionData.outputFormat === SCREEN_RECORDING_OUTPUT_FORMAT.WEBM) {
			return sessionData.captureFilePath;
		}

		await transcodeWebmToMp4({
			inputPath: sessionData.captureFilePath,
			outputPath: sessionData.filePath,
		});
		await removeFileIfExists({ filePath: sessionData.captureFilePath });
		return sessionData.filePath;
	} catch (error: unknown) {
		const extension = await getCaptureExtension({
			filePath: sessionData.captureFilePath,
		});
		const targetPath = replaceExtension({
			filePath: sessionData.filePath,
			extension,
		});

		try {
			const fallbackPath = await preserveCapture({
				sourcePath: sessionData.captureFilePath,
				targetPath,
			});
			log.warn(
				"[ScreenRecordingIPC] MP4 conversion failed, retaining original capture:",
				error
			);
			return fallbackPath;
		} catch (fallbackError: unknown) {
			throw new Error(
				`Failed to finalize recording output: ${error instanceof Error ? error.message : String(error)}; fallback failed: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`
			);
		}
	}
}

export async function cleanupSessionFiles({
	sessionData,
}: {
	sessionData: ActiveScreenRecordingSession;
}): Promise<void> {
	try {
		await removeFileIfExists({ filePath: sessionData.captureFilePath });
		if (sessionData.filePath !== sessionData.captureFilePath) {
			await removeFileIfExists({ filePath: sessionData.filePath });
		}
	} catch {
		// best-effort cleanup
	}
}
