import {
	DEFAULT_MEDIA_PERSPECTIVE,
	resolveMediaVisualProperties,
} from "@/lib/video/video-properties";
import type { MediaElement, MediaPerspective } from "@/types/timeline";

/**
 * What a media clip shows that the timeline snapshot has no field for, by
 * the names its reader is told (`rendererOnlyVisuals`). A snapshot is all
 * the native export has to draw from, so a clip with any of these is one
 * only the editor's own export draws; electron/types/clip-settings-export-policy
 * sends such a timeline to it.
 *
 * Each is counted by the values the preview itself resolves: a switched-off
 * perspective, a mask of no shape, a chroma key that is off and a cutout
 * without strokes change no pixel and are not named. A crop and the two
 * flips are not here: the snapshot carries them and the native export draws
 * them.
 */
export function rendererOnlyMediaVisuals({
	element,
}: {
	element: MediaElement;
}): string[] {
	const visual = resolveMediaVisualProperties(element);
	const names: string[] = [];
	if (
		Object.entries(visual.perspective).some(
			([corner, value]) =>
				value !== DEFAULT_MEDIA_PERSPECTIVE[corner as keyof MediaPerspective]
		)
	) {
		names.push("perspective");
	}
	if (visual.masks.length > 0) names.push("mask");
	if (visual.customCutout.enabled && visual.customCutout.strokes.length > 0) {
		names.push("custom cutout");
	}
	if (visual.chromaKey.enabled) names.push("chroma key");
	if (visual.animationInType !== "none") names.push("in animation");
	if (visual.animationOutType !== "none") names.push("out animation");
	if (visual.comboAnimationType !== "none") names.push("combo animation");
	return names;
}
