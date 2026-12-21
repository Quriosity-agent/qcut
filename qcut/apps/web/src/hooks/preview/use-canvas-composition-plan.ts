import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import {
	createCanvasCompositionPreviewPlan,
	type CanvasCompositionPreviewPlan,
} from "@/lib/preview/canvas-composition-frame";
import { expandCompoundMediaTracks } from "@/lib/timeline/compound-media";
import type { TimelineTrack } from "@/types/timeline";

export function useCanvasCompositionPlan({
	tracks,
	mediaItems,
	width,
	height,
	fps,
}: Omit<CanvasCompositionPreviewPlan, "renderIndex">) {
	// A mix edit replaces the track array but leaves the visual layers intact.
	const selectVisualTracks = useShallow((items: TimelineTrack[]) =>
		items.filter((track) => track.type !== "audio")
	);
	const visualTracks = selectVisualTracks(tracks);
	return useMemo(
		() =>
			createCanvasCompositionPreviewPlan({
				tracks: expandCompoundMediaTracks({ tracks: visualTracks }),
				mediaItems,
				width,
				height,
				fps,
			}),
		[visualTracks, mediaItems, width, height, fps]
	);
}
