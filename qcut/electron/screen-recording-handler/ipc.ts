import {
	BrowserWindow,
	desktopCapturer,
	dialog,
	ipcMain,
	shell,
	systemPreferences,
	type IpcMainInvokeEvent,
} from "electron";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import type {
	ActiveScreenRecordingSession,
	ScreenCaptureSource,
	StartScreenRecordingOptions,
	StartScreenRecordingResult,
	AppendScreenRecordingChunkOptions,
	AppendScreenRecordingChunkResult,
	StopScreenRecordingOptions,
	StopScreenRecordingResult,
	ForceStopScreenRecordingResult,
	ScreenRecordingStatus,
} from "./types.js";
import { resolveOutputPath, resolveOutputFormat } from "./path-utils.js";
import {
	buildCaptureFilePath,
	ensureParentDirectory,
	listCaptureSources,
	getCurrentWindowSourceId,
	pickSource,
	waitForStreamOpen,
	appendChunkToSession,
	closeStream,
	removeFileIfExists,
	getFileSize,
} from "./file-ops.js";
import { finalizeRecordingOutput, cleanupSessionFiles } from "./transcoder.js";
import {
	getActiveSession,
	setActiveSession,
	setPendingCaptureSource,
	ensureDisplayMediaHandlerConfigured,
	buildStatus,
} from "./session.js";
import { CursorTelemetryRecorder, getCaptureRect } from "./cursor-telemetry.js";
import { createAgentPointerCursorProvider } from "./agent-pointer-cursor.js";
import {
	writeCursorTelemetry,
	readCursorTelemetry,
} from "./cursor-telemetry-io.js";
import { diagnoseScreenRecording } from "./diagnostics.js";
import { probeMediaDurationMs } from "../ffmpeg/utils.js";

const cursorRecorder = new CursorTelemetryRecorder();

interface PendingStop {
	interrupt: () => void;
	result: Promise<StopScreenRecordingResult>;
}

let pendingStop: PendingStop | null = null;

function claimRecording({
	session,
	discard,
}: {
	session: ActiveScreenRecordingSession;
	discard: boolean;
}): PendingStop {
	setActiveSession(null);
	const { fileStream, writeQueue } = session;
	let interrupted = false;
	let unblock!: () => void;
	const forced = new Promise<void>((resolve) => {
		unblock = resolve;
	});
	const drained = writeQueue.then(() => {
		if (!interrupted && !fileStream.closed) return closeStream({ fileStream });
	});
	const interrupt = () => {
		if (interrupted) return;
		interrupted = true;
		// A destroyed stream need not complete a pending write callback.
		unblock();
		if (!fileStream.destroyed) fileStream.destroy();
	};
	const result = finishRecording({
		session,
		discard,
		ready: Promise.race([forced, drained]),
	}).finally(() => {
		pendingStop = null;
	});
	pendingStop = { interrupt, result };
	return pendingStop;
}

