import { link, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getFFmpegPath } from "../../ffmpeg/paths.js";
import { validateFilterLabMediaFiles } from "../cli/filter-lab-media-command.js";
import { MOVE_LEFT, resolveIndependentPreset } from "./independent-presets.js";
import {
	prepareIndependentRuntime,
	renderIndependentFrames,
} from "./independent-runtime.js";
import {
	countRawFrames,
	decodeInput,
	encodeOutput,
	evenDimension,
	probeDimensions,
	requirePositiveNumber,
} from "./transition-media.js";

interface IndependentRenderRequest {
	presetId?: string;
	inputA: string;
	inputB: string;
	outputPath: string;
	width?: number;
	height?: number;
	duration?: number;
	fps?: number;
	overwrite?: boolean;
}

function dimension({ value, label }: { value: number; label: string }) {
	if (!Number.isSafeInteger(value) || value < 1 || value > 16384) {
		throw new Error(`${label} must be a whole number from 1 to 16384.`);
	}
	return evenDimension({ value });
}

export async function renderIndependentTransition({
	request,
	signal,
	onProgress,
}: {
	request: IndependentRenderRequest;
	signal?: AbortSignal;
	onProgress: (progress: {
		stage: string;
		percent: number;
		message: string;
	}) => void;
}) {
	const started = performance.now();
	signal?.throwIfAborted();
	const { inputA, inputB, outputPath, overwrite = false } = request;
	const preset = resolveIndependentPreset({
		value: request.presetId ?? MOVE_LEFT.id,
	});
	if (!preset)
		throw new Error(`Unknown independent transition: ${request.presetId}`);
	if (path.extname(outputPath).toLowerCase() !== ".mp4") {
		throw new Error("Use an .mp4 output for independent transitions.");
	}
	const fps = requirePositiveNumber({
		value: request.fps ?? 30,
		label: "FPS",
		maximum: 240,
	});
	const duration = requirePositiveNumber({
		value: request.duration ?? preset.defaultDuration,
		label: "Duration",
		maximum: 5,
	});
	const frames = Math.round(fps * duration);
	if (frames < 2) throw new Error("Transition must span at least two frames.");
	await Promise.all(
		[inputA, inputB].map((input) =>
			validateFilterLabMediaFiles({
				input,
				output: outputPath,
				force: overwrite,
			})
		)
	);
	const source = await probeDimensions({ inputPath: inputA, signal });
	const width = dimension({
		value: request.width ?? source.width,
		label: "Width",
	});
	const height = dimension({
		value: request.height ?? source.height,
		label: "Height",
	});
	const settings = {
		strict: true,
		ffmpegPath: getFFmpegPath(),
		width,
		height,
		fps,
		signal,
	};
	onProgress({
		stage: "prepare",
		percent: 5,
		message: "Preparing independent C++ renderer",
	});
	const { binary, compiled } = await prepareIndependentRuntime({ signal });
	const prepared = performance.now();

	const parent = path.dirname(outputPath);
	await mkdir(parent, { recursive: true });
	const work = await mkdtemp(path.join(os.tmpdir(), "qcut-left-"));
	const rawA = path.join(work, "a.rgba");
	const rawB = path.join(work, "b.rgba");
	const output = path.join(work, "out.rgba");
	try {
		onProgress({
			stage: "decode",
			percent: 15,
			message: "Decoding video pair",
		});
		// Wait for both decoders before removing the scratch directory on failure.
		const decodedInputs = await Promise.allSettled([
			decodeInput({ ...settings, inputPath: inputA, outputPath: rawA }),
			decodeInput({ ...settings, inputPath: inputB, outputPath: rawB }),
		]);
		for (const result of decodedInputs) {
			if (result.status === "rejected") throw result.reason;
		}
		const [countA, countB] = await Promise.all(
			[rawA, rawB].map((rawPath) => countRawFrames({ rawPath, width, height }))
		);
		const decoded = performance.now();
		onProgress({
			stage: "render",
			percent: 55,
			message: `Rendering independent ${preset.id}`,
		});
		await renderIndependentFrames({
			preset,
			binary,
			inputA: rawA,
			inputB: rawB,
			output,
			width,
			height,
			frames,
			signal,
		});
		const frameCount = await countRawFrames({ rawPath: output, width, height });
		if (frameCount !== countA + countB)
			throw new Error(
				`Expected ${countA + countB} output frames, got ${frameCount}.`
			);
		const rendered = performance.now();
		onProgress({
			stage: "encode",
			percent: 85,
			message: "Encoding silent H.264 video",
		});
		const staging = await mkdtemp(path.join(parent, ".qcut-publish-"));
		try {
			const encoded = path.join(staging, "encoded.mp4");
			await encodeOutput({ ...settings, rawPath: output, outputPath: encoded });
			signal?.throwIfAborted();
			// Publish on the destination volume. A concurrent writer wins without --force.
			if (overwrite) await rename(encoded, outputPath);
			else await link(encoded, outputPath);
		} finally {
			await rm(staging, { recursive: true, force: true });
		}
		const finished = performance.now();
		onProgress({
			stage: "complete",
			percent: 100,
			message: "Independent transition complete",
		});
		return {
			backend: "independent",
			presetId: preset.id,
			compiled,
			audio: false,
			outputPath,
			width,
			height,
			fps,
			duration,
			transitionFrames: frames,
			frameCount,
			timingsMs: {
				prepare: Math.round(prepared - started),
				decode: Math.round(decoded - prepared),
				render: Math.round(rendered - decoded),
				encode: Math.round(finished - rendered),
				total: Math.round(finished - started),
			},
		};
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}
