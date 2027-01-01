/**
 * Export engine — settings resolution, segment collection, FFmpeg execution.
 * @module electron/claude/handlers/claude-export-handler/export-engine
 */

import { app } from "electron";
import { spawn } from "node:child_process";
import * as fsPromises from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import {
	getFFmpegPath,
	parseProgress,
	probeHasAudioStream,
} from "../../../ffmpeg/utils.js";
import { buildFFmpegArgs } from "../../../ffmpeg-args-builder.js";
import { renderTimelineAudioMix } from "./export-audio-mix-pass.js";
import type { ExportAudioValidation } from "../../../types/export-audio-validation.js";
import { validateExportAudioPeak } from "./export-audio-validation.js";
import {
	buildExportSegmentEncodeArgs,
	buildExportSegmentInputArgs,
	createAudioStreamProbe,
	planSegmentPictureRead,
	resolveExportSegmentAudio,
	segmentAudioFormat,
} from "./export-segment-encode.js";
import { moveFile } from "./move-file.js";
import { probeJoinedPictureColor } from "./joined-picture.js";
import {
	createSourceColorReader,
	EXPORT_PICTURE_COLOR_FILTERS,
	exportColorWarnings,
	probeSourceColor,
} from "./source-color.js";
import { runMediaOverlayPass } from "./media-overlay-pass.js";
import { readSegmentBlendFields } from "./media-overlay-source.js";
import {
	audioEffectsNotAppliedWarning,
	buildTimelineAudioFile,
	optionalNumber,
	segmentAudioFields,
} from "./timeline-audio-file.js";
import {
	ExportCancelledError,
	isExportCancelled,
	throwIfCancelled,
} from "./export-cancel.js";
import {
	cameraLayoutForCut,
	readCameraLayout,
} from "../../../native-pipeline/transitions/camera-layout.js";
import { supportsTransitionProxyWindow } from "../../../native-pipeline/transitions/transition-proxy-timing.js";
import { buildXfadeTransitionFilter } from "../../../ffmpeg/transition-filter.js";
import {
	resolveJianyingTransition,
	type JianyingTimelineTransitionSpec,
} from "../../../jianying-transition/jianying-transition-contract.js";
import {
	isStandardTransitionAlias,
	resolveIndependentTimelinePreset,
} from "../../../native-pipeline/transitions/independent-presets.js";
import type {
	AudioFile,
	AudioMixConfig,
	TextRasterLayer,
	VideoSource,
	VideoTransition,
} from "../../../ffmpeg/types.js";
import { videoFitBox } from "../../../ffmpeg/video-fit-box.js";
import { inspectExport } from "../../../ffmpeg/export-inspection.js";
import { buildVideoFitFilter } from "../../../ffmpeg/video-fit-filter.js";
import { buildDurationPreservingFrameInterpolationFilter } from "../../../ffmpeg/frame-interpolation-filter.js";
import { resolveNeuralInterpolationSegment } from "./export-neural-segment.js";
import {
	buildVideoEnhancementFilter,
	hasVideoEnhancements,
	normalizeVideoEnhancements,
} from "../../../ffmpeg/video-enhancement-filter.js";
import {
	buildSegmentTransformFilter,
	clampSegmentCrop,
	isIdentitySegmentTransform,
	type SegmentPositionKeyframe,
	type SegmentTransform,
} from "../../../ffmpeg/segment-transform-filter.js";
import { buildVideoColorFilter } from "../../../ffmpeg/color-filter.js";
import type { VideoColorSettings } from "../../../ffmpeg/color-settings.js";
import {
	ClipColorError,
	readClipColorSettings,
} from "./clip-color-settings.js";
import {
	type MissingClipMedia,
	missingClipMedia,
} from "./missing-clip-media.js";
import { DEFAULT_VISUAL } from "../../../ffmpeg-video-transform.js";
import { prepareAssFontsDirectory } from "./ass-fonts-dir.js";
import { runIndependently } from "./task-pool.js";
import {
	buildPictureWindowConcatArgs,
	layersInPictureWindow,
	planPictureWindow,
	rangeInPictureWindow,
	segmentsInPictureWindow,
} from "./picture-window.js";
import {
	type AdjustmentLayer,
	adjustmentLayersUnderOverlays,
	runAdjustmentLayerPass,
} from "./adjustment-layer-pass.js";
import {
	buildGapSegmentEncodeArgs,
	findTimelineGaps,
	orderConcatEntries,
} from "./gap-segments.js";
import {
	buildConcatLists,
	buildSegmentConcatArgs,
	firstFrameDelay,
	planConcatSpans,
	spanFileCounts,
	standaloneSpan,
} from "./concat-timing.js";
import {
	buildRangeSoundArgs,
	cutPictureToRange,
	layersShowingInRange,
	type PictureLayers,
	rangeFrameCount,
	segmentsShowingInRange,
	type TimelineRange,
} from "./export-range.js";
import {
	checkExportedPicture,
	checkJoinedPicture,
} from "./export-picture-check.js";
import {
	exportStepLogFor,
	exportStepScript,
	graphRebuildReasons,
	graphRebuildWarnings,
	openExportStepLog,
} from "./export-step-log.js";
import { claudeLog } from "../../utils/logger.js";
import { logOperation } from "../../claude-operation-log.js";
import { emitClaudeEvent } from "../claude-events-handler.js";
import { getMediaPath, getMediaType } from "../../utils/helpers.js";
import type {
	ClaudeTimeline,
	ClaudeElement,
	MediaFile,
} from "../../../types/claude-api";
import {
	CLAUDE_EDITOR_EVENT_ACTION,
	CLAUDE_EDITOR_EVENT_CATEGORY,
} from "../../../types/claude-api.js";
import {
	HANDLER_NAME,
	EXPORT_JOB_STATUS,
	type ExportSegment,
	type JianyingTextOverlay,
	type StickerOverlay,
	type TextOverlay,
	type ResolvedExportSettings,
	type ExportJobInternal,
} from "./types.js";
import {
	keepExportTempFiles,
	reportKeptExportDirectory,
} from "./export-temp-retention.js";
import {
	parseBitrateForKbps,
	parseTimecodeToSeconds,
	clampProgress,
	getDefaultOutputPath,
} from "./utils.js";
import { updateJobProgress, exportJobs } from "./job-manager.js";
import { convertToGif } from "./gif-convert.js";
import {
	shouldCompositeCursor,
	compositeCursorOnSegments,
} from "./cursor-composite.js";
import { unreadableColorsWarning } from "./caption-ass-style.js";
import { buildTextAss } from "./text-overlay.js";
import { buildStickerOverlayPass } from "./sticker-overlay.js";
import { renderJianyingTextRasterLayers } from "./jianying-text-raster.js";
import { buildTextRasterOverlayPassArgs } from "./text-raster-overlay-pass.js";
import { readMediaRestrictedMetadata } from "../claude-media-restricted-metadata.js";
import { isLinearKeyframeTrack } from "../../../types/clip-settings-export-policy.js";
import {
	isRestrictedMediaExportError,
	isRestrictedStickerLabMetadata,
	RestrictedMediaExportError,
} from "../../../types/restricted-media-export-policy.js";

export { resolveExportSettings } from "./export-settings.js";

