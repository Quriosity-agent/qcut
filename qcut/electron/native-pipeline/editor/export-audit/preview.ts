import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { EditorStateSnapshot } from "../../../types/claude-api.js";
import { getFFmpegPath } from "../../../ffmpeg/paths.js";
import type { EditorApiClient } from "../editor-api-client.js";
import type { CLIRunOptions } from "../../cli/cli-runner/types.js";
import { seekPresentedFrame } from "../editor-frame-seek.js";
import type { ExportFrameVerification } from "../editor-export-verification.js";

const run = promisify(execFile);

export async function comparePictures({
	exported,
	preview,
	width,
	height,
}: {
	exported: string;
	preview: string;
	width: number;
	height: number;
}) {
	const diffPath = exported.replace(/\.png$/i, "-difference.png");
	const scale = 420 / Math.max(width, height);
	const w = Math.max(2, 2 * Math.round((width * scale) / 2));
	const h = Math.max(2, 2 * Math.round((height * scale) / 2));
	const proxy = `scale=${w}:${h}:flags=area,format=gbrp`;
	const { stdout } = await run(
		getFFmpegPath(),
		[
			"-nostdin",
			"-v",
			"error",
			"-xerror",
			"-y",
			"-i",
			exported,
			"-i",
			preview,
			"-filter_complex",
			`[0:v]${proxy}[a];[1:v]${proxy}[b];[a][b]blend=all_mode=difference,split[raw][vis];[vis]lutrgb=r=val*4:g=val*4:b=val*4[png]`,
			"-map",
			"[raw]",
			"-frames:v",
			"1",
			"-pix_fmt",
			"rgb24",
			"-f",
			"rawvideo",
			"pipe:1",
			"-map",
			"[png]",
			"-frames:v",
			"1",
			diffPath,
		],
		{
			encoding: "buffer",
			timeout: 30000,
			windowsHide: true,
			maxBuffer: 1024 * 1024,
		}
	);
	if (stdout.length !== w * h * 3)
		throw new Error("Could not read the entire preview difference");
	let total = 0;
	let changed = 0;
	for (const difference of stdout) {
		total += difference;
		if (difference >= 16) changed++;
	}
	return {
		exported,
		preview,
		diffPath,
		differenceScale: 4,
		proxyWidth: w,
		proxyHeight: h,
		meanAbsoluteError: total / stdout.length,
		channelFractionAtLeast16: changed / stdout.length,
	};
}

export async function compareEditorFrames({
	client,
	opts,
	projectId,
	frames,
	start,
	width,
	height,
	fps,
}: {
	client: EditorApiClient;
	opts: CLIRunOptions;
	projectId: string;
	frames: ExportFrameVerification[];
	start: number;
	width: number;
	height: number;
	fps: number;
}) {
	const snapshot = () =>
		client.get<EditorStateSnapshot>("/api/claude/state", {
			include: "playhead,project",
		});
	const initial = (await snapshot()).state;
	const project = initial.project?.activeProject;
	const playhead = initial.timeline?.playhead;
	if (project?.id !== projectId || !playhead)
		throw new Error(
			"The active editor must have the requested project open for frame comparison"
		);
	if (!project.fps || Math.abs(project.fps - fps) > 0.01)
		throw new Error("Compare with an export at the project frame rate");
	const first = Math.round(start * project.fps);
	const playback = `/api/claude/timeline/${encodeURIComponent(projectId)}/playback`;
	const results = [];
	try {
		for (const frame of frames) {
			if (frame.frame === undefined)
				throw new Error("Missing output frame number");
			const projectFrame = first + frame.frame;
			const output = frame.framePath.replace(/\.png$/i, "-preview.png");
			const result = await seekPresentedFrame({
				client,
				projectId,
				opts: { ...opts, output, seekFrame: projectFrame },
			});
			if (!result.success || !result.outputPath)
				throw new Error(result.error ?? "No preview frame was captured");
			results.push({
				fileFrame: frame.frame,
				projectFrame,
				...(await comparePictures({
					exported: frame.framePath,
					preview: result.outputPath,
					width,
					height,
				})),
			});
		}
	} finally {
		const current = (await snapshot()).state;
		if (current.project?.activeProject?.id === projectId) {
			await client.post(playback, {
				action: "seek",
				time: playhead.currentTime,
			});
			if (playhead.isPlaying) await client.post(playback, { action: "play" });
		}
	}
	return results;
}
