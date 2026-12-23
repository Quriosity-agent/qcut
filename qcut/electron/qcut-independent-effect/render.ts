import { preparePlate } from "./plate-stream.js";
import { decodeColorRamp } from "./color-asset.js";
import { decodeVignette } from "./vignette-asset.js";
import { independentEffectProfile } from "./profiles.js";
import { link, mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { effectEncodeArgs } from "../jianying-effect/media-args.js";
import type { JianyingEffectFrameCounts } from "../jianying-effect/render.js";
import { buildJianyingRawDecodeFilter } from "../jianying-transition/video-filters.js";
import { createFilterLabFrameStream } from "../native-pipeline/filters/filter-lab-frame-stream.js";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";
import {
	createIndependentEffectFrame,
	resolveEffectSettings,
} from "./frame.js";

type RenderRequest = Omit<
	Parameters<typeof createIndependentEffectFrame>[0],
	"vignette" | "ramp"
> & {
	inputPath: string;
	outputPath: string;
	frameRate: number;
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
	outputPath,
	force,
}: Pick<RenderRequest, "inputPath" | "outputPath" | "force">) {
	if (path.extname(outputPath).toLowerCase() !== ".mp4")
		throw new Error("Expected an MP4 output path.");
	const source = await stat(inputPath);
	if (!source.isFile()) throw new Error("Input must be a regular file.");
	const target = await stat(outputPath).catch(
		(error: NodeJS.ErrnoException) => {
			if (error.code !== "ENOENT") throw error;
			return null;
		}
	);
	if (!target) return;
	if (target.dev === source.dev && target.ino === source.ino)
		throw new Error("Output cannot overwrite the input video.");
	if (!force || !target.isFile()) throw new Error("Output already exists.");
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
	const profile = independentEffectProfile(request.definition);
	const vignette =
		profile.kind === "vignette"
			? await decodeVignette({ width, height, signal })
			: undefined;
	const ramp =
		profile.family === "color" && profile.kind !== "chromatic-offset"
			? await decodeColorRamp({
					profile: { ...profile, kind: profile.kind },
					signal,
				})
			: undefined;
	const openPlate =
		profile.family === "plate"
			? await preparePlate({
					profile,
					width,
					height,
					value: resolveEffectSettings(request).value,
					directory: path.dirname(stagedPath),
					signal,
				})
			: undefined;
	const counts = { inputFrames: 0, outputFrames: 0, effectFrames: 0 };
	const controller = new AbortController();
	const active = AbortSignal.any([signal, controller.signal]);
	const decode = startFilterLabFfmpeg({
		signal: active,
		args: [
			"-xerror",
			"-i",
			inputPath,
			"-map",
			"0:v:0",
			"-an",
			"-vf",
			buildJianyingRawDecodeFilter({ fps: frameRate, width, height }),
			"-f",
			"rawvideo",
			"-pix_fmt",
			"rgba",
			"pipe:1",
		],
	});
	const pending: Promise<unknown>[] = [decode.completion];
	let textureCompletion: Promise<void> | undefined;
	try {
		decode.process.stdin.end();
		const texture = openPlate?.({ active });
		textureCompletion = texture?.completion;
		const render =
			texture?.draw ??
			createIndependentEffectFrame({ ...request, vignette, ramp });
		const transform = createFilterLabFrameStream({
			frameBytes: width * height * 4,
			renderFrame: async ({ rgba, index }) => {
				signal.throwIfAborted();
				counts.inputFrames++;
				if (index < first || index >= end) return rgba;
				counts.effectFrames++;
				return render({
					input: rgba,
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
		await Promise.allSettled([...pending, textureCompletion]);
	}
}

export async function renderIndependentEffect(
	request: RenderRequest
): Promise<JianyingEffectFrameCounts> {
	const signal = AbortSignal.any([
		...(request.signal ? [request.signal] : []),
		AbortSignal.timeout(15 * 60 * 1000),
	]);
	signal.throwIfAborted();
	await assertDestination(request);
	const directory = path.dirname(request.outputPath);
	await mkdir(directory, { recursive: true });
	const scratch = await mkdtemp(path.join(directory, ".qcut-effect-"));
	const stagedPath = path.join(scratch, "render.mp4");
	try {
		const counts = await streamEffect({ request, stagedPath, signal });
		if (!(await stat(stagedPath)).size) throw new Error("Empty effect output.");
		await assertDestination(request);
		signal.throwIfAborted();
		if (request.force) await rename(stagedPath, request.outputPath);
		else await link(stagedPath, request.outputPath);
		return counts;
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}
