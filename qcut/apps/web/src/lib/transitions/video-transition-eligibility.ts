import { clampPlaybackRate } from "@/lib/video/video-timing";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { MediaElement, TimelineTrack } from "@/types/timeline";

export function supportsProxySourceTiming({
	element,
}: {
	element: MediaElement;
}): boolean {
	return (
		(element.speedKeyframes?.length ?? 0) === 0 &&
		(element.freezeFrameDuration ?? 0) <= 0
	);
}

export function supportsTransitionProxyWindow({
	fromElement,
	toElement,
	frames,
}: {
	fromElement: MediaElement;
	toElement: MediaElement;
	frames: number;
}): boolean {
	// The incoming clip owns the odd frame. Each half needs a full source frame.
	return (
		frames >= 2 &&
		supportsProxySourceTiming({ element: fromElement }) &&
		supportsProxySourceTiming({ element: toElement }) &&
		Math.floor(frames / 2) * clampPlaybackRate(fromElement.playbackRate) >= 1 &&
		Math.ceil(frames / 2) * clampPlaybackRate(toElement.playbackRate) >= 1
	);
}

export function getVideoMediaIds({
	mediaItems,
}: {
	mediaItems: readonly Pick<MediaItem, "id" | "type">[];
}): ReadonlySet<string> {
	return new Set(
		mediaItems
			.filter((mediaItem) => mediaItem.type === "video")
			.map((mediaItem) => mediaItem.id)
	);
}

export function isVideoTransitionPair({
	fromElement,
	toElement,
	videoMediaIds,
}: {
	fromElement: MediaElement;
	toElement: MediaElement;
	videoMediaIds: ReadonlySet<string>;
}): boolean {
	return (
		videoMediaIds.has(fromElement.mediaId) &&
		videoMediaIds.has(toElement.mediaId)
	);
}

export function resolveVideoTransitionPair({
	track,
	fromElementId,
	toElementId,
	videoMediaIds,
}: {
	track: TimelineTrack;
	fromElementId: string;
	toElementId: string;
	videoMediaIds: ReadonlySet<string>;
}): { fromElement: MediaElement; toElement: MediaElement } | null {
	const fromElement = track.elements.find(
		(element): element is MediaElement =>
			element.type === "media" && element.id === fromElementId
	);
	const toElement = track.elements.find(
		(element): element is MediaElement =>
			element.type === "media" && element.id === toElementId
	);
	if (!fromElement || !toElement) return null;
	return isVideoTransitionPair({ fromElement, toElement, videoMediaIds })
		? { fromElement, toElement }
		: null;
}
