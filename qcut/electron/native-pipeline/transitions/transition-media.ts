import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { getFFprobePath } from "../../ffmpeg/paths.js";
import { buildJianyingRawDecodeFilter } from "../../jianying-transition/video-filters.js";

const MAX_CAPTURED_PROCESS_OUTPUT = 64 * 1024;

function appendBounded({ current, chunk }: { current: string; chunk: Buffer }) {
	const combined = current + chunk.toString();
	return combined.length <= MAX_CAPTURED_PROCESS_OUTPUT
		? combined
		: combined.slice(-MAX_CAPTURED_PROCESS_OUTPUT);
}

export function runProcess({
	signal,
	command,
	args,
	env,
}: {
	signal?: AbortSignal;
	command: string;
	args: string[];
	env?: NodeJS.ProcessEnv;
}): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			signal,
			env,
			stdio: ["ignore", "pipe", "pipe"],
			windowsHide: true,
		});
		let output = "";
		child.stdout.on("data", (chunk: Buffer) => {
			output = appendBounded({ current: output, chunk });
		});
		child.stderr.on("data", (chunk: Buffer) => {
			output = appendBounded({ current: output, chunk });
		});
		child.on("error", reject);
		child.on("close", (code, signal) => {
			if (code === 0) {
				resolve();
				return;
			}
			reject(
				new Error(
					`${path.basename(command)} failed (${signal ?? code ?? "unknown"}): ${output.trim()}`
				)
			);
		});
	});
}

function captureProcess({
	signal,
	command,
	args,
}: {
	signal?: AbortSignal;
	command: string;
	args: string[];
}): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			signal,
			stdio: ["ignore", "pipe", "pipe"],
			windowsHide: true,
		});
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk: Buffer) => {
			stdout = appendBounded({ current: stdout, chunk });
		});
		child.stderr.on("data", (chunk: Buffer) => {
			stderr = appendBounded({ current: stderr, chunk });
		});
		child.on("error", reject);
		child.on("close", (code) => {
			if (code === 0) {
				resolve(stdout);
				return;
			}
			reject(
				new Error(
					`${path.basename(command)} failed (${code ?? "unknown"}): ${stderr.trim()}`
				)
			);
		});
	});
}

export function requirePositiveNumber({
	value,
	label,
	maximum,
}: {
	value: number;
	label: string;
	maximum: number;
}) {
	if (!Number.isFinite(value) || value <= 0 || value > maximum) {
		throw new Error(
			`${label} must be greater than 0 and no more than ${maximum}.`
		);
	}
	return value;
}

export async function probeDimensions({
	signal,
	inputPath,
}: {
	signal?: AbortSignal;
	inputPath: string;
}): Promise<{ width: number; height: number }> {
	const ffprobePath = await getFFprobePath();
	const output = await captureProcess({
		signal,
		command: ffprobePath,
		args: [
			"-v",
			"error",
			"-select_streams",
			"v:0",
			"-show_entries",
			"stream=width,height:stream_side_data=rotation:stream_tags=rotate",
			"-of",
			"json",
			inputPath,
		],
	});
	const metadata = JSON.parse(output) as {
		streams?: Array<{
			width: number;
			height: number;
			side_data_list?: Array<{ rotation?: number }>;
			tags?: { rotate?: string };
		}>;
	};
	const stream = metadata.streams?.[0];
	if (
		!stream ||
		!Number.isSafeInteger(stream.width) ||
		!Number.isSafeInteger(stream.height) ||
		stream.width < 1 ||
		stream.height < 1
	) {
		throw new Error(`Could not read video dimensions: ${inputPath}`);
	}
	const { width, height } = stream;
	// Match FFmpeg's automatic display-matrix rotation before scale and pad.
	const rotation =
		stream.side_data_list?.find((item) => item.rotation !== undefined)
			?.rotation ?? Number(stream.tags?.rotate ?? 0);
	return Math.abs(rotation) % 180 === 90
		? { width: height, height: width }
		: { width, height };
}

export function evenDimension({ value }: { value: number }) {
	const rounded = Math.round(value);
	return rounded % 2 === 0 ? rounded : rounded + 1;
}

export async function decodeInput({
	strict = false,
	signal,
	ffmpegPath,
	inputPath,
	outputPath,
	width,
	height,
	fps,
}: {
	strict?: boolean;
	signal?: AbortSignal;
	ffmpegPath: string;
	inputPath: string;
	outputPath: string;
	width: number;
	height: number;
	fps: number;
}) {
	const normalizeFilter = buildJianyingRawDecodeFilter({ fps, width, height });
	await runProcess({
		signal,
		command: ffmpegPath,
		args: [
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			...(strict ? ["-xerror"] : []),
			"-i",
			inputPath,
			"-map",
			"0:v:0",
			"-an",
			"-sn",
			"-dn",
			"-vf",
			normalizeFilter,
			"-pix_fmt",
			"rgba",
			"-f",
			"rawvideo",
			outputPath,
		],
	});
}

export async function encodeOutput({
	signal,
	ffmpegPath,
	rawPath,
	outputPath,
	width,
	height,
	fps,
	audioInputPath,
}: {
	signal?: AbortSignal;
	ffmpegPath: string;
	rawPath: string;
	outputPath: string;
	width: number;
	height: number;
	fps: number;
	audioInputPath?: string;
}) {
	const audioInputArgs = audioInputPath ? ["-i", audioInputPath] : [];
	const audioOutputArgs = audioInputPath
		? ["-map", "0:v:0", "-map", "1:a:0?", "-c:a", "copy"]
		: ["-an"];
	await runProcess({
		signal,
		command: ffmpegPath,
		args: [
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"rawvideo",
			"-pixel_format",
			"rgba",
			"-video_size",
			`${width}x${height}`,
			"-framerate",
			String(fps),
			"-i",
			rawPath,
			...audioInputArgs,
			...audioOutputArgs,
			"-vf",
			"scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709",
			"-c:v",
			"libx264",
			"-preset",
			"medium",
			"-crf",
			"18",
			"-color_range",
			"tv",
			"-colorspace",
			"bt709",
			"-color_trc",
			"bt709",
			"-color_primaries",
			"bt709",
			"-movflags",
			"+faststart",
			outputPath,
		],
	});
}

export async function countRawFrames({
	rawPath,
	width,
	height,
}: {
	rawPath: string;
	width: number;
	height: number;
}) {
	const byteCount = (await stat(rawPath)).size;
	const frameBytes = width * height * 4;
	if (byteCount <= 0 || byteCount % frameBytes !== 0) {
		throw new Error("Invalid RGBA frame stream.");
	}
	return byteCount / frameBytes;
}
