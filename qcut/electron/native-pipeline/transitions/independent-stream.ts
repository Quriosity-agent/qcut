import { link, mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { IndependentPreset } from "./independent-presets.js";
import { encodeOutput, runProcess } from "./transition-media.js";

interface Pipe {
	outputPath: string;
	signal: AbortSignal;
	onLine: (line: string) => void;
}

type Decoder = (pipe: Pipe) => Promise<void>;

interface ClipPair {
	kind: "pair";
	inputA: Decoder;
	inputB: Decoder;
	preset: IndependentPreset;
	frames: number;
	exactWindow?: boolean;
}

interface Timeline {
	kind: "timeline";
	input: Decoder;
	audioInputPath: string;
	cuts: { preset: IndependentPreset; cutFrame: number; frames: number }[];
}

interface StreamOptions {
	binary: string;
	ffmpegPath: string;
	width: number;
	height: number;
	fps: number;
	outputPath: string;
	source: ClipPair | Timeline;
	signal?: AbortSignal;
	onCut?: (index: number) => void;
	onEncode?: () => void;
}

export async function publishTransition({
	outputPath,
	overwrite,
	signal,
	render,
}: {
	outputPath: string;
	overwrite: boolean;
	signal?: AbortSignal;
	render: (file: string) => Promise<StreamResult>;
}) {
	signal?.throwIfAborted();
	const parent = path.dirname(outputPath);
	await mkdir(parent, { recursive: true });
	const staging = await mkdtemp(path.join(parent, ".qcut-publish-"));
	try {
		const encoded = path.join(staging, "encoded.mp4");
		const result = await render(encoded);
		if (!(await stat(encoded)).size)
			throw new Error("Empty transition output.");
		signal?.throwIfAborted();
		// A concurrent writer wins unless replacement was explicitly requested.
		if (overwrite) await rename(encoded, outputPath);
		else await link(encoded, outputPath);
		return result;
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}

interface StreamResult {
	frameCount: number;
	spillBytes: number;
	timingsMs: { decode: number; render: number; encode: number };
}

async function transcode({
	run,
	outputPath,
	signal,
}: Omit<Pipe, "onLine"> & { run: Decoder }) {
	let count = 0;
	await run({
		signal,
		outputPath,
		onLine: (line) => {
			if (line.startsWith("frame=")) count = Number(line.slice(6));
		},
	});
	if (!Number.isSafeInteger(count) || count <= 0)
		throw new Error("FFmpeg emitted no complete video frames.");
	return count;
}

// Keep RGBA traffic out of Electron's JS event loop. The kernel throttles
// each writer when its reader is busy, including a decoder waiting at B.
export async function streamIndependentVideo({
	binary,
	ffmpegPath,
	width,
	height,
	fps,
	outputPath,
	source,
	signal,
	onCut,
	onEncode,
}: StreamOptions): Promise<StreamResult> {
	signal?.throwIfAborted();
	const work = await mkdtemp(path.join(os.tmpdir(), "qcut-stream-"));
	const controller = new AbortController();
	const abort = () => controller.abort(signal?.reason);
	signal?.addEventListener("abort", abort, { once: true });
	const stop = controller.signal;
	try {
		signal?.throwIfAborted();
		const input = path.join(work, "input");
		const second = path.join(work, "second");
		const output = path.join(work, "output");
		const pair = source.kind === "pair";
		const decoders = pair ? [source.inputA, source.inputB] : [source.input];
		const args = [
			pair ? "--stream-pair" : "--stream-timeline",
			String(width),
			String(height),
			input,
			output,
			...(pair
				? [second, source.preset.id, String(source.frames)]
				: source.cuts.flatMap(({ preset, cutFrame, frames }) => [
						preset.id,
						String(cutFrame),
						String(frames),
					])),
		];
		await runProcess({
			command: "/usr/bin/mkfifo",
			args: ["-m", "600", input, output, ...(pair ? [second] : [])],
			signal: stop,
		});

		let frameCount = 0;
		let spillBytes = 0;
		let cuts = 0;
		const started = performance.now();
		const elapsed = () => Math.round(performance.now() - started);
		const timingsMs = { decode: 0, render: 0, encode: 0 };
		const decode = decoders.map((run, index) =>
			transcode({ run, outputPath: index ? second : input, signal: stop }).then(
				(count) => {
					timingsMs.decode = elapsed();
					return count;
				}
			)
		);
		const host = runProcess({
			command: binary,
			args,
			signal: stop,
			onLine(line) {
				const [key, value] = line.split(" ");
				if (key === "frames") frameCount = Number(value);
				if (key === "spill") spillBytes = Number(value);
				if (key === "cut") {
					if (Number(value) !== cuts)
						throw new Error("Unexpected stream cut order.");
					onCut?.(cuts);
					cuts++;
				}
			},
		}).then(() => {
			timingsMs.render = elapsed();
			onEncode?.();
		});
		const encode = transcode({
			outputPath,
			signal: stop,
			run: (pipe) =>
				encodeOutput({
					...pipe,
					ffmpegPath,
					width,
					height,
					fps,
					rawPath: output,
					audioInputPath: pair ? undefined : source.audioInputPath,
				}),
		}).then((count) => {
			timingsMs.encode = elapsed();
			return count;
		});
		const tasks = [host, encode, ...decode] as const;
		const [, encoded, ...counts] = await Promise.all(tasks).catch(
			async (error: unknown) => {
				controller.abort(error);
				await Promise.allSettled(tasks);
				throw error;
			}
		);
		stop.throwIfAborted();
		if (
			pair &&
			source.exactWindow &&
			(counts[0] !== Math.floor(source.frames / 2) ||
				counts[1] !== Math.ceil(source.frames / 2))
		)
			throw new Error("Unexpected preview source frame count.");
		const decoded = counts.reduce((total, count) => total + count, 0);
		if (
			cuts !== (pair ? 1 : source.cuts.length) ||
			decoded !== frameCount ||
			encoded !== frameCount
		)
			throw new Error(
				`Incomplete transition stream: decoded ${decoded}, rendered ${frameCount}, encoded ${encoded}.`
			);
		return { frameCount, spillBytes, timingsMs };
	} finally {
		signal?.removeEventListener("abort", abort);
		await rm(work, { recursive: true, force: true });
	}
}
