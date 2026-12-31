import { mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ClaudeLocalVideoExportRequest } from "../../../types/claude-local-video-export-api.js";
import type { ClaudeTimeline } from "../../../types/claude-api.js";
import { runFFmpegCommand } from "./export-engine.js";

type Dispatch = (request: ClaudeLocalVideoExportRequest) => Promise<void>;

/** The native transition pass reads both sides of a cut from a finished movie. */
function requiresFullPicture({
	timeline,
}: {
	timeline: ClaudeTimeline;
}): boolean {
	return timeline.tracks.some(
		(track) =>
			!track.hidden &&
			(!!track.transitions?.length ||
				track.elements.some(
					(element) =>
						element.type === "remotion" || element.type === "hyperframes"
				))
	);
}

export async function dispatchRendererExport({
	request,
	timeline,
	dispatch,
}: {
	request: ClaudeLocalVideoExportRequest;
	timeline: ClaudeTimeline;
	dispatch: Dispatch;
}): Promise<void> {
	const { range, outputPath, frameRate } = request;
	if (!range || !requiresFullPicture({ timeline })) return dispatch(request);
	const folder = await mkdtemp(join(dirname(outputPath), ".qcut-window-"));
	const source = join(folder, "full.mp4");
	const result = join(folder, "range.mp4");
	const startFrame = Math.round(range.startTime * frameRate);
	const endFrame = Math.ceil((range.endTime - 0.001) * frameRate);
	try {
		await dispatch({
			...request,
			range: undefined,
			outputPath: source,
			filename: "full.mp4",
		});
		await runFFmpegCommand({
			estimatedDuration: range.endTime - range.startTime,
			args: [
				"-nostdin",
				"-v",
				"error",
				"-i",
				source,
				"-map",
				"0:V:0",
				"-map",
				"0:a:0?",
				"-vf",
				`trim=start_frame=${startFrame}:end_frame=${endFrame},setpts=PTS-STARTPTS`,
				"-af",
				`atrim=start=${range.startTime}:end=${range.endTime},asetpts=PTS-STARTPTS`,
				"-c:v",
				"libx264",
				"-crf",
				"15",
				"-pix_fmt",
				"yuv420p",
				"-c:a",
				"aac",
				"-b:a",
				"192k",
				"-movflags",
				"+faststart",
				result,
			],
		});
		await rename(result, outputPath);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}
