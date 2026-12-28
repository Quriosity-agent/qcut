import { hasReactiveSpectrum } from "./reactive-spectrum.js";
import { BASS_EFFECT_ID } from "./bass-spectrum.js";
import {
	type EffectSession,
	type EffectSessionSettings,
	openEffectSession,
} from "./session.js";
import { openPlayerAudio } from "./player-audio.js";
import { PLAYER_EFFECT_ID } from "./player-spectrum.js";
import { constants } from "node:fs";
import {
	copyFile,
	link,
	mkdir,
	mkdtemp,
	rename,
	rm,
	stat,
} from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { effectEncodeArgs } from "../jianying-effect/media-args.js";
import { effectClipInputs } from "./clip-input.js";
import type { JianyingEffectFrameCounts } from "../jianying-effect/render.js";
import { createFilterLabFrameStream } from "../native-pipeline/filters/filter-lab-frame-stream.js";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";

type RenderRequest = EffectSessionSettings & {
	inputPath: string;
	effectInputs?: readonly string[];
	outputPath: string;
	startSeconds: number;
	durationSeconds: number;
	force?: boolean;
	signal?: AbortSignal;
};

export function effectWindow({
	startSeconds,
	durationSeconds,
	frameRate,
}: Pick<RenderRequest, "startSeconds" | "durationSeconds" | "frameRate">) {
	const first = Math.round(startSeconds * frameRate);
	const count = Math.round(durationSeconds * frameRate);
	if (
		!(
			frameRate > 0 &&
			frameRate <= 240 &&
			startSeconds >= 0 &&
			durationSeconds > 0 &&
			Number.isSafeInteger(first + count)
		)
	)
		throw new Error("Invalid effect timing.");
	if (count < 1) throw new Error("Effect duration rounds to zero frames.");
	return { first, end: first + count };
}

async function assertDestination({
	inputPath,
	effectInputs = [],
	outputPath,
	force,
}: Pick<RenderRequest, "inputPath" | "effectInputs" | "outputPath" | "force">) {
	if (![".mp4", ".mkv"].includes(path.extname(outputPath).toLowerCase()))
		throw new Error("Expected an MP4 or MKV output path.");
	const sources = await Promise.all(
		[...new Set([inputPath, ...effectInputs])].map((file) => stat(file))
	);
	if (sources.some((source) => !source.isFile()))
		throw new Error("Input must be a regular file.");
	const target = await stat(outputPath).catch(
		(error: NodeJS.ErrnoException) => {
			if (error.code !== "ENOENT") throw error;
			return null;
		}
	);
	if (!target) return;
	if (
		sources.some(
			(source) => target.dev === source.dev && target.ino === source.ino
		)
	)
		throw new Error("Output cannot overwrite the input video.");
	if (!force || !target.isFile()) throw new Error("Output already exists.");
}

// On abort Node reports an error before Windows releases the output handle.
function waitForClose({
	task,
}: {
	task: ReturnType<typeof startFilterLabFfmpeg>;
}) {
	return new Promise<void>((resolve) =>
		task.process.once("close", () => resolve())
	);
}

export async function publishEffect({
	source,
	destination,
}: {
	source: string;
	destination: string;
}) {
	try {
		await link(source, destination);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (
			!code ||
			!["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV"].includes(code)
		)
			throw error;
		// exFAT cannot hard-link. Exclusive creation still protects a racing destination.
		await copyFile(source, destination, constants.COPYFILE_EXCL);
	}
}

async function streamEffect({
	request,
	stagedPath,
	signal,
}: {
	request: RenderRequest;
	stagedPath: string;
	signal: AbortSignal;
}): Promise<JianyingEffectFrameCounts> {
	const { width, height, frameRate, inputPath, durationSeconds } = request;
	const { first, end } = effectWindow(request);
	const counts = { inputFrames: 0, outputFrames: 0, effectFrames: 0 };
	const controller = new AbortController();
	const active = AbortSignal.any([signal, controller.signal]);
	const inputs = effectClipInputs({ ...request, first, end });
	const decode = startFilterLabFfmpeg({ signal: active, args: inputs.args });
	const pending: Promise<unknown>[] = [decode.completion];
	const closed = [waitForClose({ task: decode })];
	let session: EffectSession | undefined;
	let audio: Awaited<ReturnType<typeof openPlayerAudio>>;
	try {
		decode.process.stdin.end();
		session = await openEffectSession({
			settings: request,
			signal: active,
			forwardOnly: true,
		});
		const reactive = hasReactiveSpectrum(request.definition);
		const bass = request.definition.effectId === BASS_EFFECT_ID;
		audio =
			reactive || bass || request.definition.effectId === PLAYER_EFFECT_ID
				? await openPlayerAudio({
						inputPath,
						frameRate,
						first,
						end,
						reactive,
						bass: bass ? { adjustValues: request.adjustValues } : undefined,
						signal: active,
					})
				: undefined;
		const render = session.draw;
		const transform = createFilterLabFrameStream({
			frameBytes: inputs.frameBytes,
			outputFrameBytes: inputs.planeBytes,
			renderFrame: async ({ rgba, index }) => {
				signal.throwIfAborted();
				counts.inputFrames++;
				if (index < first || index >= end)
					return rgba.subarray(0, inputs.planeBytes);
				counts.effectFrames++;
				return render({
					...inputs.unpack({ rgba }),
					...(audio
						? { spectrum: await audio.sample({ frame: index - first }) }
						: {}),
					seconds: (index - first) / frameRate,
					duration: durationSeconds,
				});
			},
		});

		const encode = startFilterLabFfmpeg({
			signal: active,
			args: effectEncodeArgs({
				width,
				height,
				frameRate,
				rawPath: "pipe:0",
				inputPath,
				outputPath: stagedPath,
			}),
		});
		closed.push(waitForClose({ task: encode }));
		encode.process.stdout.resume();
		pending.push(
			encode.completion,
			pipeline(decode.process.stdout, transform, encode.process.stdin, {
				signal: active,
			})
		);
		try {
			await Promise.all(pending);
		} catch (error) {
			if ((error as NodeJS.ErrnoException)?.code === "EPIPE")
				await encode.completion;
			throw error;
		}
		if (first >= counts.inputFrames)
			throw new Error("Effect starts after the last input frame.");
		return { ...counts, outputFrames: counts.inputFrames };
	} finally {
		controller.abort();
		await Promise.allSettled([
			...pending,
			...closed,
			audio?.completion,
			session?.close(),
		]);
	}
}

export async function renderIndependentEffect(
	request: RenderRequest
): Promise<JianyingEffectFrameCounts> {
	const signal = request.signal ?? new AbortController().signal;
	signal.throwIfAborted();
	await assertDestination(request);
	const directory = path.dirname(request.outputPath);
	await mkdir(directory, { recursive: true });
	const scratch = await mkdtemp(path.join(directory, ".qcut-effect-"));
	const stagedPath = path.join(
		scratch,
		`render${path.extname(request.outputPath).toLowerCase()}`
	);
	try {
		const counts = await streamEffect({ request, stagedPath, signal });
		if (!(await stat(stagedPath)).size) throw new Error("Empty effect output.");
		await assertDestination(request);
		signal.throwIfAborted();
		if (request.force) await rename(stagedPath, request.outputPath);
		else
			await publishEffect({
				source: stagedPath,
				destination: request.outputPath,
			});
		return counts;
	} finally {
		await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
	}
}
