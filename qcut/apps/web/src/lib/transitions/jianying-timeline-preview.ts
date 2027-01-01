import { cameraLayoutForCut } from "../../../../../electron/native-pipeline/transitions/camera-layout";
import {
	INDEPENDENT_TRANSITIONS,
	isStandardTransitionAlias,
	resolveIndependentTimelinePreset,
} from "../../../../../electron/native-pipeline/transitions/independent-presets";
import type { MediaItem } from "@/stores/media/media-store-types";
import {
	CLIP_TRANSITION_MIN_DURATION_SECONDS,
	CLIP_TRANSITION_MAX_DURATION_SECONDS,
	resolveClipTransition,
	type ClipTransition,
	type MediaElement,
	type TimelineTrack,
} from "@/types/timeline";
import type {
	JianyingTimelinePreviewRequest,
	JianyingTimelinePreviewSource,
} from "@/types/electron";
import {
	getMediaSourcePlaybackTime,
	getMediaTimelineDuration,
} from "@/lib/video/video-timing";

import {
	supportsProxySourceTiming,
	supportsTransitionProxyWindow,
} from "./video-transition-eligibility";

const LOCAL_PACKAGE_HASH_PATTERN = /^[a-f0-9]{32,64}$/;
/** Seconds before a jianying-local transition window in which the preview
 * proxy prefetch must run; also consumed by preview smooth-time gating. */
export const JIANYING_TIMELINE_PREFETCH_SECONDS = 4;
const DEFAULT_PREFETCH_SECONDS = JIANYING_TIMELINE_PREFETCH_SECONDS;
const MAX_PROXY_DIMENSION = 960;
const MAX_PROXY_FPS = 30;

export interface JianyingTimelinePreviewCandidate {
	cacheKey: string;
	transitionId: string;
	windowStart: number;
	windowEnd: number;
	request: JianyingTimelinePreviewRequest;
}

function roundPreviewValue({ value }: { value: number }): number {
	return Math.round(value * 1_000_000) / 1_000_000;
}

function fingerprintTransientPath({ value }: { value: string }): string {
	let hash = 2_166_136_261;
	for (let index = 0; index < value.length; index++) {
		hash ^= value.charCodeAt(index);
		hash = Math.imul(hash, 16_777_619);
	}
	return (hash >>> 0).toString(36);
}

