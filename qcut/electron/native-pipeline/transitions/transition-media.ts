import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { getFFprobePath } from "../../ffmpeg/paths.js";
import { buildJianyingRawDecodeFilter } from "../../jianying-transition/video-filters.js";

const MAX_CAPTURED_PROCESS_OUTPUT = 64 * 1024;

function appendBounded({ current, chunk }: { current: string; chunk: Buffer }) {
	const combined = current + chunk.toString();
	return combined.length <= MAX_CAPTURED_PROCESS_OUTPUT
		? combined
		: combined.slice(-MAX_CAPTURED_PROCESS_OUTPUT);
}

interface ProcessOptions {
	signal?: AbortSignal;
	command: string;
	args: string[];
	env?: NodeJS.ProcessEnv;
	onLine?: (line: string) => void;
}

export async function runProcess(options: ProcessOptions): Promise<void> {
	await captureProcess(options);
}

function captureProcess({
	signal,
	command,
	args,
	env,
	onLine,
}: ProcessOptions): Promise<string> {
	return new Promise((resolve, reject) => {
		signal?.throwIfAborted();
		const child = spawn(command, args, {
			env,
			stdio: ["ignore", "pipe", "pipe"],
			windowsHide: true,
		});
		let stdout = "";
		let stderr = "";
		let failure: unknown;
		// A FIFO peer can be blocked in open(2) before FFmpeg installs its handlers.
		// Wait for close before removing pipes or publishing any staged file.
		const stop = () => {
			if (child.exitCode === null && child.signalCode === null)
				child.kill("SIGKILL");
		};
		signal?.addEventListener("abort", stop, { once: true });
		child.stdout.on("data", (chunk: Buffer) => {
			stdout = appendBounded({ current: stdout, chunk });
		});
		if (onLine) {
			createInterface({ input: child.stdout }).on("line", (line) => {
				if (failure || signal?.aborted) return;
				try {
					onLine(line);
				} catch (error) {
					failure = error;
					stop();
				}
			});
		}
		child.stderr.on("data", (chunk: Buffer) => {
			stderr = appendBounded({ current: stderr, chunk });
		});
		child.on("error", (error) => {
			failure = error;
		});
		child.on("close", (code, reason) => {
			signal?.removeEventListener("abort", stop);
			if (signal?.aborted) return reject(signal.reason);
			if (failure) return reject(failure);
			if (code === 0) return resolve(stdout);
			reject(
				new Error(
					`${path.basename(command)} failed (${reason ?? code ?? "unknown"}): ${(stderr || stdout).trim()}`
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
	onLine,
	ffmpegPath,
	inputPath,
	outputPath,
	width,
	height,
	fps,
}: {
	strict?: boolean;
	signal?: AbortSignal;
	onLine?: (line: string) => void;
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
		onLine,
		args: [
			...(onLine ? ["-progress", "pipe:1"] : []),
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
			// Raw packets need no frame-parallel encoder queue.
			...(onLine ? ["-threads:v", "1"] : []),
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
	onLine,
	ffmpegPath,
	rawPath,
	outputPath,
	width,
	height,
	fps,
	audioInputPath,
}: {
	signal?: AbortSignal;
	onLine?: (line: string) => void;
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
		onLine,
		args: [
			...(onLine ? ["-progress", "pipe:1"] : []),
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