function escapeAssFilterPath(filePath: string): string {
	return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

/** Look up the media file for a timeline element by ID or filename. */
function findMediaForElement({
	element,
	mediaById,
	mediaByName,
}: {
	element: ClaudeElement;
	mediaById: Map<string, MediaFile>;
	mediaByName: Map<string, MediaFile>;
}): MediaFile | null {
	if (element.sourceId) {
		const byId = mediaById.get(element.sourceId);
		if (byId) return byId;
	}
	if (element.mediaId) {
		const byMediaId = mediaById.get(element.mediaId);
		if (byMediaId) return byMediaId;
	}

	if (element.sourceName) {
		const byName = mediaByName.get(element.sourceName);
		if (byName) return byName;
	}

	if (element.sourceId?.startsWith("media_")) {
		try {
			const encoded = element.sourceId.slice("media_".length);
			const decoded = Buffer.from(encoded, "base64url").toString("utf8");
			if (decoded) {
				const byDecoded = mediaByName.get(decoded);
				if (byDecoded) return byDecoded;
			}
		} catch {
			// Not a valid base64url — ignore
		}
	}

	return null;
}

/**
 * Collect independent timeline audio tracks. Embedded audio from media tracks is
 * already carried by the base video export and is intentionally excluded here.
 */
export async function collectTimelineAudioFiles({
	timeline,
	mediaFiles,
	projectId,
	resolvedMediaFiles,
	missingMedia,
}: {
	timeline: ClaudeTimeline;
	mediaFiles: MediaFile[];
	projectId?: string;
	resolvedMediaFiles?: MediaFile[];
	/** Filled with the clips whose media was not found, when given. */
	missingMedia?: MissingClipMedia[];
}): Promise<AudioFile[]> {
	const mediaById = new Map<string, MediaFile>();
	const mediaByName = new Map<string, MediaFile>();
	for (const mediaFile of mediaFiles) {
		mediaById.set(mediaFile.id, mediaFile);
		mediaByName.set(mediaFile.name, mediaFile);
	}

	const audioFiles: AudioFile[] = [];
	const diskFallbackCache = new Map<string, MediaFile | null>();
	for (const [trackIndex, track] of timeline.tracks.entries()) {
		const trackRecord = track as unknown as Record<string, unknown>;
		if (
			track.type !== "audio" ||
			track.hidden === true ||
			trackRecord.muted === true
		) {
			continue;
		}
		for (const element of track.elements) {
			if (element.hidden === true) continue;
			let media = findMediaForElement({ element, mediaById, mediaByName });
			if (!media && projectId && element.sourceName) {
				if (diskFallbackCache.has(element.sourceName)) {
					media = diskFallbackCache.get(element.sourceName) ?? null;
				} else {
					media = await resolveMediaFromDisk({
						projectId,
						sourceName: element.sourceName,
					});
					diskFallbackCache.set(element.sourceName, media);
				}
			}
			if (!media) {
				const missing = missingClipMedia({
					element,
					trackName: track.name ?? `track ${trackIndex + 1}`,
				});
				if (missing) missingMedia?.push(missing);
				continue;
			}
			if (media.type !== "audio" && media.type !== "video") {
				continue;
			}

			const audioFile = buildTimelineAudioFile({
				element,
				trackId: track.id ?? `track-${trackIndex}`,
				mediaPath: media.path,
			});
			if (!audioFile) continue;
			resolvedMediaFiles?.push(media);
			audioFiles.push(audioFile);
		}
	}
	audioFiles.sort((left, right) => left.startTime - right.startTime);
	return audioFiles;
}

/**
 * Disk-based fallback: scan project media directories for a file matching sourceName.
 * Checks media/ and media/imported/ directories. For symlinks, also checks
 * the symlink target's basename to match against original filenames.
 */
async function resolveMediaFromDisk({
	projectId,
	sourceName,
}: {
	projectId: string;
	sourceName: string;
}): Promise<MediaFile | null> {
	const mediaPath = getMediaPath(projectId);
	const dirsToScan = [mediaPath, path.join(mediaPath, "imported")];

	for (const dirPath of dirsToScan) {
		let dirEntries: import("fs").Dirent[];
		try {
			dirEntries = await fsPromises.readdir(dirPath, { withFileTypes: true });
		} catch {
			continue;
		}

		for (const entry of dirEntries) {
			if (!entry.isFile() && !entry.isSymbolicLink()) continue;

			const entryName = String(entry.name);
			const filePath = path.join(dirPath, entryName);

			// Check direct filename match
			let matched = entryName === sourceName;

			// For symlinks, also check the target's basename
			if (!matched && entry.isSymbolicLink()) {
				try {
					const target = await fsPromises.readlink(filePath);
					const targetBasename = path.basename(String(target));
					matched = targetBasename === sourceName;
				} catch {
					// Can't read symlink target
				}
			}

			if (!matched) continue;

			// Validate file exists (follows symlinks)
			let stat: import("fs").Stats;
			try {
				stat = await fsPromises.stat(filePath);
			} catch {
				continue;
			}
			// Use sourceName extension as fallback for extensionless symlinks
			const ext = path.extname(entryName) || path.extname(sourceName);
			const type = getMediaType(ext);
			if (!type) continue;
			const mediaId = `media_${Buffer.from(entryName).toString("base64url")}`;
			let metadata: MediaFile["metadata"];
			try {
				metadata = await readMediaRestrictedMetadata({
					mediaId,
					projectId,
				});
			} catch {
				throw new RestrictedMediaExportError({
					mediaIds: [mediaId],
					operation: "video",
				});
			}

			return {
				id: mediaId,
				name: sourceName,
				type,
				path: filePath,
				size: stat.size,
				createdAt: stat.birthtimeMs,
				modifiedAt: stat.mtimeMs,
				...(metadata ? { metadata } : {}),
			};
		}
	}

	return null;
}

/** Collect trimmed export segments from timeline elements and their media files. */
export async function collectExportSegments({
	timeline,
	mediaFiles,
	projectId,
	resolvedMediaFiles,
	missingMedia,
}: {
	timeline: ClaudeTimeline;
	mediaFiles: MediaFile[];
	projectId?: string;
	resolvedMediaFiles?: MediaFile[];
	/** Filled with the clips whose media was not found, when given. */
	missingMedia?: MissingClipMedia[];
}): Promise<ExportSegment[]> {
	try {
		const mediaById = new Map<string, MediaFile>();
		const mediaByName = new Map<string, MediaFile>();
		for (const mediaFile of mediaFiles) {
			mediaById.set(mediaFile.id, mediaFile);
			mediaByName.set(mediaFile.name, mediaFile);
		}

		const segments: ExportSegment[] = [];
		const diskFallbackCache = new Map<string, MediaFile | null>();

		for (const [trackOrder, track] of timeline.tracks.entries()) {
			if (track.hidden) continue;
			const trackId = track.id ?? `track-${track.index}`;
			for (const [elementOrder, element] of track.elements.entries()) {
				if (
					!(
						element.type === "media" ||
						element.type === "video" ||
						element.type === "image"
					)
				) {
					continue;
				}

				let media = findMediaForElement({ element, mediaById, mediaByName });

				// Disk-based fallback: if media library lookup failed and we have
				// a projectId + sourceName, try resolving directly from disk
				if (!media && projectId && element.sourceName) {
					if (diskFallbackCache.has(element.sourceName)) {
						media = diskFallbackCache.get(element.sourceName) ?? null;
					} else {
						claudeLog.info(
							HANDLER_NAME,
							`Media library lookup failed for "${element.sourceName}", trying disk fallback`
						);
						media = await resolveMediaFromDisk({
							projectId,
							sourceName: element.sourceName,
						});
						diskFallbackCache.set(element.sourceName, media);
						if (media) {
							claudeLog.info(
								HANDLER_NAME,
								`Disk fallback resolved "${element.sourceName}" → ${media.path}`
							);
						}
					}
				}

				if (!media) {
					// A sound track's clips are the sound collection's to report:
					// it knows a muted track is not heard.
					const missing =
						track.type === "audio"
							? null
							: missingClipMedia({
									element,
									trackName: track.name ?? `track ${trackOrder + 1}`,
								});
					if (missing) missingMedia?.push(missing);
					continue;
				}
				if (media.type !== "video" && media.type !== "image") {
					continue;
				}

				// A constant playback rate makes source and timeline durations
				// diverge: `duration` must stay TIMELINE seconds (gap math,
				// transitions, and totals all assume it). Speed curves keep the
				// legacy 1x path — they need their own export mapping.
				const playbackRate =
					typeof element.playbackRate === "number" &&
					Number.isFinite(element.playbackRate) &&
					element.playbackRate > 0 &&
					(element.speedKeyframes?.length ?? 0) === 0
						? element.playbackRate
						: 1;
				const timelineDurationFromElement =
					typeof element.timelineDuration === "number" &&
					element.timelineDuration > 0
						? element.timelineDuration
						: element.endTime - element.startTime;
				const durationFromElement =
					playbackRate !== 1
						? timelineDurationFromElement
						: typeof element.duration === "number" && element.duration > 0
							? element.duration
							: element.endTime - element.startTime;

				if (!Number.isFinite(durationFromElement) || durationFromElement <= 0) {
					continue;
				}

				const transform = readElementTransform({
					element,
					fps: timeline.fps || 30,
				});
				const color = readElementColorSettings({ element });
				const enhancements = readElementEnhancements({ element });
				const frameInterpolation =
					element.frameInterpolation === "blend" ||
					element.frameInterpolation === "motion-compensated" ||
					element.frameInterpolation === "neural"
						? element.frameInterpolation
						: undefined;
				resolvedMediaFiles?.push(media);
				segments.push({
					elementId: element.id,
					trackId,
					trackOrder,
					elementOrder,
					sourcePath: media.path,
					startTime: element.startTime,
					duration: durationFromElement,
					trimStart:
						typeof element.trimStart === "number" && element.trimStart > 0
							? element.trimStart
							: 0,
					sourceId: media.id,
					isImage: media.type === "image",
					fitMode: element.fitMode ?? "cover",
					...(transform === undefined ? {} : { transform }),
					...(color === undefined ? {} : { color }),
					...(playbackRate === 1 ? {} : { playbackRate }),
					...(frameInterpolation === undefined ? {} : { frameInterpolation }),
					...(enhancements === undefined ? {} : { enhancements }),
					...readSegmentBlendFields({ element }),
					...segmentAudioFields({
						element,
						duration: durationFromElement,
						fps: timeline.fps || 30,
					}),
				});
			}
		}

		segments.sort((a, b) => a.startTime - b.startTime);
		return segments;
	} catch (error) {
		if (isRestrictedMediaExportError({ error })) throw error;
		// Names the clip to fix; "no segments" would hide it.
		if (error instanceof ClipColorError) throw error;
		claudeLog.error(HANDLER_NAME, "Failed to collect export segments:", error);
		return [];
	}
}

function normalizeTransitionTuning({
	tuning,
}: {
	tuning: Record<string, unknown> | undefined;
}): VideoTransition["tuning"] {
	if (!tuning) return undefined;
	const intensity = optionalNumber(tuning.intensity);
	const frequency = optionalNumber(tuning.frequency);
	const tint =
		typeof tuning.tint === "string" && /^#[\da-f]{6}$/i.test(tuning.tint)
			? tuning.tint
			: undefined;
	if (
		intensity === undefined &&
		frequency === undefined &&
		tint === undefined
	) {
		return undefined;
	}
	return { intensity, frequency, tint };
}

const SUPPORTED_TRANSITION_MASK_SHAPES = new Set<
	NonNullable<VideoTransition["maskShape"]>
>([
	"circle",
	"clock",
	"blinds",
	"cross",
	"triptych",
	"arrow",
	"heart",
	"star",
	"ink",
	"cloud",
	"fog",
	"drip",
	"curtain",
	"diagonal",
]);

function normalizeTransitionMaskShape({
	maskShape,
}: {
	maskShape: string | undefined;
}): VideoTransition["maskShape"] {
	if (maskShape === undefined) return undefined;
	if (
		SUPPORTED_TRANSITION_MASK_SHAPES.has(
			maskShape as NonNullable<VideoTransition["maskShape"]>
		)
	) {
		return maskShape as NonNullable<VideoTransition["maskShape"]>;
	}
	throw new Error(`Unsupported transition mask shape: ${maskShape}`);
}

function resolveTimelinePassPreset({
	transition,
}: {
	transition: VideoTransition;
}) {
	const preset = resolveIndependentTimelinePreset({
		...transition,
		platform: process.resourcesPath ? process.platform : undefined,
	});
	if (preset) {
		return { presetId: preset.nativeId, packageHash: preset.packageHash };
	}
	// Older projects may carry the local ID alone. Never infer a package from a display name.
	const { engine, presetId, packageHash } = transition;
	if (
		engine !== "jianying-local" &&
		(engine || !presetId?.startsWith("jianying-local-"))
	) {
		return undefined;
	}
	const definition = resolveJianyingTransition({ value: presetId });
	if (
		!definition ||
		definition.id !== presetId ||
		definition.runtimeKind !== "transition-segment"
	) {
		throw new Error(`Unsupported local timeline transition: ${presetId}`);
	}
	if (engine === "jianying-local" && !packageHash) {
		throw new Error(
			`Local Jianying transition package identity is missing: ${presetId}`
		);
	}
	if (packageHash !== undefined && packageHash !== definition.metadataMd5) {
		throw new Error(`Local Jianying transition package changed: ${presetId}`);
	}
	return { presetId, packageHash: definition.metadataMd5 };
}

/** Validate the serialized transitions before starting a background export job. */
export function collectVideoTransitions({
	timeline,
	segments,
	exportFps,
}: {
	timeline: ClaudeTimeline;
	segments: ExportSegment[];
	exportFps?: number;
}): VideoTransition[] {
	const segmentByElementId = new Map(
		segments.map((segment) => [segment.elementId, segment])
	);
	const frameRate = Number.isFinite(timeline.fps)
		? Math.max(1, timeline.fps)
		: 30;
	const frameDuration = 1 / frameRate;
	const transitions: VideoTransition[] = [];
	const transitionedFromElements = new Set<string>();

	for (const track of timeline.tracks) {
		if (track.hidden || track.type !== "media") continue;
		const trackId = track.id ?? `track-${track.index}`;
		const sourceById = new Map(
			track.elements.map((element) => [element.id, element])
		);
		const orderedElementIds = segments
			.filter((segment) => segment.trackId === trackId)
			.sort((left, right) => {
				const timeDifference = left.startTime - right.startTime;
				return timeDifference !== 0
					? timeDifference
					: left.elementOrder - right.elementOrder;
			})
			.map((segment) => segment.elementId);

		for (const transition of track.transitions ?? []) {
			const fromSegment = segmentByElementId.get(transition.fromElementId);
			const toSegment = segmentByElementId.get(transition.toElementId);
			if (!fromSegment || !toSegment) {
				throw new Error(
					`Transition ${transition.id ?? transition.fromElementId} references a non-exportable clip.`
				);
			}
			if (fromSegment.isImage || toSegment.isImage) {
				throw new Error(
					`Transition ${transition.id ?? transition.fromElementId} requires two video clips.`
				);
			}
			const fromIndex = orderedElementIds.indexOf(transition.fromElementId);
			if (
				fromIndex < 0 ||
				orderedElementIds[fromIndex + 1] !== transition.toElementId
			) {
				throw new Error(
					`Transition ${transition.id ?? transition.fromElementId} clips are not adjacent.`
				);
			}
			const cutTime = fromSegment.startTime + fromSegment.duration;
			if (Math.abs(cutTime - toSegment.startTime) > frameDuration + 1e-6) {
				throw new Error(
					`Transition ${transition.id ?? transition.fromElementId} clips do not share a seam.`
				);
			}
			if (!Number.isFinite(transition.duration) || transition.duration <= 0) {
				throw new Error(
					`Transition ${transition.id ?? transition.fromElementId} has an invalid duration.`
				);
			}
			if (transitionedFromElements.has(transition.fromElementId)) {
				throw new Error(
					`Clip ${transition.fromElementId} has more than one outgoing transition.`
				);
			}

			const duration =
				Math.max(1, Math.round(transition.duration * frameRate)) / frameRate;
			const frames = Math.round(duration * (exportFps ?? frameRate));
			const needsPortableTiming =
				isStandardTransitionAlias(transition) &&
				!supportsTransitionProxyWindow({
					fromElement: sourceById.get(transition.fromElementId) ?? {},
					toElement: sourceById.get(transition.toElementId) ?? {},
					frames,
				});
			const normalized: VideoTransition = {
				...(needsPortableTiming ? { portableTimingOnly: true } : {}),
				id:
					transition.id ??
					`transition-${transition.fromElementId}-${transition.toElementId}`,
				trackId,
				fromElementId: transition.fromElementId,
				toElementId: transition.toElementId,
				presetId: transition.presetId,
				engine: transition.engine,
				packageHash: transition.packageHash,
				...(transition.cameraLayout === undefined
					? {}
					: {
							cameraLayout: readCameraLayout({
								presetId: transition.presetId,
								packageHash: transition.packageHash,
								cameraLayout: transition.cameraLayout,
								frames,
							}),
						}),
				type: transition.type as VideoTransition["type"],
				direction: transition.direction,
				easing: transition.easing ?? "easeInOut",
				duration,
				tuning: normalizeTransitionTuning({ tuning: transition.tuning }),
				tuningKeyframes: transition.tuningKeyframes,
				maskShape: normalizeTransitionMaskShape({
					maskShape: transition.maskShape,
				}),
			};
			if (!resolveTimelinePassPreset({ transition: normalized })) {
				buildXfadeTransitionFilter({ transition: normalized });
			}
			transitions.push(normalized);
			transitionedFromElements.add(transition.fromElementId);
		}
	}

	return transitions;
}

/**
 * Collect sticker overlay data from the timeline for compositing during export.
 * Resolves each sticker element's media file path and extracts positioning info.
 */
export async function collectStickerOverlays({
	timeline,
	mediaFiles,
	projectId,
	resolvedMediaFiles,
	settings,
}: {
	timeline: ClaudeTimeline;
	mediaFiles: MediaFile[];
	projectId?: string;
	resolvedMediaFiles?: MediaFile[];
	/** Export canvas, for percent → pixel conversion; falls back to timeline. */
	settings?: Pick<ResolvedExportSettings, "width" | "height">;
}): Promise<StickerOverlay[]> {
	try {
		const mediaById = new Map<string, MediaFile>();
		const mediaByName = new Map<string, MediaFile>();
		for (const mf of mediaFiles) {
			mediaById.set(mf.id, mf);
			mediaByName.set(mf.name, mf);
		}

		const overlays: StickerOverlay[] = [];
		const diskFallbackCache = new Map<string, MediaFile | null>();

		for (const track of timeline.tracks) {
			// A hidden track's stickers are not drawn, as in the preview and as
			// every other layer of the export already was.
			if (track.hidden) continue;
			for (const element of track.elements) {
				if (element.type !== "sticker" || element.hidden === true) continue;

				// Resolve the sticker image file
				let media = findMediaForElement({ element, mediaById, mediaByName });

				if (!media && projectId && element.sourceName) {
					if (diskFallbackCache.has(element.sourceName)) {
						media = diskFallbackCache.get(element.sourceName) ?? null;
					} else {
						media = await resolveMediaFromDisk({
							projectId,
							sourceName: element.sourceName,
						});
						diskFallbackCache.set(element.sourceName, media);
					}
				}

				// Also try mediaId-based lookup directly on disk
				if (!media && projectId && element.mediaId) {
					const mediaById2 = mediaById.get(element.mediaId);
					if (mediaById2) {
						media = mediaById2;
					}
				}

				if (!media || !media.path) {
					if (
						media &&
						isRestrictedStickerLabMetadata({ metadata: media.metadata })
					) {
						throw new RestrictedMediaExportError({
							mediaIds: [media.id],
							operation: "native sticker overlay path resolution",
						});
					}
					claudeLog.warn(
						HANDLER_NAME,
						"Sticker element skipped — could not resolve media file. " +
							`mediaId=${element.mediaId}, sourceId=${element.sourceId}, sourceName=${element.sourceName}`
					);
					continue;
				}

				// Verify file exists
				try {
					await fsPromises.access(media.path);
				} catch {
					if (isRestrictedStickerLabMetadata({ metadata: media.metadata })) {
						throw new RestrictedMediaExportError({
							mediaIds: [media.id],
							operation: "native sticker overlay file access",
						});
					}
					claudeLog.warn(
						HANDLER_NAME,
						`Sticker image file not found on disk: ${media.path}`
					);
					continue;
				}

				const duration =
					typeof element.duration === "number" && element.duration > 0
						? element.duration
						: element.endTime - element.startTime;

				if (!Number.isFinite(duration) || duration <= 0) continue;

				const style = (element.style ?? {}) as Record<string, unknown>;
				const el = element as unknown as Record<string, unknown>;

				// Timeline sticker elements store CENTER position as canvas
				// percentages and size as a percentage of the shorter canvas
				// dimension (see resolveStickerGeometry in the preview) — the
				// overlay compositor wants top-left pixels at export size.
				const canvasWidth = settings?.width ?? timeline.width ?? 1920;
				const canvasHeight = settings?.height ?? timeline.height ?? 1080;
				const shortSide = Math.min(canvasWidth, canvasHeight);
				const xPercent = (style.x as number) ?? (el.x as number) ?? 50;
				const yPercent = (style.y as number) ?? (el.y as number) ?? 50;
				const widthPercent =
					(style.width as number) ?? (el.width as number) ?? 15;
				const heightPercent =
					(style.height as number) ?? (el.height as number) ?? 15;
				const pixelWidth = (widthPercent / 100) * shortSide;
				const pixelHeight = (heightPercent / 100) * shortSide;

				resolvedMediaFiles?.push(media);
				overlays.push({
					mediaId: media.id,
					sourcePath: media.path,
					startTime: element.startTime,
					endTime: element.startTime + duration,
					x: (xPercent / 100) * canvasWidth - pixelWidth / 2,
					y: (yPercent / 100) * canvasHeight - pixelHeight / 2,
					width: pixelWidth,
					height: pixelHeight,
					opacity: (style.opacity as number) ?? (el.opacity as number) ?? 1,
					rotation: (style.rotation as number) ?? (el.rotation as number) ?? 0,
				});
			}
		}

		overlays.sort((a, b) => a.startTime - b.startTime);

		if (overlays.length > 0) {
			claudeLog.info(
				HANDLER_NAME,
				`Collected ${overlays.length} sticker overlay(s) for export`
			);
		}

		return overlays;
	} catch (error) {
		if (isRestrictedMediaExportError({ error })) throw error;
		claudeLog.error(HANDLER_NAME, "Failed to collect sticker overlays:", error);
		return [];
	}
}

/** Create a directory recursively if it does not exist. */
async function ensureDirectory({
	directory,
}: {
	directory: string;
}): Promise<void> {
	try {
		await fsPromises.mkdir(directory, { recursive: true });
	} catch (error) {
		claudeLog.error(
			HANDLER_NAME,
			`Failed to create directory: ${directory}`,
			error
		);
		throw error;
	}
}

/** Spawn an FFmpeg process and stream progress updates. */
export async function runFFmpegCommand({
	args,
	estimatedDuration,
	onProgress,
	signal,
}: {
	args: string[];
	estimatedDuration: number;
	onProgress?: (progress: {
		normalizedProgress: number;
		currentFrame?: number;
		fps?: number;
		eta?: number;
	}) => void;
	/** The job's cancellation; aborting kills FFmpeg and rejects as cancelled. */
	signal?: AbortSignal;
}): Promise<void> {
	try {
		throwIfCancelled(signal);
		const ffmpegPath = getFFmpegPath();
		const stepLog = exportStepLogFor({ signal });
		stepLog?.commands.push(args);

		await new Promise<void>((resolve, reject) => {
			const process = spawn(ffmpegPath, args, {
				windowsHide: true,
				stdio: ["ignore", "pipe", "pipe"],
			});
			const onAbort = () => {
				process.kill("SIGTERM");
			};
			signal?.addEventListener("abort", onAbort, { once: true });

			let stderrOutput = "";

			process.stderr?.on("data", (chunk: Buffer) => {
				try {
					const text = chunk.toString();
					stderrOutput += text;

					const parsed = parseProgress(text);
					if (!parsed || !onProgress) {
						return;
					}

					const seconds = parseTimecodeToSeconds({
						timecode: parsed.time ?? null,
					});
					const normalizedProgress =
						estimatedDuration > 0
							? clampProgress({ value: seconds / estimatedDuration })
							: 0;

					const currentFrame =
						typeof parsed.frame === "number" && Number.isFinite(parsed.frame)
							? parsed.frame
							: undefined;

					onProgress({
						normalizedProgress,
						currentFrame,
					});
				} catch {
					// Ignore progress parse errors from partial stderr chunks.
				}
			});

			process.on("error", (error: Error) => {
				signal?.removeEventListener("abort", onAbort);
				reject(error);
			});

			process.on("close", (code: number | null) => {
				signal?.removeEventListener("abort", onAbort);
				if (signal?.aborted) {
					reject(new ExportCancelledError());
					return;
				}
				if (code === 0) {
					const reasons = graphRebuildReasons({ stderr: stderrOutput });
					if (reasons.length > 0) {
						claudeLog.warn(
							HANDLER_NAME,
							`FFmpeg rebuilt a filter graph part-way (${reasons.join("; ")}) in: ${args.join(" ")}`
						);
						stepLog?.rebuilds.push({ args, reasons });
					}
					resolve();
					return;
				}

				const tail = stderrOutput.slice(-1200);
				reject(new Error(`FFmpeg failed with code ${code}. ${tail}`));
			});
		});
	} catch (error) {
		if (error instanceof Error) {
			throw error;
		}
		throw new Error("Unknown FFmpeg execution failure");
	}
}

/**
 * Converts one media keyframe channel (x, y or opacity) to a timeline-seconds
 * track, in time order. Only the all-linear shape animates in the joined
 * picture (matching what draft import produces); a timeline with any other
 * track on a joined clip is a renderer export (clip-settings-export-policy).
 */
function readLinearKeyframeTrack({
	channel,
	fps,
}: {
	channel: unknown;
	fps: number;
}): SegmentPositionKeyframe[] | undefined {
	if (!isLinearKeyframeTrack(channel)) return undefined;
	return channel
		.map(({ frame, value }) => ({ timeSeconds: frame / fps, value }))
		.sort((left, right) => left.timeSeconds - right.timeSeconds);
}

/**
 * Reads the element's visual transform for export, or undefined at defaults.
 * The timeline snapshot carries the full element state; the typed contract
 * lags behind for scaleX/scaleY, so those are read defensively, and so are
 * the crop and the two flips, which are untrusted JSON.
 */
function readElementTransform({
	element,
	fps,
}: {
	element: {
		x?: number;
		y?: number;
		rotation?: number;
		opacity?: number;
		blendEnabled?: boolean;
		keyframes?: Partial<Record<string, unknown>>;
	};
	fps: number;
}): SegmentTransform | undefined {
	const loose = element as {
		scaleX?: unknown;
		scaleY?: unknown;
		crop?: unknown;
		flipHorizontal?: unknown;
		flipVertical?: unknown;
	};
	const asFinite = (value: unknown, fallback: number) =>
		typeof value === "number" && Number.isFinite(value) ? value : fallback;
	const crop = clampSegmentCrop({ crop: loose.crop });
	const xKeyframes = readLinearKeyframeTrack({
		channel: element.keyframes?.x,
		fps,
	});
	const yKeyframes = readLinearKeyframeTrack({
		channel: element.keyframes?.y,
		fps,
	});
	// The preview switches opacity, and its keyframes, off with the blend
	// section.
	const blendOn = element.blendEnabled !== false;
	const opacityKeyframes = blendOn
		? readLinearKeyframeTrack({ channel: element.keyframes?.opacity, fps })
		: undefined;
	const transform: SegmentTransform = {
		x: asFinite(element.x, 0),
		y: asFinite(element.y, 0),
		rotationDegrees: asFinite(element.rotation, 0),
		scaleX: asFinite(loose.scaleX, 1),
		scaleY: asFinite(loose.scaleY, 1),
		opacity: blendOn ? asFinite(element.opacity, 1) : 1,
		...(loose.flipHorizontal === true ? { flipHorizontal: true } : {}),
		...(loose.flipVertical === true ? { flipVertical: true } : {}),
		...(crop === undefined ? {} : { crop }),
		...(xKeyframes === undefined ? {} : { xKeyframes }),
		...(yKeyframes === undefined ? {} : { yKeyframes }),
		...(opacityKeyframes === undefined ? {} : { opacityKeyframes }),
	};
	return isIdentitySegmentTransform({ transform }) ? undefined : transform;
}

/**
 * Reads the renderer-resolved color grade from the snapshot. The renderer
 * only serializes `colorSettings` when the grade has visible edits (filter
 * presets already baked to LUT cubes), so presence is the signal; the ffmpeg
 * color pipeline normalizes the untrusted shape before building filters.
 */
function readElementColorSettings({
	element,
}: {
	element: ClaudeElement;
}): VideoColorSettings | undefined {
	return readClipColorSettings({ element });
}

function readElementEnhancements({
	element,
}: {
	element: ClaudeElement;
}): ExportSegment["enhancements"] {
	if (
		typeof element.enhancements !== "object" ||
		element.enhancements === null ||
		Array.isArray(element.enhancements)
	) {
		return undefined;
	}
	const enhancements = normalizeVideoEnhancements({
		enhancements: element.enhancements as ExportSegment["enhancements"],
	});
	return hasVideoEnhancements({ enhancements }) ? enhancements : undefined;
}

/** Build the same cover/contain/fill scaling used by the editor preview. */
export function buildExportSegmentScaleFilter({
	segment,
	settings,
}: {
	segment: ExportSegment;
	settings: Pick<ResolvedExportSettings, "width" | "height" | "fps">;
}): string {
	const fitBox = videoFitBox({
		fitMode: segment.fitMode,
		rotation: segment.transform?.rotationDegrees,
		width: settings.width,
		height: settings.height,
	});
	const fit = `${buildVideoFitFilter({
		fitMode: segment.fitMode,
		width: fitBox.width,
		height: fitBox.height,
	})},setsar=1`;
	const frameInterpolationFilter =
		buildDurationPreservingFrameInterpolationFilter({
			mode: segment.frameInterpolation,
			fps: settings.fps,
		});
	const enhancementFilter = buildVideoEnhancementFilter({
		enhancements: segment.enhancements,
		width: settings.width,
		height: settings.height,
		fps: settings.fps,
	});
	// Color grades the media pixels before the geometric transform: padding
	// introduced by rotation/position must stay untouched black, not get
	// lifted by brightness or vignetted.
	const colorFilter =
		segment.color === undefined
			? ""
			: buildVideoColorFilter({
					visual: { ...DEFAULT_VISUAL, color: segment.color },
				});
	const transformFilter =
		segment.transform === undefined
			? ""
			: buildSegmentTransformFilter({
					fitBox,
					transform: segment.transform,
					width: settings.width,
					height: settings.height,
					playbackRate: segment.playbackRate ?? 1,
				});
	// A retimed clip's time is divided by its rate where the segment is cut
	// (buildExportSegmentEncodeArgs), after these stages, which all read the
	// source's own clock.
	return [
		frameInterpolationFilter,
		enhancementFilter,
		fit,
		colorFilter,
		transformFilter,
	]
		.filter((stage) => stage !== "")
		.join(",");
}

export function buildTransitionVideoSources({
	segments,
	segmentOutputs,
}: {
	segments: ExportSegment[];
	segmentOutputs: string[];
}): VideoSource[] {
	if (segments.length !== segmentOutputs.length) {
		throw new Error("Transition render inputs do not match export segments.");
	}
	return segments.map((segment, index) => ({
		elementId: segment.elementId,
		trackId: segment.trackId,
		trackOrder: segment.trackOrder,
		elementOrder: segment.elementOrder,
		path: segmentOutputs[index],
		startTime: segment.startTime,
		duration: segment.duration,
		trimStart: 0,
		trimEnd: 0,
	}));
}

export function buildTransitionAudioAlignmentFilter({
	segments,
}: {
	segments: ExportSegment[];
}): string | null {
	const orderedSegments = [...segments].sort(
		(left, right) => left.startTime - right.startTime
	);
	const filters: string[] = [];
	const labels: string[] = [];
	let sourceOffset = 0;
	let timelineCursor = 0;
	let gapCount = 0;

	for (const [index, segment] of orderedSegments.entries()) {
		const gapDuration = Math.max(0, segment.startTime - timelineCursor);
		if (gapDuration > 1e-6) {
			const gapLabel = `transition_gap_${gapCount}`;
			filters.push(
				`anullsrc=r=48000:cl=stereo,atrim=duration=${gapDuration},asetpts=PTS-STARTPTS[${gapLabel}]`
			);
			labels.push(`[${gapLabel}]`);
			gapCount += 1;
		}

		const audioLabel = `transition_audio_${index}`;
		filters.push(
			`[1:a]atrim=start=${sourceOffset}:end=${sourceOffset + segment.duration},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[${audioLabel}]`
		);
		labels.push(`[${audioLabel}]`);
		sourceOffset += segment.duration;
		timelineCursor = Math.max(
			timelineCursor,
			segment.startTime + segment.duration
		);
	}

	if (gapCount === 0 || labels.length === 0) return null;
	filters.push(
		`${labels.join("")}concat=n=${labels.length}:v=0:a=1[aligned_audio]`
	);
	return filters.join(";");
}

function planTransitionPasses({
	segments,
	videoTransitions,
	keepsOwnColor,
	fps,
}: {
	segments: ExportSegment[];
	videoTransitions: VideoTransition[];
	keepsOwnColor: boolean;
	fps: number;
}) {
	const starts = new Map(
		segments.map((segment) => [segment.elementId, segment.startTime])
	);
	const xfade: VideoTransition[] = [];
	const timeline: JianyingTimelineTransitionSpec[] = [];
	for (const transition of videoTransitions) {
		const preset = resolveTimelinePassPreset({ transition });
		// An explicit lab cut must still report an unsupported timeline. Standard cuts have an xfade recipe.
		const needsPortableRecipe =
			isStandardTransitionAlias(transition) &&
			(keepsOwnColor || Math.round(transition.duration * fps) < 2);
		if (!preset || needsPortableRecipe) {
			xfade.push(transition);
			continue;
		}
		const cutTime = starts.get(transition.toElementId);
		if (cutTime === undefined) {
			throw new Error(`Transition ${transition.id} has no destination clip.`);
		}
		timeline.push({
			...preset,
			...cameraLayoutForCut(transition),
			cutTime,
			duration: transition.duration,
		});
	}
	return { xfade, timeline };
}

async function renderTransitionedVideo({
	concatAudioPath,
	segmentOutputs,
	segments,
	settings,
	tempDir,
	videoOutputPath,
	videoTransitions,
	minimumDuration = 0,
	keepsOwnColor = false,
	onProgress,
	signal,
}: {
	concatAudioPath: string;
	segmentOutputs: string[];
	segments: ExportSegment[];
	settings: ResolvedExportSettings;
	tempDir: string;
	videoOutputPath: string;
	videoTransitions: VideoTransition[];
	/** An HDR clip is among them: the picture leaves as the layers give it. */
	keepsOwnColor?: boolean;
	/** Black runs on to here (the end of an overlay past the clips). */
	minimumDuration?: number;
	onProgress?: ({ progress }: { progress: number }) => void;
	signal?: AbortSignal;
}): Promise<void> {
	const { xfade, timeline } = planTransitionPasses({
		segments,
		videoTransitions,
		keepsOwnColor,
		fps: settings.fps,
	});
	if (keepsOwnColor && timeline.length > 0) {
		throw new Error(
			"Timeline transition rendering requires SDR video. HDR colour cannot be preserved."
		);
	}
	const transitionedVideoPath = path.join(tempDir, "transitioned-video.mp4");
	const duration = Math.max(
		1 / Math.max(1, settings.fps),
		minimumDuration,
		...segments.map((segment) => segment.startTime + segment.duration)
	);
	const videoSources = buildTransitionVideoSources({
		segments,
		segmentOutputs,
	});
	const hasAudio = await probeHasAudioStream({ mediaPath: concatAudioPath });
	const audioAlignmentFilter = hasAudio
		? buildTransitionAudioAlignmentFilter({ segments })
		: null;
	const transitionArgs = buildFFmpegArgs({
		inputDir: tempDir,
		outputFile: transitionedVideoPath,
		width: settings.width,
		height: settings.height,
		fps: settings.fps,
		quality: "medium",
		duration,
		useDirectCopy: false,
		videoSources,
		videoTransitions: xfade,
		includeEmbeddedAudio: false,
		// The segments are in the export's colour description; the layers the
		// transitions are drawn in hand the picture back in its matrix and
		// range but without its primaries and transfer.
		...(keepsOwnColor
			? {}
			: { outputPictureFilters: EXPORT_PICTURE_COLOR_FILTERS }),
	});

	const timelineShare = timeline.length > 0 ? 0.2 : 0;
	const baseShare = 0.85 - timelineShare;
	await runFFmpegCommand({
		signal,
		args: transitionArgs,
		estimatedDuration: duration,
		onProgress: ({ normalizedProgress }) => {
			onProgress?.({ progress: normalizedProgress * baseShare });
		},
	});

	let picturePath = transitionedVideoPath;
	if (timeline.length > 0) {
		throwIfCancelled(signal);
		const { renderJianyingTimelineTransitions } = await import(
			"../../../jianying-transition/render.js"
		);
		const result = await renderJianyingTimelineTransitions({
			request: {
				inputPath: transitionedVideoPath,
				outputPath: path.join(tempDir, "timeline-transitions.mp4"),
				transitions: timeline,
				fps: settings.fps,
				width: settings.width,
				height: settings.height,
				overwrite: true,
			},
			...(signal ? { signal } : {}),
			onProgress: ({ percent }) =>
				onProgress?.({ progress: baseShare + timelineShare * (percent / 100) }),
		});
		picturePath = result.outputPath;
	}

	await runFFmpegCommand({
		signal,
		args: [
			"-y",
			"-i",
			picturePath,
			"-i",
			concatAudioPath,
			...(audioAlignmentFilter
				? ["-filter_complex", audioAlignmentFilter]
				: []),
			"-map",
			"0:v:0",
			"-map",
			audioAlignmentFilter ? "[aligned_audio]" : "1:a?",
			"-c:v",
			"copy",
			"-c:a",
			audioAlignmentFilter ? "aac" : "copy",
			...(audioAlignmentFilter ? ["-b:a", "192k", "-t", String(duration)] : []),
			"-movflags",
			"+faststart",
			videoOutputPath,
		],
		estimatedDuration: duration,
		onProgress: ({ normalizedProgress }) => {
			onProgress?.({ progress: 0.85 + normalizedProgress * 0.15 });
		},
	});
}

/** Execute a full export job: encode segments, composite cursors, concatenate, and finalize. */
export async function executeExportJob({
	jobId,
	projectId,
	settings,
	outputPath,
	segments,
	mediaOverlays: allMediaOverlays = [],
	stickerOverlays: allStickerOverlays = [],
	textOverlays: allTextOverlays = [],
	jianyingTextOverlays: allJianyingTextOverlays = [],
	audioFiles = [],
	audioMixConfig,
	videoTransitions = [],
	adjustmentLayers: allAdjustmentLayers = [],
	projectCanvas,
	projectFps,
	range,
}: {
	jobId: string;
	projectId: string;
	settings: ResolvedExportSettings;
	outputPath: string;
	/** The joined clips, in start order. */
	segments: ExportSegment[];
	/** Clips drawn over the joined picture (see media-overlay-plan.ts). */
	mediaOverlays?: ExportSegment[];
	stickerOverlays?: StickerOverlay[];
	/** Adjustment layers to grade the picture with, lowest track first. */
	adjustmentLayers?: AdjustmentLayer[];
	textOverlays?: TextOverlay[];
	jianyingTextOverlays?: JianyingTextOverlay[];
	audioFiles?: AudioFile[];
	/** The project mix; absent when it changes nothing. */
	audioMixConfig?: AudioMixConfig;
	videoTransitions?: VideoTransition[];
	projectFps?: number;
	/**
	 * Project canvas size that text overlay x/y/fontSize values are expressed
	 * in. When the export preset resolution differs from the project canvas,
	 * the ASS PlayRes must stay in canvas units so libass scales text to the
	 * output instead of rendering it undersized and mispositioned.
	 */
	projectCanvas?: { width: number; height: number };
	/**
	 * Write only this part of the timeline, as it plays in the full export
	 * (export-range.ts); MP4 and MOV only.
	 */
	range?: TimelineRange;
}): Promise<void> {
	const job = exportJobs.get(jobId);
	if (!job) {
		return;
	}
	const allLayers: PictureLayers = {
		mediaOverlays: allMediaOverlays,
		stickerOverlays: allStickerOverlays,
		textOverlays: allTextOverlays,
		jianyingTextOverlays: allJianyingTextOverlays,
		adjustmentLayers: allAdjustmentLayers,
	};
	// A range export draws only what shows in the range; the timing below
	// still counts every layer, so the picture keeps the full export's length.
	const {
		mediaOverlays,
		stickerOverlays,
		textOverlays,
		jianyingTextOverlays,
		adjustmentLayers,
	} = range ? layersShowingInRange({ layers: allLayers, range }) : allLayers;
	// `export cancel` aborts this; every FFmpeg step listens, and a cancel
	// that arrived while the job was still queued takes effect at the first.
	const abort = new AbortController();
	job.abort = abort;
	if (job.status === EXPORT_JOB_STATUS.cancelled) abort.abort();
	const stepLog = openExportStepLog({ signal: abort.signal });
	const keepTempFiles = settings.keepTempFiles === true;
	const pictureWarnings: string[] = [];

	let tempDir = "";
	const enforceTruePeak =
		audioMixConfig?.master.effects.limiter.enabled === true &&
		settings.format !== "gif";
	let ownsFinalOutput = !enforceTruePeak;

	try {
		job.status = EXPORT_JOB_STATUS.exporting;
		updateJobProgress({ jobId, progress: 0.02 });

		await ensureDirectory({ directory: path.dirname(outputPath) });

		let tempBase: string;
		try {
			tempBase = app.getPath("temp");
		} catch {
			tempBase = os.tmpdir();
		}
		tempDir = await fsPromises.mkdtemp(
			path.join(tempBase, "qcut-claude-export-")
		);
		// Said from the start, so a status read the moment the job completes
		// already names the folder.
		if (keepExportTempFiles({ requested: keepTempFiles })) {
			job.intermediates = tempDir;
		}

		// Limited exports keep video private until the encoded audio is
		// verified; a range export cuts its full-length picture at the end.
		const needsIntermediateVideo =
			["gif", "mp3"].includes(settings.format) ||
			enforceTruePeak ||
			range !== undefined;
		const intermediateExtension = settings.format === "mov" ? "mov" : "mp4";
		const videoOutputPath = needsIntermediateVideo
			? path.join(tempDir, `intermediate.${intermediateExtension}`)
			: outputPath;

		const segmentOutputs: string[] = new Array(segments.length);
		const totalSegments = segments.length;
		const hasAudioStream = createAudioStreamProbe({
			probe: probeHasAudioStream,
		});
		const sourceColor = createSourceColorReader();
		let hasHdrSegment = false;

		const hasVideoTransitions = videoTransitions.length > 0;
		// The concat alone would squeeze timeline gaps out and shift every
		// overlay and audio track after them; black, silent clips keep the
		// timing (the transition renderer places its segments in time itself).
		// The picture runs on in black under an overlay that outlasts the
		// clips below it.
		const overlayEnd =
			allMediaOverlays.length > 0
				? Math.max(
						...allMediaOverlays.map(
							(overlay) => overlay.startTime + overlay.duration
						)
					)
				: undefined;
		const gaps = hasVideoTransitions
			? []
			: findTimelineGaps({
					segments,
					fps: settings.fps,
					timelineEnd: overlayEnd,
				});
		// Each file is cut to whole frames and samples of the timeline (see
		// concat-timing.ts); a transition export places its clips in time
		// itself, so there each keeps its own length.
		const { sampleRate } = segmentAudioFormat({ settings });
		const concatEntries = orderConcatEntries({ segments, gaps });
		const concatSpans = hasVideoTransitions
			? concatEntries.map((entry) =>
					standaloneSpan({
						startTime: entry.startTime,
						endTime: entry.endTime,
						fps: settings.fps,
						sampleRate,
					})
				)
			: planConcatSpans({
					inputs: concatEntries,
					fps: settings.fps,
					sampleRate,
				});
		const spanOf = ({
			kind,
			index,
		}: {
			kind: "segment" | "gap";
			index: number;
		}) => {
			const position = concatEntries.findIndex(
				(entry) => entry.kind === kind && entry.index === index
			);
			return concatSpans[position];
		};

		// The layers that show in the range, as the timeline has them.
		const rangeLayers: PictureLayers = {
			mediaOverlays,
			stickerOverlays,
			textOverlays,
			jianyingTextOverlays,
			adjustmentLayers,
		};
		// A range export draws its picture for the clips around the range
		// only (picture-window.ts). Transitions place their clips in time
		// themselves and the cursor is drawn on every clip's file, so with
		// either the whole picture is made, as before.
		const pictureWindow =
			range && !hasVideoTransitions && !shouldCompositeCursor(settings)
				? planPictureWindow({
						range,
						entries: concatEntries,
						spans: concatSpans,
						layers: rangeLayers,
						fps: settings.fps,
					})
				: undefined;
		const shownSegments = pictureWindow
			? segmentsInPictureWindow({
					window: pictureWindow,
					entries: concatEntries,
				})
			: range
				? segmentsShowingInRange({
						segments,
						transitions: videoTransitions,
						range,
					})
				: undefined;
		let encodedSegments = 0;
		const encodeSegment = async ({
			index,
			rawSegment,
			blackPicture,
		}: {
			index: number;
			rawSegment: ExportSegment;
			/**
			 * A clip whose picture cannot show in the range is black frames
			 * with its real sound, so the mix hears all of it (export-range.ts).
			 */
			blackPicture: boolean;
		}): Promise<void> => {
			// MOV: the segment's sound is PCM (see export-segment-encode.ts).
			const outputSegmentPath = path.join(
				tempDir,
				`segment-${String(index).padStart(4, "0")}.mov`
			);
			// Neural interpolation runs RIFE ahead of the graph and swaps in a
			// lossless intermediate; the rest of the loop never sees the mode.
			const segment = blackPicture
				? rawSegment
				: await resolveNeuralInterpolationSegment({
						segment: rawSegment,
						settings,
						tempDir,
						index,
					});

			const span = spanOf({ kind: "segment", index });
			// The picture is read from where its first frame falls (a clip that
			// starts between two frames is first seen part of a frame into
			// itself); a transition export places its clips itself, each from
			// its in-point. A black picture reads its source for the sound.
			const read = blackPicture
				? undefined
				: planSegmentPictureRead({
						segment,
						firstFrameDelay: hasVideoTransitions
							? 0
							: firstFrameDelay({
									span,
									startTime: segment.startTime,
									fps: settings.fps,
								}),
					});
			const color = blackPicture
				? undefined
				: await sourceColor({ mediaPath: segment.sourcePath });
			if (color?.hdr) hasHdrSegment = true;
			const inputArgs = buildExportSegmentInputArgs({ segment, read });
			const scaleFilter = blackPicture
				? ""
				: buildExportSegmentScaleFilter({ segment, settings });
			claudeLog.debug(
				HANDLER_NAME,
				blackPicture
					? `Segment ${segment.elementId} is outside the range: black picture`
					: `Segment ${segment.elementId} video filter: ${scaleFilter}`
			);

			await runFFmpegCommand({
				signal: abort.signal,
				args: buildExportSegmentEncodeArgs({
					inputArgs,
					scaleFilter,
					segment,
					settings,
					audio: await resolveExportSegmentAudio({ segment, hasAudioStream }),
					outputPath: outputSegmentPath,
					blackPicture,
					span,
					read,
					color,
				}),
				estimatedDuration: segment.duration,
				// Black clips run several at once: each only counts when done.
				...(blackPicture
					? {}
					: {
							onProgress: ({
								normalizedProgress,
								currentFrame,
							}: {
								normalizedProgress: number;
								currentFrame?: number;
							}) => {
								const sliceSize = 0.82 / totalSegments;
								const base = (encodedSegments / totalSegments) * 0.82;
								updateJobProgress({
									jobId,
									progress: base + normalizedProgress * sliceSize,
									currentFrame,
								});
							},
						}),
			});

			segmentOutputs[index] = outputSegmentPath;
			encodedSegments += 1;
			updateJobProgress({
				jobId,
				progress: (encodedSegments / totalSegments) * 0.82,
			});
		};
		// The clips the range shows are encoded one after another, as in a
		// full export. The others are black frames with their sound: none
		// waits for another, so several are encoded at once (task-pool.ts).
		const blackSegments: Array<() => Promise<void>> = [];
		for (const [index, rawSegment] of segments.entries()) {
			if (shownSegments !== undefined && !shownSegments.has(index)) {
				blackSegments.push(() =>
					encodeSegment({ index, rawSegment, blackPicture: true })
				);
			} else {
				await encodeSegment({ index, rawSegment, blackPicture: false });
			}
		}
		await runIndependently({ tasks: blackSegments });

		// ==============================================================
		// CURSOR OVERLAY — per-segment, before concat
		// ==============================================================
		if (shouldCompositeCursor(settings)) {
			claudeLog.info(HANDLER_NAME, "Compositing cursor overlay on segments...");
			updateJobProgress({ jobId, progress: 0.83 });

			try {
				await compositeCursorOnSegments({
					segmentOutputs,
					segments,
					segmentFrames: segments.map(
						(_segment, index) =>
							spanFileCounts({ span: spanOf({ kind: "segment", index }) })
								.frames
					),
					settings,
					sourceColor,
					onProgress: (p) => {
						updateJobProgress({ jobId, progress: 0.83 + p * 0.05 });
					},
				});
			} catch (cursorError) {
				claudeLog.error(
					HANDLER_NAME,
					"Cursor compositing failed, continuing without cursor:",
					cursorError
				);
			}
		}

		// Black, silent files, each on its own: several at once.
		const gapOutputs: string[] = new Array(gaps.length);
		await runIndependently({
			tasks: gaps.map((gap, index) => async () => {
				const gapPath = path.join(
					tempDir,
					`gap-${String(index).padStart(4, "0")}.mov`
				);
				await runFFmpegCommand({
					signal: abort.signal,
					args: buildGapSegmentEncodeArgs({
						gap,
						settings,
						outputPath: gapPath,
						span: spanOf({ kind: "gap", index }),
					}),
					estimatedDuration: gap.duration,
				});
				gapOutputs[index] = gapPath;
			}),
		});
		// The concat output's length: where the last clip or gap ends on the
		// timeline (a transition export joins its clips' sound end to end and
		// runs on to the overlays itself).
		const concatDuration = hasVideoTransitions
			? Math.max(
					segments.reduce((sum, segment) => sum + segment.duration, 0),
					overlayEnd ?? 0
				)
			: (concatSpans.at(-1)?.to ?? 0);

		const concatLists = buildConcatLists({
			files: concatEntries.map((entry, position) => ({
				path:
					entry.kind === "segment"
						? segmentOutputs[entry.index]
						: gapOutputs[entry.index],
				span: concatSpans[position],
			})),
			fps: settings.fps,
			sampleRate,
		});
		const videoListPath = path.join(tempDir, "concat-video-list.txt");
		const audioListPath = path.join(tempDir, "concat-audio-list.txt");
		await fsPromises.writeFile(videoListPath, concatLists.video, "utf8");
		await fsPromises.writeFile(audioListPath, concatLists.audio, "utf8");

		const concatOutputPath = hasVideoTransitions
			? path.join(tempDir, "concat-audio.mp4")
			: videoOutputPath;
		const concatProgressStart = hasVideoTransitions ? 0.83 : 0.9;
		const concatProgressSpan = hasVideoTransitions ? 0.04 : 0.08;
		updateJobProgress({ jobId, progress: concatProgressStart });

		// Picture copied, the PCM sound encoded once; see concat-timing.ts.
		await runFFmpegCommand({
			signal: abort.signal,
			args: buildSegmentConcatArgs({
				videoListPath,
				audioListPath,
				outputPath: concatOutputPath,
				audio: segmentAudioFormat({ settings }),
				audioBitrateKbps: settings.audioBitrate ?? 192,
			}),
			estimatedDuration: Math.max(0, concatDuration),
			onProgress: ({ normalizedProgress }) => {
				updateJobProgress({
					jobId,
					progress:
						concatProgressStart + normalizedProgress * concatProgressSpan,
				});
			},
		});

		// The files were cut to the timeline's frames; what was written is
		// counted, so a clip that came out another length is named.
		const joinedPictureFiles = concatEntries.flatMap((entry, position) =>
			concatSpans[position].frames > 0
				? [
						{
							path:
								entry.kind === "segment"
									? segmentOutputs[entry.index]
									: gapOutputs[entry.index],
							label:
								entry.kind === "segment"
									? `Clip ${segments[entry.index].elementId}`
									: `The gap at ${entry.startTime.toFixed(3)} s`,
							frames: concatSpans[position].frames,
						},
					]
				: []
		);
		if (!hasVideoTransitions) {
			pictureWarnings.push(
				...(await checkJoinedPicture({
					joinedPath: concatOutputPath,
					files: joinedPictureFiles,
					fps: settings.fps,
				}))
			);
		}

		if (hasVideoTransitions) {
			await renderTransitionedVideo({
				signal: abort.signal,
				concatAudioPath: concatOutputPath,
				segmentOutputs,
				segments,
				settings,
				tempDir,
				videoOutputPath,
				videoTransitions,
				minimumDuration: overlayEnd,
				keepsOwnColor: hasHdrSegment,
				onProgress: ({ progress }) => {
					updateJobProgress({
						jobId,
						progress: 0.87 + progress * 0.11,
					});
				},
			});
		}

		// The picture the layers are drawn on: the window's for a range
		// export that has one, the whole joined picture otherwise.
		let picturePath = videoOutputPath;
		let pictureDuration = concatDuration;
		let pictureLayers = rangeLayers;
		if (pictureWindow) {
			const windowListPath = path.join(tempDir, "window-video-list.txt");
			await fsPromises.writeFile(
				windowListPath,
				buildConcatLists({
					files: concatEntries
						.slice(pictureWindow.first, pictureWindow.last + 1)
						.map((entry, offset) => ({
							path:
								entry.kind === "segment"
									? segmentOutputs[entry.index]
									: gapOutputs[entry.index],
							span: concatSpans[pictureWindow.first + offset],
						})),
					fps: settings.fps,
					sampleRate,
				}).video,
				"utf8"
			);
			picturePath = path.join(
				tempDir,
				`window-picture.${intermediateExtension}`
			);
			await runFFmpegCommand({
				signal: abort.signal,
				args: buildPictureWindowConcatArgs({
					videoListPath: windowListPath,
					outputPath: picturePath,
				}),
				estimatedDuration: pictureWindow.duration,
			});
			pictureDuration = pictureWindow.duration;
			pictureLayers = layersInPictureWindow({
				layers: rangeLayers,
				window: pictureWindow,
			});
			claudeLog.info(
				HANDLER_NAME,
				`Drawing the range on ${pictureWindow.frames} frame(s) of the picture from ${pictureWindow.start.toFixed(3)} s, not on all ${Math.round(concatDuration * settings.fps)}`
			);
		}

		/**
		 * Draws the layers on the picture at `videoOutputPath`, in place. The
		 * names are the whole picture's: for a window they are given its
		 * path, its length and its layers.
		 */
		const drawPictureLayers = async ({
			videoOutputPath,
			concatDuration,
			mediaOverlays,
			stickerOverlays,
			textOverlays,
			jianyingTextOverlays,
			adjustmentLayers,
		}: PictureLayers & {
			videoOutputPath: string;
			concatDuration: number;
		}): Promise<void> => {
			// Adjustment layers below the text/sticker tracks grade the picture
			// before those overlays are drawn, as the preview stacks them.
			const lowerAdjustmentLayers = adjustmentLayers.filter(
				(layer) => !layer.aboveOverlays
			);
			// One of them under a media overlay grades the tracks below itself and
			// leaves that overlay alone: they then all run inside the overlay pass,
			// each at its own place in the stack, instead of over the finished
			// picture.
			const gradeInsideOverlayPass =
				mediaOverlays.length > 0 &&
				adjustmentLayersUnderOverlays({
					layers: lowerAdjustmentLayers,
					overlays: mediaOverlays,
					fps: settings.fps,
				});
			if (mediaOverlays.length > 0 && settings.format !== "mp3") {
				updateJobProgress({ jobId, progress: 0.9 });
				await runMediaOverlayPass({
					overlays: mediaOverlays,
					adjustmentLayers: gradeInsideOverlayPass ? lowerAdjustmentLayers : [],
					videoOutputPath,
					tempDir,
					settings,
					duration: concatDuration,
					signal: abort.signal,
					runFFmpegCommand,
					onProgress: (progress) =>
						updateJobProgress({ jobId, progress: 0.9 + progress * 0.01 }),
				});
			}

			if (
				lowerAdjustmentLayers.length > 0 &&
				!gradeInsideOverlayPass &&
				settings.format !== "mp3"
			) {
				updateJobProgress({ jobId, progress: 0.91 });
				await runAdjustmentLayerPass({
					layers: lowerAdjustmentLayers,
					videoOutputPath,
					tempDir,
					stage: "below-overlays",
					codec: settings.codec,
					bitrate: parseBitrateForKbps({ bitrate: settings.bitrate }),
					estimatedDuration: concatDuration,
					signal: abort.signal,
					runFFmpegCommand,
					onProgress: (progress) =>
						updateJobProgress({ jobId, progress: 0.91 + progress * 0.01 }),
				});
			}

			// =====================================================================
			// STICKER OVERLAY COMPOSITING
			// After concat, overlay any sticker images onto the exported video.
			// =====================================================================
			if (stickerOverlays.length > 0) {
				claudeLog.info(
					HANDLER_NAME,
					`Applying ${stickerOverlays.length} sticker overlay(s) to exported video`
				);
				updateJobProgress({ jobId, progress: 0.92 });

				const concatOutputPath = path.join(tempDir, "concat-no-stickers.mp4");
				// Move the concat output so we can use it as input for the overlay pass
				await moveFile({ from: videoOutputPath, to: concatOutputPath });

				try {
					const stickerPass = buildStickerOverlayPass({
						inputPath: concatOutputPath,
						outputPath: videoOutputPath,
						stickerOverlays,
						codec: settings.codec,
						bitrate: parseBitrateForKbps({ bitrate: settings.bitrate }),
					});

					claudeLog.info(
						HANDLER_NAME,
						`Sticker overlay filter_complex: ${stickerPass.filterComplex}`
					);

					const totalDuration = concatDuration;
					await runFFmpegCommand({
						signal: abort.signal,
						args: stickerPass.args,
						estimatedDuration: Math.max(0, totalDuration),
						onProgress: ({ normalizedProgress }) => {
							updateJobProgress({
								jobId,
								progress: 0.92 + normalizedProgress * 0.06,
							});
						},
					});

					claudeLog.info(HANDLER_NAME, "Sticker overlay compositing complete");
				} catch (stickerError) {
					claudeLog.error(
						HANDLER_NAME,
						"Sticker overlay pass failed, restoring concatenated export:",
						stickerError
					);
					// Remove partial sticker output (Windows won't overwrite on rename)
					try {
						await fsPromises.unlink(videoOutputPath);
					} catch {
						/* may not exist */
					}
					// Restore first so failed jobs never leave a partial output behind.
					await moveFile({ from: concatOutputPath, to: videoOutputPath });
					throw new Error(
						`Sticker overlay export failed: ${stickerError instanceof Error ? stickerError.message : String(stickerError)}`
					);
				}
			}

			if (jianyingTextOverlays.length > 0 && settings.format !== "mp3") {
				claudeLog.info(
					HANDLER_NAME,
					`Rendering ${jianyingTextOverlays.length} original Jianying text overlay(s)`
				);
				updateJobProgress({ jobId, progress: 0.93 });
				const canvas = projectCanvas ?? {
					width: settings.width,
					height: settings.height,
				};
				const resolvedProjectFps =
					typeof projectFps === "number" &&
					Number.isFinite(projectFps) &&
					projectFps > 0
						? projectFps
						: settings.fps;
				const textRasterLayers: TextRasterLayer[] =
					await renderJianyingTextRasterLayers({
						jobId,
						overlays: jianyingTextOverlays,
						projectCanvas: canvas,
						outputCanvas: {
							width: settings.width,
							height: settings.height,
						},
						projectFps: resolvedProjectFps,
					});
				if (textRasterLayers.length !== jianyingTextOverlays.length) {
					throw new Error(
						"Jianying text renderer did not return every requested overlay."
					);
				}
				const sourcePath = path.join(tempDir, "video-before-jianying-text.mp4");
				const baseColor = await probeJoinedPictureColor({
					path: videoOutputPath,
				});
				await moveFile({ from: videoOutputPath, to: sourcePath });
				try {
					await runFFmpegCommand({
						signal: abort.signal,
						args: buildTextRasterOverlayPassArgs({
							sourcePath,
							outputPath: videoOutputPath,
							layers: textRasterLayers,
							settings,
							baseColor,
						}),
						estimatedDuration: Math.max(0, concatDuration),
						onProgress: ({ normalizedProgress }) => {
							updateJobProgress({
								jobId,
								progress: 0.93 + normalizedProgress * 0.01,
							});
						},
					});
				} catch (error) {
					try {
						await fsPromises.unlink(videoOutputPath);
					} catch {}
					await moveFile({ from: sourcePath, to: videoOutputPath });
					throw new Error(
						`Jianying text raster export failed: ${error instanceof Error ? error.message : String(error)}`
					);
				}
				claudeLog.info(
					HANDLER_NAME,
					"Original Jianying text compositing complete"
				);
			}

			// Text/caption overlays are a required parity pass. Failure is fatal so a
			// successful export can never silently omit visible timeline text.
			if (textOverlays.length > 0 && settings.format !== "mp3") {
				claudeLog.info(
					HANDLER_NAME,
					`Applying ${textOverlays.length} text overlay(s) to exported video`
				);
				updateJobProgress({ jobId, progress: 0.94 });
				const sourcePath = path.join(tempDir, "concat-before-text.mp4");
				const assPath = path.join(tempDir, "timeline-text.ass");
				// Overlay x/y/fontSize are project-canvas coordinates, so PlayRes must
				// be the canvas size — libass then scales text to the export frame.
				const assScript = buildTextAss({
					overlays: textOverlays,
					width: projectCanvas?.width ?? settings.width,
					height: projectCanvas?.height ?? settings.height,
				});
				await fsPromises.writeFile(assPath, assScript, "utf8");
				// libass gets just the files of the families the text uses, from
				// every font folder, so it picks each face itself (bold stays
				// upright) without loading a whole system folder.
				const fontsDirectory = prepareAssFontsDirectory({
					scripts: [assScript],
					directory: path.join(tempDir, "ass-fonts"),
				});
				await moveFile({ from: videoOutputPath, to: sourcePath });
				try {
					await runFFmpegCommand({
						signal: abort.signal,
						args: [
							"-y",
							"-i",
							sourcePath,
							"-vf",
							`ass='${escapeAssFilterPath(assPath)}'${fontsDirectory ? `:fontsdir='${escapeAssFilterPath(fontsDirectory)}'` : ""}`,
							"-map",
							"0:v:0",
							"-map",
							"0:a?",
							"-c:v",
							settings.codec,
							"-preset",
							"medium",
							"-b:v",
							parseBitrateForKbps({ bitrate: settings.bitrate }),
							"-pix_fmt",
							"yuv420p",
							"-c:a",
							"copy",
							"-movflags",
							"+faststart",
							videoOutputPath,
						],
						estimatedDuration: Math.max(0, concatDuration),
					});
				} catch (error) {
					try {
						await fsPromises.unlink(videoOutputPath);
					} catch {}
					await moveFile({ from: sourcePath, to: videoOutputPath });
					throw new Error(
						`Text overlay export failed: ${error instanceof Error ? error.message : String(error)}`
					);
				}
			}

			// Adjustment layers above every text/sticker track grade those overlays
			// too, so they run once the overlays are on the picture.
			const upperAdjustmentLayers = adjustmentLayers.filter(
				(layer) => layer.aboveOverlays
			);
			if (upperAdjustmentLayers.length > 0 && settings.format !== "mp3") {
				updateJobProgress({ jobId, progress: 0.955 });
				await runAdjustmentLayerPass({
					layers: upperAdjustmentLayers,
					videoOutputPath,
					tempDir,
					stage: "above-overlays",
					codec: settings.codec,
					bitrate: parseBitrateForKbps({ bitrate: settings.bitrate }),
					estimatedDuration: concatDuration,
					signal: abort.signal,
					runFFmpegCommand,
					onProgress: (progress) =>
						updateJobProgress({ jobId, progress: 0.955 + progress * 0.005 }),
				});
			}
		};
		await drawPictureLayers({
			videoOutputPath: picturePath,
			concatDuration: pictureDuration,
			...pictureLayers,
		});

		// A range export: the finished picture is cut to the range here. The
		// sound is still mixed over the whole programme below and cut from
		// that, so a limiter, fade or effect reaching into the range hears what
		// plays before it, as in the full export.
		const pictureCut = range
			? await cutPictureToRange({
					range: pictureWindow
						? rangeInPictureWindow({ range, window: pictureWindow })
						: range,
					pictureEnd: pictureDuration,
					inputPath: picturePath,
					tempDir,
					settings,
					runFFmpegCommand,
					signal: abort.signal,
				})
			: undefined;
		// The sound is cut on the timeline's clock, not on the window's.
		const rangeCut =
			pictureCut && pictureWindow
				? {
						picturePath: pictureCut.picturePath,
						range: {
							start: pictureCut.range.start + pictureWindow.start,
							end: pictureCut.range.end + pictureWindow.start,
						},
					}
				: pictureCut;
		const exportSeconds = rangeCut
			? rangeCut.range.end - rangeCut.range.start
			: concatDuration;

		let audioValidation: ExportAudioValidation | undefined;
		let audioWarnings: string[] = [];
		let audioFinalized = false;
		if (audioFiles.length > 0 || audioMixConfig) {
			updateJobProgress({ jobId, progress: 0.955 });
			const result = await renderTimelineAudioMix({
				videoOutputPath,
				outputPath,
				tempDir,
				settings,
				segments,
				audioFiles,
				audioMixConfig,
				duration: concatDuration,
				runFFmpegCommand,
				signal: abort.signal,
				onPublished: () => {
					ownsFinalOutput = true;
				},
				rangeCut,
			});
			audioValidation = result.audioValidation;
			audioWarnings = result.warnings ?? [];
			audioFinalized = result.finalized;
			// An unlimited range export was mixed into the intermediate path.
			if (rangeCut && !result.finalized) {
				await moveFile({ from: videoOutputPath, to: outputPath });
			}
		} else if (rangeCut) {
			// No mix: the cut picture with the joined clips' sound, cut likewise.
			updateJobProgress({ jobId, progress: 0.96 });
			await runFFmpegCommand({
				signal: abort.signal,
				args: buildRangeSoundArgs({
					sourcePath: videoOutputPath,
					picturePath: rangeCut.picturePath,
					outputPath,
					range: rangeCut.range,
					settings,
				}),
				estimatedDuration: exportSeconds,
			});
		}

		// =====================================================================
		// GIF CONVERSION (two-pass palette method)
		// If format is "gif", convert the MP4 output to GIF via FFmpeg.
		// =====================================================================
		if (settings.format === "gif") {
			claudeLog.info(HANDLER_NAME, "Converting export to GIF format...");
			updateJobProgress({ jobId, progress: 0.94 });

			try {
				await convertToGif({
					inputPath: videoOutputPath,
					outputPath,
					width: settings.width,
					height: settings.height,
					fps: settings.fps,
					loop: settings.gifLoop !== false,
					quality: settings.gifQuality,
					tempDir,
					onProgress: (p) => {
						updateJobProgress({ jobId, progress: 0.94 + p * 0.04 });
					},
				});
			} catch (gifError) {
				// Clean up partial GIF artifact on failure
				try {
					await fsPromises.unlink(outputPath);
				} catch {
					/* may not exist */
				}
				throw gifError;
			}

			// Clean up intermediary MP4, unless it is being kept for a
			// bit-for-bit comparison of two exports (N34).
			if (!keepExportTempFiles({ requested: keepTempFiles })) {
				try {
					await fsPromises.unlink(videoOutputPath);
				} catch {
					/* ignore */
				}
			}
		}

		if (settings.format === "mp3" && !audioFinalized) {
			claudeLog.info(HANDLER_NAME, "Extracting standalone MP3 export...");
			updateJobProgress({ jobId, progress: 0.96 });
			try {
				await runFFmpegCommand({
					signal: abort.signal,
					args: [
						"-y",
						"-i",
						videoOutputPath,
						"-vn",
						"-c:a",
						"libmp3lame",
						"-b:a",
						`${settings.audioBitrate ?? 192}k`,
						"-ar",
						String(settings.audioSampleRate ?? 48_000),
						"-ac",
						String(settings.audioChannels ?? 2),
						outputPath,
					],
					estimatedDuration: concatDuration,
				});
			} catch (mp3Error) {
				// Clean up partial MP3 artifact on failure
				try {
					await fsPromises.unlink(outputPath);
				} catch {
					/* may not exist */
				}
				throw mp3Error;
			}
			if (!keepExportTempFiles({ requested: keepTempFiles })) {
				try {
					await fsPromises.unlink(videoOutputPath);
				} catch {
					// Ignore cleanup errors.
				}
			}
		}

		if (
			audioFiles.length > 0 &&
			settings.format !== "gif" &&
			!(await probeHasAudioStream({ mediaPath: outputPath }))
		) {
			throw new Error(
				"Export verification failed: independent audio tracks were present, but the final file has no audio stream"
			);
		}

		const audioCheck = audioValidation
			? { audioValidation }
			: settings.format === "gif"
				? {}
				: await validateExportAudioPeak({
						outputPath,
						limiter: audioMixConfig?.master.effects.limiter,
						signal: abort.signal,
					});
		const inspection = await inspectExport({
			outputPath,
			target: settings,
			plannedDuration: exportSeconds,
		});
		pictureWarnings.push(...inspection.warnings);
		// A transition export's picture is laid out by the transition pass,
		// whose frame count is its own; the others have a planned length.
		const expectedFrames = rangeCut
			? rangeFrameCount({ range: rangeCut.range, fps: settings.fps })
			: hasVideoTransitions
				? undefined
				: joinedPictureFiles.reduce((sum, file) => sum + file.frames, 0);
		if (
			expectedFrames !== undefined &&
			["mp4", "mov"].includes(settings.format)
		) {
			pictureWarnings.push(
				...(await checkExportedPicture({
					outputPath,
					expectedFrames,
					count: inspection.artifact
						? async () => inspection.artifact?.frameCount
						: undefined,
					fps: settings.fps,
				}))
			);
		}
		pictureWarnings.push(...graphRebuildWarnings({ log: stepLog }));
		// Every picture was encoded in the export's colour description; the
		// finished file must still say so (an HDR clip keeps its own).
		if (!hasHdrSegment && ["mp4", "mov"].includes(settings.format)) {
			pictureWarnings.push(
				...exportColorWarnings({
					probe: await probeSourceColor({ mediaPath: outputPath }),
				})
			);
		}
		const outputStats = await fsPromises.stat(outputPath);

		const finishedJob = exportJobs.get(jobId);
		if (!finishedJob) {
			return;
		}
		if (abort.signal.aborted) {
			// The cancel landed during a step that does not take the signal (GIF
			// conversion, overlays, the probe, the stat above); the job is
			// already marked, the finished file must still go. Nothing awaits
			// between this check and the completed status below.
			if (ownsFinalOutput) {
				await fsPromises.rm(outputPath, { force: true }).catch(() => undefined);
			}
			claudeLog.info(HANDLER_NAME, `Export job ${jobId} stopped on request`);
			return;
		}

		finishedJob.outputPath = outputPath;
		finishedJob.plannedDuration = exportSeconds;
		const { duration } = inspection;
		finishedJob.duration = duration;
		finishedJob.artifact = inspection.artifact;
		finishedJob.fileSize = outputStats.size;
		if (rangeCut) {
			finishedJob.range = {
				startTime: rangeCut.range.start,
				endTime: rangeCut.range.end,
			};
		}
		Object.assign(finishedJob, audioCheck);
		if (pictureWarnings.length > 0) {
			finishedJob.warnings = [
				...(finishedJob.warnings ?? []),
				...pictureWarnings,
			];
		}
		if (audioWarnings.length > 0) {
			finishedJob.warnings = [
				...(finishedJob.warnings ?? []),
				...audioWarnings,
			];
		}
		const effectsWarning = audioEffectsNotAppliedWarning(segments);
		if (effectsWarning) {
			finishedJob.warnings = [...(finishedJob.warnings ?? []), effectsWarning];
		}
		const colorsWarning = unreadableColorsWarning(textOverlays);
		if (colorsWarning) {
			finishedJob.warnings = [...(finishedJob.warnings ?? []), colorsWarning];
		}
		for (const warning of finishedJob.warnings ?? []) {
			claudeLog.warn(HANDLER_NAME, warning);
		}
		updateJobProgress({ jobId, progress: 1 });

		logOperation({
			stage: 5,
			action: "export",
			details: `Exported ${settings.presetId} (${path.basename(outputPath)})`,
			timestamp: Date.now(),
			duration,
			projectId,
			metadata: {
				jobId,
				preset: settings.presetId,
				outputPath,
			},
		});
		emitClaudeEvent({
			category: CLAUDE_EDITOR_EVENT_CATEGORY.exportCompleted,
			action: CLAUDE_EDITOR_EVENT_ACTION.completed,
			correlationId: jobId,
			source: "main.export-handler",
			data: {
				jobId,
				projectId,
				presetId: settings.presetId,
				outputPath,
				duration,
				fileSize: outputStats.size,
				completedAt: finishedJob.completedAt ?? Date.now(),
				...audioCheck,
			},
		});
	} catch (error) {
		if (abort.signal.aborted || isExportCancelled(error)) {
			// cancelExportJob already marked the job; only the half-written
			// output is left to remove.
			if (ownsFinalOutput) {
				await fsPromises.rm(outputPath, { force: true }).catch(() => undefined);
			}
			claudeLog.info(HANDLER_NAME, `Export job ${jobId} stopped on request`);
			return;
		}
		const message = error instanceof Error ? error.message : "Export failed";
		const failedJob = exportJobs.get(jobId);
		if (failedJob) {
			failedJob.status = EXPORT_JOB_STATUS.failed;
			failedJob.error = message;
			failedJob.completedAt = Date.now();
		}

		logOperation({
			stage: 5,
			action: "export",
			details: `Export failed: ${message}`,
			timestamp: Date.now(),
			projectId,
			metadata: {
				jobId,
				preset: settings.presetId,
			},
		});
		emitClaudeEvent({
			category: CLAUDE_EDITOR_EVENT_CATEGORY.exportFailed,
			action: CLAUDE_EDITOR_EVENT_ACTION.failed,
			correlationId: jobId,
			source: "main.export-handler",
			data: {
				jobId,
				projectId,
				presetId: settings.presetId,
				error: message,
				completedAt: failedJob?.completedAt ?? Date.now(),
			},
		});

		claudeLog.error(HANDLER_NAME, `Export job ${jobId} failed:`, error);
	} finally {
		if (
			tempDir &&
			reportKeptExportDirectory({
				handler: HANDLER_NAME,
				label: "the export's intermediates",
				directory: tempDir,
				requested: keepTempFiles,
			})
		) {
			// The commands that made the kept files, to run any of them again.
			await fsPromises
				.writeFile(
					path.join(tempDir, "ffmpeg-commands.sh"),
					exportStepScript({ log: stepLog, ffmpegPath: getFFmpegPath() }),
					"utf8"
				)
				.catch(() => undefined);
		} else if (tempDir) {
			try {
				await fsPromises.rm(tempDir, { recursive: true, force: true });
			} catch (cleanupError) {
				claudeLog.warn(
					HANDLER_NAME,
					`Failed to cleanup temp export dir: ${tempDir}`,
					cleanupError
				);
			}
		}
	}
}

export { getDefaultOutputPath } from "./utils.js";
