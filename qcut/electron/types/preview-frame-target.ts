import type { EditorStateSnapshot } from "./claude-state-api";

export interface PreviewFrameTarget {
	projectId: string;
	time: number;
}

function atTarget({
	time,
	target,
}: {
	time?: number | null;
	target: PreviewFrameTarget;
}): boolean {
	return typeof time === "number" && Math.abs(time - target.time) < 0.00001;
}

/** Reject an earlier picture even if a different layer has presented since the seek. */
export function previewFrameMismatch({
	snapshot,
	target,
}: {
	snapshot: EditorStateSnapshot;
	target: PreviewFrameTarget;
}): string | null {
	const { project, editor, timeline } = snapshot.state;
	if (project?.activeProject?.id !== target.projectId) return "project-changed";
	const playhead = timeline?.playhead;
	if (
		!playhead ||
		playhead.isPlaying ||
		!atTarget({ time: playhead.currentTime, target })
	) {
		return "playhead-not-at-target";
	}
	const preview = editor?.preview;
	if (!preview?.ready) return preview?.reason ?? "preview-not-ready";
	if (preview.nativeCompositionStatus === "error") return "composition-error";
	if (!atTarget({ time: preview.paintedTime, target }))
		return "preview-not-painted";
	for (const id of preview.activeVideoMediaIds) {
		const presented = preview.videos.some(
			(video) =>
				(video.mediaId === id || video.mediaId?.startsWith(`${id}-`)) &&
				!video.seeking &&
				!video.error &&
				video.readyState >= 2 &&
				atTarget({ time: video.presentedTimelineTime, target })
		);
		if (!presented) return `video-not-at-target:${id}`;
	}
	return null;
}
