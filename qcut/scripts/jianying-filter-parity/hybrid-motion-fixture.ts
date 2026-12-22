import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { getFFmpegPath, getFFprobePath } from "../../electron/ffmpeg/paths.js";
import { resolveAutorotatedVideoDimensions } from "../../electron/jianying-person-cutout/video-display-dimensions.js";

export async function loadHybridMotionFixture({
	source,
	startFrame = 60,
}: {
	source: string;
	startFrame?: number;
}) {
	if (!Number.isSafeInteger(startFrame) || startFrame < 0)
		throw new Error("Invalid start frame.");
	const exec = promisify(execFile);
	const probe = await exec(await getFFprobePath(), [
		"-v",
		"error",
		"-select_streams",
		"v:0",
		"-show_streams",
		"-of",
		"json",
		source,
	]);
	const info = JSON.parse(probe.stdout) as {
		streams: Array<{
			width: number;
			height: number;
			r_frame_rate: string;
			side_data_list?: Array<{ rotation?: unknown }>;
			tags?: { rotate?: unknown };
		}>;
	};
	const stream = info.streams[0];
	if (!stream) throw new Error("Missing video stream.");
	const { width, height } = resolveAutorotatedVideoDimensions({
		width: stream.width,
		height: stream.height,
		sideDataList: stream.side_data_list,
		tags: stream.tags,
	});
	const [numerator, denominator] = stream.r_frame_rate.split("/").map(Number);
	const fps = numerator / denominator;
	const bytesPerFrame = width * height * 4;
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		!Number.isSafeInteger(bytesPerFrame) ||
		bytesPerFrame < 4 ||
		Math.max(width, height) > 1920 ||
		Math.min(width, height) > 1080 ||
		!Number.isFinite(fps) ||
		fps <= 0
	)
		throw new Error("Unsupported motion fixture dimensions or FPS.");
	const { stdout } = await exec(
		getFFmpegPath(),
		[
			"-v",
			"error",
			"-i",
			source,
			"-map",
			"0:v:0",
			"-vf",
			`select=between(n\\,${startFrame}\\,${startFrame + 9})`,
			"-fps_mode",
			"passthrough",
			"-frames:v",
			"10",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"-",
		],
		{ encoding: "buffer", maxBuffer: 100 * 1024 * 1024, timeout: 120_000 }
	);
	if (stdout.length !== bytesPerFrame * 10)
		throw new Error("Expected ten unscaled consecutive video frames.");
	const frames = Array.from({ length: 10 }, (_, i) => ({
		key: "motion",
		time: (startFrame + i) / fps,
		rgba: new Uint8Array(
			stdout.subarray(i * bytesPerFrame, (i + 1) * bytesPerFrame)
		),
	}));
	const motionMae = frames.slice(1).map((frame, index) => {
		let sum = 0;
		for (let i = 0; i < frame.rgba.length; i++)
			if (i % 4 !== 3) sum += Math.abs(frame.rgba[i] - frames[index].rgba[i]);
		return sum / (width * height * 3);
	});
	if (!motionMae.some((mae) => mae > 0.05))
		throw new Error("Fixture does not contain visible frame changes.");
	const sourceHash = createHash("sha256");
	await pipeline(createReadStream(source), sourceHash);
	return {
		width,
		height,
		fps,
		startFrame,
		motionMae,
		frames,
		sourceSha256: sourceHash.digest("hex"),
	};
}
