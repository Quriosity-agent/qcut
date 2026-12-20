import { getTimelineElementEndTime } from "@/lib/timeline";
import { desktopPreviewIdentity } from "@/lib/transitions/jianying-timeline-preview";
import type { TimelineTrack } from "@/types/timeline";

export function selectNativePreviewTracks({
	tracks,
	timelineTime,
	fps,
}: {
	tracks: TimelineTrack[];
	timelineTime: number;
	fps: number;
}): TimelineTrack[] {
	if (!Number.isFinite(timelineTime) || !Number.isFinite(fps) || fps <= 0)
		return tracks;
	return tracks.map((track) => {
		// Desktop overlays own their cut. Feeding it to xfade would render a
		// second effect, even when seeking to a frame far outside the cut.
		const transitions = track.transitions?.some((transition) =>
			desktopPreviewIdentity(transition)
		)
			? track.transitions.filter(
					(transition) => !desktopPreviewIdentity(transition)
				)
			: track.transitions;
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
