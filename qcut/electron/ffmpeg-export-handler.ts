/**
 * FFmpeg Export Handler
 *
 * The main export-video-cli IPC handler supporting three export modes:
 * - Mode 1: Direct copy (fast, lossless concat) for sequential videos
 * - Mode 1.5: Video normalization with FFmpeg padding
 * - Mode 2: Direct video with FFmpeg filters for text/stickers/effects
 *
 * Location: electron/ffmpeg-export-handler.ts
 */

import { ipcMain, type IpcMainInvokeEvent } from "electron";
import { spawn, type ChildProcess } from "child_process";
import path from "path";
import fs from "fs";
import type { TempManager } from "./temp-manager.js";

import type {
	VideoSource,
	ExportOptions,
	ExportResult,
	FFmpegError,
	FFmpegProgress,
} from "./ffmpeg/types";

import {
	MAX_EXPORT_DURATION,
	debugLog,
	getFFmpegPath,
	parseProgress,
	probeVideoFile,
} from "./ffmpeg/utils";

import {
	canCopyPicture,
	copyFallbackAudio,
} from "./ffmpeg/copy-compatibility.js";
import { buildFFmpegArgs } from "./ffmpeg-args-builder.js";
import { prepareAssFontsDirectory } from "./claude/handlers/claude-export-handler/ass-fonts-dir.js";
import { handleWordFilterCut } from "./ffmpeg-export-word-filter.js";
import { handleMode1_5 } from "./ffmpeg-export-mode15.js";
import { validateAudioInputStreams } from "./ffmpeg/audio-input-validation.js";
import { prepareExportFilterScripts } from "./ffmpeg/filter-complex-script.js";
import { formatFFmpegFailure } from "./ffmpeg/process-error.js";
import { resolveNeuralVideoSources } from "./ffmpeg/neural-video-sources.js";
import { withAlphaDecoders } from "./ffmpeg/video-alpha-probe.js";

/**
 * Registers the export-video-cli IPC handler.
 *
 * This is the main video export handler that orchestrates all 3 export modes.
 */