async function finishRecording({
	session,
	discard,
	ready,
}: {
	session: ActiveScreenRecordingSession;
	discard: boolean;
	ready: Promise<void>;
}): Promise<StopScreenRecordingResult> {
	const now = Date.now();
	const wallDurationMs = Math.max(0, now - session.startedAt);
	let durationMs = Math.max(
		0,
		now - (session.firstChunkAt ?? session.startedAt)
	);
	let durationVerified = false;
	try {
		const telemetry = cursorRecorder.isRecording()
			? cursorRecorder.stop()
			: null;
		await ready;
		let filePath: string | null = null;
		let bytesWritten = session.bytesWritten;
		if (discard) {
			await cleanupSessionFiles({ sessionData: session });
		} else {
			filePath = await finalizeRecordingOutput({ sessionData: session });
			bytesWritten = await getFileSize({ filePath });
			if (!bytesWritten) throw new Error("Final recording is missing or empty");
			try {
				durationMs = await probeMediaDurationMs({ mediaPath: filePath });
				durationVerified = true;
			} catch {
				// Keep the first-chunk estimate if probing is unavailable.
			}
			if (telemetry) {
				try {
					await writeCursorTelemetry(filePath, telemetry);
				} catch {
					// A sidecar failure must not discard the video.
				}
			}
		}
		return {
			success: true,
			filePath,
			bytesWritten,
			durationMs,
			discarded: discard,
			wallDurationMs,
			firstChunkAt: session.firstChunkAt,
			chunkCount: session.chunkCount,
			durationVerified,
		};
	} catch (error) {
		if (!session.fileStream.destroyed) session.fileStream.destroy();
		await cleanupSessionFiles({ sessionData: session });
		throw new Error(
			`Failed to stop screen recording: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

export async function forceStopActiveScreenRecordingSession(): Promise<ForceStopScreenRecordingResult> {
	const session = getActiveSession();
	const stop =
		pendingStop ??
		(session ? claimRecording({ session, discard: false }) : null);
	if (!stop) return { success: true, wasRecording: false };

	stop.interrupt();
	try {
		const { filePath, ...result } = await stop.result;
		return { ...result, wasRecording: true, filePath: filePath ?? undefined };
	} catch (error) {
		return {
			success: false,
			wasRecording: true,
			discarded: true,
			error: error instanceof Error ? error.message : String(error),
		};
	}
}

export function setupScreenRecordingIPC(): void {
	ensureDisplayMediaHandlerConfigured();

	ipcMain.handle(
		"screen:getSources",
		async (event: IpcMainInvokeEvent): Promise<ScreenCaptureSource[]> => {
			try {
				const currentWindowSourceId = getCurrentWindowSourceId({ event });
				return await listCaptureSources({ currentWindowSourceId });
			} catch (error: unknown) {
				throw new Error(
					`Failed to fetch screen sources: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
	);

	ipcMain.handle(
		"screen:startRecording",
		async (
			event: IpcMainInvokeEvent,
			options: StartScreenRecordingOptions = {}
		): Promise<StartScreenRecordingResult> => {
			let pendingStream: fs.WriteStream | null = null;
			let pendingOutputPath: string | null = null;
			let pendingCapturePath: string | null = null;
			let createdSession = false;

			try {
				if (getActiveSession() || pendingStop) {
					throw new Error("Screen recording is already active");
				}

				// Check macOS screen recording permission.
				// On macOS Sequoia+, getMediaAccessStatus can lag the real TCC
				// state (stale "denied" after a fresh grant, and vice versa).
				// `QCUT_SKIP_PERMISSION_CHECK=1` bypasses this so getDisplayMedia
				// itself becomes the source of truth — useful when the status
				// query and the TCC DB disagree.
				const skipPermCheck = process.env.QCUT_SKIP_PERMISSION_CHECK === "1";
				if (process.platform === "darwin" && !skipPermCheck) {
					const screenAccess = systemPreferences.getMediaAccessStatus("screen");
					if (screenAccess === "denied" || screenAccess === "restricted") {
						const win = BrowserWindow.getAllWindows()[0];
						const { response } = await dialog.showMessageBox(
							win ?? ({} as BrowserWindow),
							{
								type: "warning",
								title: "Screen Recording Permission Required",
								message:
									"QCut needs screen recording permission to capture your screen.",
								detail:
									'Click "Open Settings" to grant access, then toggle on QCut/Electron and retry.',
								buttons: ["Open Settings", "Cancel"],
								defaultId: 0,
								cancelId: 1,
							}
						);
						if (response === 0) {
							shell.openExternal(
								"x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
							);
						}
						throw new Error(
							"Screen recording permission not granted. Please allow access in System Settings > Privacy & Security > Screen Recording, then retry."
						);
					}
				}

				const currentWindowSourceId = getCurrentWindowSourceId({ event });
				const sources = await listCaptureSources({ currentWindowSourceId });
				const selectedSource = pickSource({
					sources,
					requestedSourceId: options.sourceId,
					currentWindowSourceId,
				});

				const sessionId = randomUUID();
				const outputPath = resolveOutputPath({
					filePath: options.filePath,
					fileName: options.fileName,
				});
				const outputFormat = resolveOutputFormat({ filePath: outputPath });
				const captureFilePath = buildCaptureFilePath({
					outputPath,
					sessionId,
					outputFormat,
				});

				pendingOutputPath = outputPath;
				pendingCapturePath = captureFilePath;

				await ensureParentDirectory({ filePath: captureFilePath });

				const fileStream = fs.createWriteStream(captureFilePath, {
					flags: "w",
				});
				pendingStream = fileStream;
				await waitForStreamOpen({ fileStream });

				const startedAt = Date.now();
				setActiveSession({
					sessionId,
					sourceId: selectedSource.id,
					sourceName: selectedSource.name,
					filePath: outputPath,
					captureFilePath,
					outputFormat,
					startedAt,
					bytesWritten: 0,
					firstChunkAt: null,
					lastChunkAt: null,
					chunkCount: 0,
					ownerWebContentsId: event.sender.id,
					fileStream,
					mimeType: options.mimeType ?? null,
					writeQueue: Promise.resolve(),
				});
				createdSession = true;

				// Pre-resolve the full DesktopCapturerSource for the display media handler.
				// This MUST happen before returning, because the renderer will call
				// getDisplayMedia() immediately after — and the handler must respond
				// synchronously to produce a working MediaRecorder stream.
				try {
					const rawSources = await desktopCapturer.getSources({
						types: ["window", "screen"],
						thumbnailSize: { width: 1, height: 1 },
						fetchWindowIcons: false,
					});
					const rawSource = rawSources.find((s) => s.id === selectedSource.id);
					if (rawSource) {
						setPendingCaptureSource(rawSource);
					}
				} catch {
					// Non-fatal: handler will fall back to async resolve
				}

				// Start cursor telemetry capture
				const captureRect = getCaptureRect(selectedSource.id);
				cursorRecorder.start(captureRect, {
					provider: createAgentPointerCursorProvider({
						win:
							BrowserWindow.fromWebContents(event.sender) ??
							BrowserWindow.getAllWindows()[0],
					}),
				});

				return {
					sessionId,
					sourceId: selectedSource.id,
					sourceName: selectedSource.name,
					filePath: outputPath,
					startedAt,
					mimeType: options.mimeType ?? null,
				};
			} catch (error: unknown) {
				const currentSession = getActiveSession();
				if (createdSession && currentSession?.fileStream) {
					try {
						await closeStream({ fileStream: currentSession.fileStream });
					} catch {
						// best-effort stream cleanup
					}
				}

				if (
					pendingStream &&
					!pendingStream.closed &&
					!pendingStream.destroyed
				) {
					try {
						pendingStream.destroy();
					} catch {
						// best-effort stream cleanup
					}
				}

				if (createdSession && currentSession) {
					setActiveSession(null);
					await cleanupSessionFiles({ sessionData: currentSession });
				}

				if (pendingCapturePath) {
					await removeFileIfExists({ filePath: pendingCapturePath });
				}
				if (pendingOutputPath && pendingOutputPath !== pendingCapturePath) {
					await removeFileIfExists({ filePath: pendingOutputPath });
				}
				throw new Error(
					`Failed to start screen recording: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
	);

	ipcMain.handle(
		"screen:appendChunk",
		async (
			event: IpcMainInvokeEvent,
			options: AppendScreenRecordingChunkOptions
		): Promise<AppendScreenRecordingChunkResult> => {
			try {
				console.log(
					`[ScreenRecordingIPC] appendChunk received: sessionId=${options.sessionId} chunkSize=${options.chunk?.byteLength ?? 0}`
				);
				const session = getActiveSession();
				if (!session) {
					throw new Error("No active screen recording session");
				}

				if (event.sender.id !== session.ownerWebContentsId) {
					throw new Error("Screen recording session owner mismatch");
				}

				if (options.sessionId !== session.sessionId) {
					throw new Error("Invalid screen recording session id");
				}

				const bytesWritten = await appendChunkToSession({
					sessionData: session,
					chunk: options.chunk,
				});

				return { bytesWritten };
			} catch (error: unknown) {
				throw new Error(
					`Failed to append recording chunk: ${error instanceof Error ? error.message : String(error)}`
				);
			}
		}
	);

	ipcMain.handle(
		"screen:stopRecording",
		async (
			event: IpcMainInvokeEvent,
			options: StopScreenRecordingOptions = {}
		): Promise<StopScreenRecordingResult> => {
			const sessionToStop = getActiveSession();
			if (!sessionToStop) {
				return {
					success: false,
					filePath: null,
					bytesWritten: 0,
					durationMs: 0,
					discarded: false,
					error: "No active screen recording session",
				};
			}

			if (event.sender.id !== sessionToStop.ownerWebContentsId) {
				throw new Error("Screen recording session owner mismatch");
			}
			if (
				options.sessionId !== undefined &&
				options.sessionId !== sessionToStop.sessionId
			) {
				throw new Error("Invalid screen recording session id");
			}

			return claimRecording({
				session: sessionToStop,
				discard: options.discard ?? false,
			}).result;
		}
	);

	ipcMain.handle(
		"screen:forceStopRecording",
		async (): Promise<ForceStopScreenRecordingResult> => {
			return await forceStopActiveScreenRecordingSession();
		}
	);

	ipcMain.handle("screen:getStatus", (): ScreenRecordingStatus => {
		try {
			return buildStatus();
		} catch (error: unknown) {
			throw new Error(
				`Failed to fetch screen recording status: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	});

	ipcMain.handle(
		"screen:getPermissionStatus",
		(): "granted" | "denied" | "restricted" | "not-determined" | "unknown" => {
			// On non-macOS platforms Electron doesn't gate screen capture behind
			// TCC — treat as granted so tests run the real flow there.
			if (process.platform !== "darwin") {
				return "granted";
			}
			try {
				return systemPreferences.getMediaAccessStatus("screen");
			} catch {
				return "unknown";
			}
		}
	);

	ipcMain.handle("screen:diagnose", async () => diagnoseScreenRecording());

	ipcMain.handle(
		"screen:getCursorTelemetry",
		async (_event: IpcMainInvokeEvent, videoPath: string) => {
			return await readCursorTelemetry(videoPath);
		}
	);
}