function evenDimension({ value }: { value: number }): number {
	const rounded = Math.max(2, Math.round(value));
	return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function resolveJianyingTimelinePreviewDimensions({
	maxDimension = MAX_PROXY_DIMENSION,
	width,
	height,
}: {
	width: number;
	height: number;
	maxDimension?: number;
}): { width: number; height: number } {
	const safeWidth = Math.max(2, width);
	const safeHeight = Math.max(2, height);
	const scale = Math.min(1, maxDimension / Math.max(safeWidth, safeHeight));
	return {
		width: evenDimension({ value: safeWidth * scale }),
		height: evenDimension({ value: safeHeight * scale }),
	};
}

function resolveDesktopMediaPath({
	mediaItem,
}: {
	mediaItem: MediaItem;
}): string | null {
	try {
		const nativePath = window.electronAPI?.getPathForFile?.(mediaItem.file);
		if (nativePath) return nativePath;
	} catch {
		return mediaItem.localPath ?? null;
	}
	return mediaItem.localPath ?? null;
}

function buildTimelinePreviewSource({
	element,
	mediaItem,
	inputPath,
	timelineStart,
	timelineEnd,
	fps,
}: {
	element: MediaElement;
	mediaItem: MediaItem;
	inputPath: string;
	timelineStart: number;
	timelineEnd: number;
	fps: number;
}): JianyingTimelinePreviewSource | null {
	const timelineDuration = timelineEnd - timelineStart;
	if (timelineDuration <= 0) return null;
	if (mediaItem.type === "image") {
		return {
			inputPath,
			kind: "image",
			sourceStart: 0,
			sourceDuration: roundPreviewValue({ value: timelineDuration }),
			playbackRate: 1,
			reverse: false,
		};
	}
	if (mediaItem.type !== "video" || !supportsProxySourceTiming({ element })) {
		return null;
	}
	const sourceAtStart = getMediaSourcePlaybackTime({
		element,
		localTimelineTime: timelineStart,
		fps,
	});
	const sourceAtEnd = getMediaSourcePlaybackTime({
		element,
		localTimelineTime: timelineEnd,
		fps,
	});
	const sourceDuration = Math.abs(sourceAtEnd - sourceAtStart);
	if (sourceDuration * Math.max(1, fps) < 1 - 1e-8) return null;
	return {
		inputPath,
		kind: "video",
		sourceStart: roundPreviewValue({
			value: Math.min(sourceAtStart, sourceAtEnd),
		}),
		sourceDuration: roundPreviewValue({ value: sourceDuration }),
		playbackRate: roundPreviewValue({
			value: sourceDuration / timelineDuration,
		}),
		reverse: sourceAtEnd < sourceAtStart,
	};
}

function distanceToWindow({
	currentTime,
	windowStart,
	windowEnd,
}: {
	currentTime: number;
	windowStart: number;
	windowEnd: number;
}): number {
	if (currentTime < windowStart) return windowStart - currentTime;
	if (currentTime >= windowEnd) return currentTime - windowEnd;
	return 0;
}

function buildRendererCacheKey({
	transitionId,
	presetId,
	packageHash,
	fromElement,
	toElement,
	fromMediaItem,
	toMediaItem,
	request,
}: {
	transitionId: string;
	presetId: string;
	packageHash: string;
	fromElement: MediaElement;
	toElement: MediaElement;
	fromMediaItem: MediaItem;
	toMediaItem: MediaItem;
	request: JianyingTimelinePreviewRequest;
}): string {
	return JSON.stringify({
		transitionId,
		presetId,
		packageHash,
		fromElementId: fromElement.id,
		toElementId: toElement.id,
		fromFile: [
			fromMediaItem.id,
			fromMediaItem.file.size,
			fromMediaItem.file.lastModified,
			fingerprintTransientPath({ value: request.inputA.inputPath }),
		],
		toFile: [
			toMediaItem.id,
			toMediaItem.file.size,
			toMediaItem.file.lastModified,
			fingerprintTransientPath({ value: request.inputB.inputPath }),
		],
		layoutSeed: request.layoutSeed,
		layoutDraws: request.layoutDraws,
		tweenClock: request.tweenClock,
		duration: request.duration,
		fps: request.fps,
		width: request.width,
		height: request.height,
		inputA: { ...request.inputA, inputPath: undefined },
		inputB: { ...request.inputB, inputPath: undefined },
	});
}

export function desktopPreviewIdentity(transition: ClipTransition) {
	if (transition.engine === "jianying-local") {
		return LOCAL_PACKAGE_HASH_PATTERN.test(transition.packageHash ?? "")
			? {
					presetId: transition.presetId,
					packageHash: transition.packageHash ?? "",
				}
			: null;
	}
	if (
		typeof window === "undefined" ||
		!window.electronAPI?.jianyingTransitions?.timelinePreview
	)
		return null;
	// A stale project can still open for editing. Export reports the pinned version mismatch.
	let preset: ReturnType<typeof resolveIndependentTimelinePreset>;
	try {
		preset = resolveIndependentTimelinePreset({
			...transition,
			platform: window.electronAPI.platform,
		});
	} catch {
		return null;
	}
	return preset
		? { presetId: preset.nativeId, packageHash: preset.packageHash }
		: null;
}

// The prefetch clock and overlay must leave the window on the same tick.
// With an odd frame count the incoming clip owns the additional frame.
export function resolveDesktopTransitionWindow({
	track,
	transition,
	fps,
}: {
	track: TimelineTrack;
	transition: ClipTransition;
	fps: number;
}) {
	const identity = desktopPreviewIdentity(transition);
	if (!identity) return null;
	const independent = INDEPENDENT_TRANSITIONS.some(
		({ nativeId, packageHash }) =>
			identity.presetId === nativeId && identity.packageHash === packageHash
	);
	const previewFps = Math.min(
		independent ? 60 : MAX_PROXY_FPS,
		Math.max(1, fps)
	);
	const resolved = resolveClipTransition({
		track,
		transition,
		getElementDuration: ({ element }) =>
			getMediaTimelineDuration(element, previewFps),
	});
	if (!resolved) return null;
	const frames = Math.round(resolved.transition.duration * previewFps);
	if (frames < 2) return null;
	if (
		isStandardTransitionAlias(transition) &&
		!supportsTransitionProxyWindow({
			fromElement: resolved.fromElement,
			toElement: resolved.toElement,
			frames,
		})
	)
		return null;
	const windowStart = resolved.cutTime - Math.floor(frames / 2) / previewFps;
	const windowEnd = resolved.cutTime + Math.ceil(frames / 2) / previewFps;
	return {
		identity,
		independent,
		previewFps,
		resolved,
		frames,
		windowStart,
		windowEnd,
	};
}

function resolveDesktopInputs({
	timing,
	mediaById,
	resolveMediaPath = resolveDesktopMediaPath,
}: {
	timing: NonNullable<ReturnType<typeof resolveDesktopTransitionWindow>>;
	mediaById: ReadonlyMap<string, MediaItem>;
	resolveMediaPath?: typeof resolveDesktopMediaPath;
}) {
	const { resolved, previewFps, windowStart, windowEnd } = timing;
	const fromMediaItem = mediaById.get(resolved.fromElement.mediaId);
	const toMediaItem = mediaById.get(resolved.toElement.mediaId);
	if (!fromMediaItem || !toMediaItem) return null;
	const inputAPath = resolveMediaPath({ mediaItem: fromMediaItem });
	const inputBPath = resolveMediaPath({ mediaItem: toMediaItem });
	if (!inputAPath || !inputBPath) return null;
	const inputA = buildTimelinePreviewSource({
		element: resolved.fromElement,
		mediaItem: fromMediaItem,
		inputPath: inputAPath,
		timelineStart: windowStart - resolved.fromElement.startTime,
		timelineEnd: resolved.cutTime - resolved.fromElement.startTime,
		fps: previewFps,
	});
	const inputB = buildTimelinePreviewSource({
		element: resolved.toElement,
		mediaItem: toMediaItem,
		inputPath: inputBPath,
		timelineStart: resolved.cutTime - resolved.toElement.startTime,
		timelineEnd: windowEnd - resolved.toElement.startTime,
		fps: previewFps,
	});
	if (!inputA || !inputB) return null;
	return { inputA, inputB, fromMediaItem, toMediaItem };
}

export function desktopOwnsTransitionPreview({
	mediaById,
	track,
	transition,
	fps,
}: {
	track: TimelineTrack;
	transition: ClipTransition;
	fps: number;
	mediaById: ReadonlyMap<string, MediaItem>;
}): boolean {
	if (!isStandardTransitionAlias(transition))
		return desktopPreviewIdentity(transition) !== null;
	const timing = resolveDesktopTransitionWindow({ track, transition, fps });
	return (
		timing !== null && resolveDesktopInputs({ timing, mediaById }) !== null
	);
}

export function resolveJianyingTimelinePreviewCandidate({
	tracks,
	mediaItems,
	currentTime,
	fps,
	canvasSize,
	resolveMediaPath = resolveDesktopMediaPath,
	prefetchSeconds = DEFAULT_PREFETCH_SECONDS,
}: {
	tracks: TimelineTrack[];
	mediaItems: MediaItem[];
	currentTime: number;
	fps: number;
	canvasSize: { width: number; height: number };
	resolveMediaPath?: typeof resolveDesktopMediaPath;
	prefetchSeconds?: number;
}): JianyingTimelinePreviewCandidate | null {
	const mediaById = new Map(
		mediaItems.map((mediaItem) => [mediaItem.id, mediaItem])
	);

	let bestCandidate: JianyingTimelinePreviewCandidate | null = null;
	let bestDistance = Number.POSITIVE_INFINITY;

	for (const track of tracks) {
		if (track.type !== "media" || track.hidden) continue;
		for (const transition of track.transitions ?? []) {
			const timing = resolveDesktopTransitionWindow({ track, transition, fps });
			if (!timing) continue;
			const {
				identity,
				independent,
				previewFps,
				resolved,
				frames,
				windowStart,
				windowEnd,
			} = timing;
			const distance = distanceToWindow({
				currentTime,
				windowStart,
				windowEnd,
			});
			if (distance > prefetchSeconds || distance >= bestDistance) continue;
			const inputs = resolveDesktopInputs({
				timing,
				mediaById,
				resolveMediaPath,
			});
			if (!inputs) continue;
			const { inputA, inputB, fromMediaItem, toMediaItem } = inputs;
			const dimensions = resolveJianyingTimelinePreviewDimensions({
				...canvasSize,
				maxDimension: independent ? 1280 : MAX_PROXY_DIMENSION,
			});
			const request: JianyingTimelinePreviewRequest = {
				...identity,
				...cameraLayoutForCut(transition),
				inputA,
				inputB,
				// At 24 fps the minimum 0.1 s cut rounds to two frames, below the IPC duration floor.
				duration: roundPreviewValue({
					value: Math.min(
						CLIP_TRANSITION_MAX_DURATION_SECONDS,
						Math.max(CLIP_TRANSITION_MIN_DURATION_SECONDS, frames / previewFps)
					),
				}),
				fps: previewFps,
				...dimensions,
			};
			bestCandidate = {
				cacheKey: buildRendererCacheKey({
					transitionId: transition.id,
					presetId: transition.presetId,
					packageHash: transition.packageHash ?? "",
					fromElement: resolved.fromElement,
					toElement: resolved.toElement,
					fromMediaItem,
					toMediaItem,
					request,
				}),
				transitionId: transition.id,
				windowStart,
				windowEnd,
				request,
			};
			bestDistance = distance;
		}
	}

	return bestCandidate;
}
