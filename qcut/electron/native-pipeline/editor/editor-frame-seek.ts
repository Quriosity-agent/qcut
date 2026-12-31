import { presentationFrame } from "../../types/presentation-frame.js";
import type { CLIResult, CLIRunOptions } from "../cli/cli-runner/types.js";
import {
	moveScreenshot,
	resolveScreenshotOutputPath,
} from "../cli/screenshot-output.js";
import type { EditorApiClient } from "./editor-api-client.js";
import { projectFrameRate } from "./editor-handlers-time-edit.js";
import { ensureEditorPreviewReady } from "./editor-preview-readiness.js";
import type { PreviewFrameTarget } from "../../types/preview-frame-target.js";

export async function seekPresentedFrame({
	client,
	projectId,
	opts,
	seconds,
}: {
	client: EditorApiClient;
	projectId: string;
	opts: CLIRunOptions;
	seconds?: number;
}): Promise<CLIResult> {
	const supplied = opts.seekFrame;
	if (supplied !== undefined && seconds !== undefined) {
		return { success: false, error: "Choose either --frame or --time" };
	}
	if (supplied === undefined && seconds === undefined) {
		return { success: false, error: "Missing --time or --frame" };
	}
	if (
		supplied !== undefined &&
		(!Number.isSafeInteger(supplied) || supplied < 0)
	) {
		return { success: false, error: "--frame must be a zero-based integer" };
	}
	const outputPath = opts.output
		? resolveScreenshotOutputPath({ requested: opts.output })
		: undefined;
	const fps = await projectFrameRate({ client, projectId });
	const frame = supplied ?? presentationFrame({ seconds: seconds ?? 0, fps });
	if (!Number.isSafeInteger(frame))
		return { success: false, error: "Requested time exceeds frame precision" };
	const time = frame / fps;
	const target = { projectId, time };
	const path = `/api/claude/timeline/${encodeURIComponent(projectId)}/playback`;
	await client.post(path, { action: "pause" });
	const data = await client.post<Record<string, unknown>>(path, {
		action: "seek",
		time,
	});
	const readiness = await ensureEditorPreviewReady({
		client,
		projectId,
		target,
		timeoutMs: opts.timeoutMs,
	});
	const result = {
		...data,
		requestedTime: seconds,
		time,
		frame,
		fps,
		readiness,
	};
	if (!outputPath) return { success: true, data: result };
	const capture = await client.post<{
		filePath: string;
		preview?: PreviewFrameTarget;
		width: number;
		height: number;
	}>("/api/claude/screenshot/capture", { preview: target });
	if (
		!capture.filePath ||
		capture.preview?.projectId !== projectId ||
		capture.preview.time !== time
	) {
		throw new Error("The editor did not confirm the requested preview capture");
	}
	await moveScreenshot({ sourcePath: capture.filePath, outputPath });
	return {
		success: true,
		data: { ...result, capture: { ...capture, filePath: outputPath } },
		outputPath,
	};
}
