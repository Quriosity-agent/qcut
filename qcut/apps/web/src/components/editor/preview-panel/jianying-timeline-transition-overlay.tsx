import { useCallback, useEffect, useRef } from "react";
import type { JianyingTimelineTransitionPreviewState } from "./use-jianying-timeline-transition-preview";

const MAX_PLAYBACK_DRIFT_SECONDS = 0.12;

export function JianyingTimelineTransitionOverlay({
	preview,
	currentTime,
	isPlaying,
}: {
	preview: JianyingTimelineTransitionPreviewState;
	currentTime: number;
	isPlaying: boolean;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const candidate = preview.candidate;
	const isActive =
		preview.status === "ready" &&
		candidate !== null &&
		currentTime >= candidate.windowStart &&
		currentTime < candidate.windowEnd;

	const syncPlayback = useCallback(() => {
		const video = videoRef.current;
		if (!video || preview.status !== "ready" || !candidate) return;
		const fps = candidate.request.fps;
		const position = Math.max(0, currentTime - candidate.windowStart);
		const lastFrame = Math.max(
			0,
			Math.round(preview.result.duration * fps) - 1
		);
		const frame = Math.min(lastFrame, Math.floor(position * fps + 1e-6));
		// Chromium can decode the preceding sample when seeking to a rounded frame boundary.
		const targetTime = isPlaying ? position : (frame + 0.5) / fps;
		const tolerance = isPlaying ? MAX_PLAYBACK_DRIFT_SECONDS : 1e-5;
		if (Math.abs(video.currentTime - targetTime) > tolerance)
			video.currentTime = targetTime;
		if (isPlaying) {
			void video.play().catch(() => {});
			return;
		}
		video.pause();
	}, [candidate, currentTime, isPlaying, preview]);

	useEffect(() => {
		if (isActive) syncPlayback();
	}, [isActive, syncPlayback]);

	if (!isActive || preview.status !== "ready") return null;
	return (
		<video
			ref={videoRef}
			src={preview.result.previewUrl}
			className="pointer-events-none absolute inset-0 z-[36] size-full object-fill"
			muted
			playsInline
			preload="auto"
			aria-label="时间线转场预览"
			data-testid="jianying-timeline-transition-preview"
			data-transition-id={candidate.transitionId}
			onLoadedMetadata={syncPlayback}
			onCanPlay={syncPlayback}
		/>
	);
}