export function setupExportHandler(tempManager: TempManager): void {
	ipcMain.handle(
		"export-video-cli",
		async (
			event: IpcMainInvokeEvent,
			options: ExportOptions
		): Promise<ExportResult> => {
			const {
				sessionId,
				width,
				height,
				fps,
				quality,
				duration,
				audioFiles: requestedAudioFiles = [],
				textFilterChain,
				textAssLayers = [],
				textRasterLayers = [],
				stickerFilterChain,
				stickerSources,
				useDirectCopy = false,
			} = options;

			// Early debug logging to diagnose export issues
			debugLog(
				"🔍 [FFMPEG HANDLER] ============================================"
			);
			debugLog("🔍 [FFMPEG HANDLER] Export options received:");
			debugLog(
				"🔍 [FFMPEG HANDLER]   - stickerFilterChain:",
				stickerFilterChain
					? `present (${stickerFilterChain.length} chars)`
					: "none"
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - stickerSources:",
				stickerSources?.length ?? 0
			);
			debugLog("🔍 [FFMPEG HANDLER]   - sessionId:", sessionId);
			debugLog("🔍 [FFMPEG HANDLER]   - dimensions:", `${width}x${height}`);
			debugLog("🔍 [FFMPEG HANDLER]   - fps:", fps);
			debugLog("🔍 [FFMPEG HANDLER]   - quality:", quality);
			debugLog("🔍 [FFMPEG HANDLER]   - duration:", duration);
			debugLog("🔍 [FFMPEG HANDLER]   - useDirectCopy:", useDirectCopy);
			debugLog("🔍 [FFMPEG HANDLER]   - useVideoInput:", options.useVideoInput);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - videoInputPath:",
				options.videoInputPath
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - videoSources count:",
				options.videoSources?.length || 0
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - optimizationStrategy:",
				options.optimizationStrategy
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - wordFilterSegments count:",
				options.wordFilterSegments?.length || 0
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - filterChain:",
				options.filterChain ? "present" : "none"
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - textFilterChain:",
				textFilterChain ? "present" : "none"
			);
			debugLog(
				"🔍 [FFMPEG HANDLER]   - stickerFilterChain:",
				stickerFilterChain ? "present" : "none"
			);
			if (options.videoSources && options.videoSources.length > 0) {
				debugLog("🔍 [FFMPEG HANDLER] Video sources:");
				for (const [i, v] of options.videoSources.entries()) {
					debugLog(`🔍 [FFMPEG HANDLER]   [${i}] path: ${v.path}`);
					debugLog(
						`🔍 [FFMPEG HANDLER]   [${i}] duration: ${v.duration}, trimStart: ${v.trimStart}, trimEnd: ${v.trimEnd}`
					);
				}
			}
			debugLog(
				"🔍 [FFMPEG HANDLER] ============================================"
			);

			// Validate sticker configuration
			if (
				stickerFilterChain &&
				(!stickerSources || stickerSources.length === 0)
			) {
				throw new Error(
					"Sticker filter chain provided without sticker sources"
				);
			}
			if (
				options.imageFilterChain &&
				(!options.imageSources || options.imageSources.length === 0)
			) {
				throw new Error("Image filter chain provided without image sources");
			}

			// Check if any video has trim values (concat demuxer can't handle per-video trimming)
			const hasTrimmedVideos =
				options.videoSources &&
				options.videoSources.length > 1 &&
				options.videoSources.some(
					(v: VideoSource) =>
						(v.trimStart && v.trimStart > 0) || (v.trimEnd && v.trimEnd > 0)
				);

			if (hasTrimmedVideos) {
				debugLog(
					"[FFmpeg] Trimmed videos detected in multi-video mode - will use Mode 1.5 normalization"
				);
			}

			// Disable direct copy when stickers, text, or trimmed multi-videos are present
			const effectiveUseDirectCopy =
				useDirectCopy &&
				!textFilterChain &&
				textAssLayers.length === 0 &&
				textRasterLayers.length === 0 &&
				!stickerFilterChain &&
				!options.filterChain &&
				!options.imageFilterChain &&
				!(options.imageSources && options.imageSources.length > 0) &&
				!(options.videoTransitions && options.videoTransitions.length > 0) &&
				!(options.audioCrossfades && options.audioCrossfades.length > 0) &&
				!hasTrimmedVideos;

			// Validate duration to prevent crashes or excessive resource usage
			const validatedDuration = Math.min(
				Math.max(duration || 0.1, 0.1),
				MAX_EXPORT_DURATION
			);
			const audioValidation = await validateAudioInputStreams({
				audioFiles: requestedAudioFiles,
			});
			const audioFiles = audioValidation.audioFiles;
			for (const skippedPath of audioValidation.skippedPaths) {
				debugLog(
					`[FFmpeg] Skipping media without an audio stream: ${skippedPath}`
				);
			}
			for (const unverifiedPath of audioValidation.unverifiedPaths) {
				debugLog(
					`[FFmpeg] Audio stream probe unavailable; retaining input: ${unverifiedPath}`
				);
			}
			const copySources = options.videoSources ?? [];
			if (effectiveUseDirectCopy && copySources.length === 0) {
				throw new Error("Direct copy requires at least one video source");
			}
			const probes = effectiveUseDirectCopy
				? await Promise.all(copySources.map(({ path }) => probeVideoFile(path)))
				: [];
			const copyMismatch =
				effectiveUseDirectCopy &&
				!canCopyPicture({ probes, width, height, fps });
			const normalize =
				options.optimizationStrategy === "video-normalization" || copyMismatch;
			const normalizedAudio =
				copyMismatch &&
				options.includeEmbeddedAudio !== false &&
				audioFiles.length === 0
					? copyFallbackAudio({ sources: copySources, probes })
					: audioFiles;
			const validatedOptions = { ...options, audioFiles };
			// RIFE has to finish before the graph is built: each "neural" source is
			// swapped for a lossless intermediate covering exactly its read window.
			const timelineVideoSources = options.videoSources?.some(
				(source) => source.frameInterpolation === "neural"
			)
				? await resolveNeuralVideoSources({
						videoSources: options.videoSources,
						fps,
						workDir: path.join(tempManager.getFrameDir(sessionId), "neural"),
					})
				: options.videoSources;
			// A VP9 clip with alpha decodes through libvpx, or its clear pixels
			// turn black over everything under it.
			const videoSources = timelineVideoSources
				? await withAlphaDecoders({ sources: timelineVideoSources })
				: timelineVideoSources;

			return new Promise<ExportResult>((resolve, reject) => {
				// Get session directories
				const frameDir: string = tempManager.getFrameDir(sessionId);
				const outputDir: string = tempManager.getOutputDir(sessionId);
				const outputFile: string = path.join(outputDir, "output.mp4");
				const textAssLayerPaths: Array<{
					path: string;
					blendMode: (typeof textAssLayers)[number]["blendMode"];
					trackOrder?: number;
					elementOrder?: number;
				}> = [];
				let assFontsDirectory: string | undefined;
				if (textAssLayers.length > 0) {
					fs.mkdirSync(frameDir, { recursive: true });
					for (const [index, layer] of textAssLayers.entries()) {
						const layerPath = path.join(frameDir, `text-overlay-${index}.ass`);
						fs.writeFileSync(layerPath, layer.content, "utf8");
						textAssLayerPaths.push({
							path: layerPath,
							blendMode: layer.blendMode,
							trackOrder: layer.trackOrder,
							elementOrder: layer.elementOrder,
						});
					}
					assFontsDirectory = prepareAssFontsDirectory({
						scripts: textAssLayers.map((layer) => layer.content),
						directory: path.join(frameDir, "ass-fonts"),
					});
				}

				// Construct FFmpeg arguments
				let ffmpegPath: string;
				try {
					ffmpegPath = getFFmpegPath();
				} catch (error: any) {
					reject(error);
					return;
				}

				const buildArgs = () =>
					buildFFmpegArgs({
						inputDir: frameDir,
						outputFile,
						width,
						height,
						fps,
						quality,
						duration: validatedDuration,
						audioFiles,
						audioCrossfades: options.audioCrossfades,
						audioMixConfig: options.audioMixConfig,
						filterChain: options.filterChain,
						textFilterChain,
						textAssLayers: textAssLayerPaths,
						assFontsDirectory,
						textRasterLayers,
						useDirectCopy: effectiveUseDirectCopy,
						includeEmbeddedAudio: options.includeEmbeddedAudio,
						videoSources,
						videoTransitions: options.videoTransitions,
						stickerFilterChain,
						stickerSources,
						imageFilterChain: options.imageFilterChain,
						imageSources: options.imageSources,
						useVideoInput: options.useVideoInput || false,
						videoInputPath: options.videoInputPath,
						trimStart: options.trimStart,
						trimEnd: options.trimEnd,
						backgroundColor: options.backgroundColor,
					});

				// Use async IIFE to handle validation properly
				(async () => {
					// Debug: Log the optimization strategy received
					console.log(
						`🔍 [FFMPEG HANDLER] Received optimizationStrategy: "${options.optimizationStrategy}"`
					);
					console.log(
						`🔍 [FFMPEG HANDLER] effectiveUseDirectCopy: ${effectiveUseDirectCopy}`
					);
					console.log(
						`🔍 [FFMPEG HANDLER] videoSources count: ${options.videoSources?.length || 0}`
					);
					console.log(
						`🔍 [FFMPEG HANDLER] useVideoInput: ${options.useVideoInput}`
					);

					// =============================================================================
					// MODE 1.5: Video Normalization with FFmpeg Padding
					// =============================================================================
					if (normalize) {
						await handleMode1_5(
							validatedOptions,
							ffmpegPath,
							frameDir,
							outputFile,
							width,
							height,
							fps,
							normalizedAudio,
							event,
							resolve,
							reject,
							{ probes }
						);
						return;
					}

					if (
						options.wordFilterSegments &&
						options.wordFilterSegments.length > 0
					) {
						await handleWordFilterCut({
							options: validatedOptions,
							ffmpegPath,
							outputFile,
							event,
							resolve,
							reject,
						});
						return;
					}

					if (options.useVideoInput && options.videoInputPath) {
						// MODE 2: Direct video input with filters
						console.log(
							"⚡ [MODE 2 VALIDATION] Validating video input file..."
						);

						if (!fs.existsSync(options.videoInputPath)) {
							reject(
								new Error(
									`Mode 2 video input not found: ${options.videoInputPath}`
								)
							);
							return;
						}

						console.log(
							"⚡ [MODE 2 VALIDATION] ✅ Video file validated successfully"
						);
					}

					const args = buildArgs();

					// Ensure output directory exists
					const outputDirPath: string = path.dirname(outputFile);
					if (!fs.existsSync(outputDirPath)) {
						fs.mkdirSync(outputDirPath, { recursive: true });
					}

					// Try to run FFmpeg directly
					let cleanupFilterScripts: () => Promise<boolean> = async () => true;
					const cleanupFilterScriptsSafely = async (): Promise<void> => {
						try {
							await cleanupFilterScripts();
						} catch (error) {
							console.warn("[FFmpeg] Filter script cleanup failed", error);
						}
					};
					try {
						const preparedFilterScripts = await prepareExportFilterScripts({
							args,
							ffmpegPath,
							temporaryDirectory: outputDirPath,
						});
						cleanupFilterScripts = preparedFilterScripts.cleanup;
						const ffmpegProc: ChildProcess = spawn(
							ffmpegPath,
							preparedFilterScripts.args,
							{
								windowsHide: true,
								stdio: ["ignore", "pipe", "pipe"],
							}
						);

						let stderrOutput = "";
						let stdoutOutput = "";

						ffmpegProc.stdout?.on("data", (chunk: Buffer) => {
							stdoutOutput += chunk.toString();
						});

						ffmpegProc.stderr?.on("data", (chunk: Buffer) => {
							const text: string = chunk.toString();
							stderrOutput += text;

							const progress: FFmpegProgress | null = parseProgress(text);
							if (progress) {
								event.sender?.send?.("ffmpeg-progress", progress);
							}
						});

						ffmpegProc.on("error", async (err: Error) => {
							await cleanupFilterScriptsSafely();
							reject(err);
						});

						ffmpegProc.on(
							"close",
							async (code: number | null, signal: string | null) => {
								await cleanupFilterScriptsSafely();
								if (code === 0) {
									resolve({
										success: true,
										outputFile,
										method: "spawn",
									});
								} else {
									const error: FFmpegError = new Error(
										formatFFmpegFailure({ code, stderr: stderrOutput })
									) as FFmpegError;
									error.code = code || undefined;
									error.signal = signal || undefined;
									error.stderr = stderrOutput;
									error.stdout = stdoutOutput;
									reject(error);
								}
							}
						);

						return;
					} catch {
						await cleanupFilterScriptsSafely();
						// Direct spawn failed
					}

					// Fallback: Manual export instructions
					const inputPattern: string = path.join(frameDir, "frame-%04d.png");
					reject(
						new Error(
							`FFmpeg process spawning restricted. Please run manually:\n\nffmpeg -y -framerate 30 -i "${inputPattern}" -c:v libx264 -preset fast -crf 23 -t 5 -pix_fmt yuv420p "${outputFile}"`
						)
					);
				})().catch(reject);
			});
		}
	);
}
