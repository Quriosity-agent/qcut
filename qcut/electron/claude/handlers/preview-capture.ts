import type { BrowserWindow, Rectangle } from "electron";
import {
	previewFrameMismatch,
	type PreviewFrameTarget,
} from "../../types/preview-frame-target.js";
import { requestEditorStateSnapshotFromRenderer } from "./claude-state-handler.js";

export async function readyPreviewBounds({
	win,
	target,
}: {
	win: BrowserWindow;
	target: PreviewFrameTarget;
}): Promise<Rectangle> {
	const snapshot = await requestEditorStateSnapshotFromRenderer(win, {
		include: ["editor", "playhead", "project"],
	});
	const failure = previewFrameMismatch({ snapshot, target });
	if (failure) throw new Error(`Preview changed before capture: ${failure}`);
	const bounds = snapshot.state.editor?.preview?.captureBounds;
	if (!bounds) throw new Error("The preview is not visible");
	const zoom = win.webContents.getZoomFactor();
	const left = Math.round(bounds.x * zoom);
	const top = Math.round(bounds.y * zoom);
	const right = Math.round((bounds.x + bounds.width) * zoom);
	const bottom = Math.round((bounds.y + bounds.height) * zoom);
	const viewport = win.getContentBounds();
	if (
		![left, top, right, bottom].every(Number.isFinite) ||
		left < 0 ||
		top < 0 ||
		right > viewport.width ||
		bottom > viewport.height ||
		right <= left ||
		bottom <= top
	) {
		throw new Error("The whole preview must be visible for a frame capture");
	}
	return { x: left, y: top, width: right - left, height: bottom - top };
}
