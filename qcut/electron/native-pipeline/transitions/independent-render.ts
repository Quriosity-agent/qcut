import { bindCameraLayout } from "./camera-layout.js";
import path from "node:path";
import { getFFmpegPath } from "../../ffmpeg/paths.js";
import { validateFilterLabMediaFiles } from "../cli/filter-lab-media-command.js";
import { MOVE_LEFT, resolveIndependentPreset } from "./independent-presets.js";
import {
	publishTransition,
	streamIndependentVideo,
	type VideoPipe,
} from "./independent-stream.js";
import { prepareIndependentRuntime } from "./independent-runtime.js";
import {
	decodeInput,
	evenDimension,
	probeDimensions,
	requirePositiveNumber,
} from "./transition-media.js";

interface IndependentRenderRequest {
	layoutSeed?: number;
	tunnelClock?: string;
	tweenClock?: string;
	layoutDraws?: readonly number[];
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
	const hostPreset = bindCameraLayout({
		preset,
		frames,
		layoutSeed: request.layoutSeed,
		tunnelClock: request.tunnelClock,
		tweenClock: request.tweenClock,
		layoutDraws: request.layoutDraws,
	});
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

	const decoder =
		({ inputPath }: { inputPath: string }) =>
		(pipe: VideoPipe) =>
			decodeInput({ ...settings, ...pipe, inputPath });
	onProgress({
		stage: "decode",
		percent: 15,
		message: "Decoding video pair",
	});
	const result = await publishTransition({
		outputPath,
		overwrite,
		signal,
		render: (encoded) =>
			streamIndependentVideo({
				...settings,
				binary,
				outputPath: encoded,
				source: {
					kind: "pair",
					preset: hostPreset,
					frames,
					inputA: decoder({ inputPath: inputA }),
					inputB: decoder({ inputPath: inputB }),
				},
				onCut: () =>
					onProgress({
						stage: "render",
						percent: 55,
						message: `Rendering independent ${preset.id}`,
					}),
				onEncode: () =>
					onProgress({
						stage: "encode",
						percent: 85,
						message: "Finishing silent H.264 video",
					}),
			}),
	});
	onProgress({
		stage: "complete",
		percent: 100,
		message: "Independent transition complete",
	});
	return {
		backend: "independent",
		presetId: preset.id,
		...(request.layoutSeed === undefined
			? {}
			: { layoutSeed: request.layoutSeed }),
		...(request.tweenClock === undefined
			? {}
			: { tweenClock: request.tweenClock }),
		...(request.tunnelClock === undefined
			? {}
			: { tunnelClock: request.tunnelClock }),
		...(request.layoutDraws === undefined
			? {}
			: { layoutDrawCount: request.layoutDraws.length }),
		compiled,
		audio: false,
		outputPath,
		width,
		height,
		fps,
		duration,
		transitionFrames: frames,
		frameCount: result.frameCount,
		streaming: process.platform !== "win32",
		spillBytes: result.spillBytes,
		timingsMs: {
			prepare: Math.round(prepared - started),
			...result.timingsMs,
			total: Math.round(performance.now() - started),
		},
	};
}
