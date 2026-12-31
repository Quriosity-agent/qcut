import { useCallback, useRef } from "react";

function afterPreviewPaint({ paint }: { paint: () => void }) {
	// One animation callback can still precede the first paint of a new layer.
	let frame = requestAnimationFrame(() => {
		frame = requestAnimationFrame(paint);
	});
	return () => cancelAnimationFrame(frame);
}

export function markCompositionPainted({
	currentTarget: image,
}: {
	currentTarget: HTMLImageElement;
}) {
	const url = image.src;
	afterPreviewPaint({
		paint: () => {
			if (image.isConnected && image.src === url)
				image.dataset.paintedSource = url;
		},
	});
}

export function usePreviewCaptureSurface({
	projectId,
	pausedTime,
}: {
	projectId?: string;
	pausedTime: number | null;
}) {
	const previewCaptureRef = useRef<HTMLDivElement>(null);
	// An empty timeline has no surface. Adding its first clip can mount one
	// without changing either the project ID or the playhead at frame zero.
	const bindCaptureSurface = useCallback(
		(surface: HTMLDivElement | null) => {
			previewCaptureRef.current = surface;
			if (!surface || !projectId || pausedTime === null) return;
			const cancel = afterPreviewPaint({
				paint: () => {
					surface.dataset.qcutPaintedTime = String(pausedTime);
				},
			});
			return () => {
				cancel();
				surface.removeAttribute("data-qcut-painted-time");
				previewCaptureRef.current = null;
			};
		},
		[pausedTime, projectId]
	);
	return { previewCaptureRef, bindCaptureSurface };
}
