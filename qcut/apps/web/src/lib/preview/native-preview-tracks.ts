import { getTimelineElementEndTime } from "@/lib/timeline";
import { desktopOwnsTransitionPreview } from "@/lib/transitions/jianying-timeline-preview";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { TimelineTrack } from "@/types/timeline";

export function selectNativePreviewTracks({
	tracks,
	mediaItems = [],
	timelineTime,
	fps,
}: {
	tracks: TimelineTrack[];
	mediaItems?: readonly MediaItem[];
	timelineTime: number;
	fps: number;
}): TimelineTrack[] {
	if (!Number.isFinite(timelineTime) || !Number.isFinite(fps) || fps <= 0)
		return tracks;
	const mediaById = new Map(mediaItems.map((item) => [item.id, item]));
	return tracks.map((track) => {
		// Desktop overlays own their cut. Feeding it to xfade would render a
		// second effect, even when seeking to a frame far outside the cut.
		const baseTransitions = track.transitions?.filter(
			(transition) =>
				!desktopOwnsTransitionPreview({ track, transition, fps, mediaById })
		);
		const transitions =
			baseTransitions?.length === track.transitions?.length
				? track.transitions
				: baseTransitions;
		const keepTransitionChain = (transitions?.length ?? 0) > 0;
		return {
			...track,
			transitions,
			// Keep indices: native layers use trackOrder and elementOrder for stacking.
			elements: track.elements.map((element) => {
				if (element.hidden) return element;
				const isActive =
					timelineTime >= element.startTime &&
					timelineTime < getTimelineElementEndTime({ element, fps });
				return !track.hidden && (keepTransitionChain || isActive)
					? element
					: { ...element, hidden: true };
			}),
		};
	});
}
