import { bindTimelineCamera } from "../native-pipeline/transitions/camera-layout.js";
import { referenceRevision } from "./reference-bridge.js";
import { mediaPreviewKey } from "../native-pipeline/transitions/ae-media-catalog.js";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import fs from "node:fs";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type {
	JianyingTimelinePreviewRequest,
	JianyingTimelinePreviewSource,
	JianyingTransitionPreviewResult,
} from "./jianying-transition-contract.js";
import { resolveJianyingTransition } from "./jianying-transition-contract.js";
import { getFFmpegPath } from "../ffmpeg/paths.js";
import {
	getJianyingTransitionPreviewPath,
	getJianyingTransitionPreviewUrl,
} from "./preview-cache-path.js";
import {
	cleanupJianyingPreviewCache,
	enqueueJianyingPreviewRender,
	isValidPreviewFile,
	runPreviewProcess,
	type PreviewCacheArtifact,
} from "./preview-cache-shared.js";
import { resolveIndependentTimelinePreset } from "../native-pipeline/transitions/independent-presets.js";
import { prepareIndependentRuntime } from "../native-pipeline/transitions/independent-runtime.js";
import {
	streamIndependentVideo,
	type VideoPipe,
} from "../native-pipeline/transitions/independent-stream.js";
import { runProcess } from "../native-pipeline/transitions/transition-media.js";
import { renderDesktopTransition } from "./render.js";

const TIMELINE_PREVIEW_CACHE_VERSION = 4;
const MAX_TIMELINE_PREVIEW_DIMENSION = 1920;
const MAX_TIMELINE_PREVIEW_FPS = 60;
const MIN_TIMELINE_PREVIEW_DURATION = 0.1;
const MAX_TIMELINE_PREVIEW_DURATION = 5;

interface SourceIdentity {
	inputPath: string;
	pathHash: string;
	size: number;
	modifiedAt: number;
}

function requireFiniteRange({
	value,
	label,
	minimum,
	maximum,
}: {
	value: number;
	label: string;
	minimum: number;
	maximum: number;
}): number {
	if (!Number.isFinite(value) || value < minimum || value > maximum) {
		throw new Error(`${label} is outside the supported preview range.`);
	}
	return value;
}

function requireEvenDimension({
	value,
	label,
}: {
	value: number;
	label: string;
}) {
	const dimension = Math.round(
		requireFiniteRange({
			value,
			label,
			minimum: 2,
			maximum: MAX_TIMELINE_PREVIEW_DIMENSION,
		})
	);
	return dimension % 2 === 0 ? dimension : dimension + 1;
}

async function resolveSourceIdentity({
	source,
}: {
	source: JianyingTimelinePreviewSource;
}): Promise<SourceIdentity> {
	const inputPath = path.resolve(source.inputPath);
	await fs.promises.access(inputPath, constants.R_OK);
	const sourceStat = await fs.promises.stat(inputPath);
	if (!sourceStat.isFile())
		throw new Error("Timeline preview input is not a file.");
	return {
		inputPath,
		pathHash: createHash("sha256").update(inputPath).digest("hex"),
		size: sourceStat.size,
		modifiedAt: sourceStat.mtimeMs,
	};
}

function validateSource({
	source,
	label,
}: {
	source: JianyingTimelinePreviewSource;
	label: string;
}): void {
	if (source.kind !== "image" && source.kind !== "video") {
		throw new Error(`${label} kind is unsupported.`);
	}
	requireFiniteRange({
		value: source.sourceStart,
		label: `${label} start`,
		minimum: 0,
		maximum: 24 * 60 * 60,
	});
	requireFiniteRange({
		value: source.sourceDuration,
		label: `${label} duration`,
		minimum: source.kind === "video" ? 1 / 240 : 0,
		maximum: 60,
	});
	requireFiniteRange({
		value: source.playbackRate,
		label: `${label} playback rate`,
		minimum: 0.01,
		maximum: 100,
	});
}

function buildSourceFilter({
	raw = false,
	source,
	duration,
	fps,
	width,
	height,
}: {
	raw?: boolean;
	source: JianyingTimelinePreviewSource;
	duration: number;
	fps: number;
	width: number;
	height: number;
}): string {
	const timingFilters =
		source.kind === "video"
			? [
					source.reverse ? "reverse" : null,
					`setpts=(PTS-STARTPTS)/${source.playbackRate}`,
				].filter((filter): filter is string => Boolean(filter))
			: ["setpts=PTS-STARTPTS"];
	return [
		...timingFilters,
		...(raw ? ["format=rgba"] : []),
		`scale=${width}:${height}:force_original_aspect_ratio=decrease:flags=lanczos`,
		`pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`,
		"setsar=1",
		`fps=${fps}`,
		`tpad=stop_mode=clone:stop_duration=${duration}`,
		raw
			? `trim=end_frame=${Math.round(duration * fps)}`
			: `trim=duration=${duration}`,
		"setpts=PTS-STARTPTS",
		raw ? "format=rgba" : "format=yuv420p",
	].join(",");
}

async function createTimelinePreviewSource({
	source,
	destination,
	duration,
	fps,
	width,
	height,
}: {
	source: JianyingTimelinePreviewSource;
	destination: string | VideoPipe;
	duration: number;
	fps: number;
	width: number;
	height: number;
}): Promise<void> {
	const raw = typeof destination !== "string";
	const outputPath = raw ? destination.outputPath : destination;
	const inputArgs =
		source.kind === "image"
			? ["-loop", "1", "-framerate", String(fps), "-i", source.inputPath]
			: [
					"-ss",
					String(source.sourceStart),
					"-t",
					String(source.sourceDuration),
					"-i",
					source.inputPath,
				];
	const processOptions = {
		command: getFFmpegPath(),
		args: [
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			...(raw ? ["-xerror", "-progress", "pipe:1"] : []),
			...inputArgs,
			"-vf",
			buildSourceFilter({ source, duration, fps, width, height, raw }),
			"-an",
			...(raw
				? ["-threads:v", "1", "-f", "rawvideo"]
				: [
						"-c:v",
						"libx264",
						"-preset",
						"ultrafast",
						"-crf",
						"24",
						"-movflags",
						"+faststart",
					]),
			outputPath,
		],
	};
	if (raw) {
		return runProcess({
			...processOptions,
			signal: destination.signal,
			onLine: destination.onLine,
		});
	}
	await runPreviewProcess(processOptions);
	if (!isValidPreviewFile({ filePath: outputPath })) {
		throw new Error("Timeline transition preview source is invalid.");
	}
}

function previewCamera({
	request,
}: {
	request: JianyingTimelinePreviewRequest;
}) {
	const preset = resolveIndependentTimelinePreset(request);
	const bound = bindTimelineCamera({
		preset,
		settings: request,
		frames: Math.round(request.duration * request.fps),
	});
	return { preset, bound };
}

async function buildCacheKey({
	request,
	inputAIdentity,
	inputBIdentity,
}: {
	request: JianyingTimelinePreviewRequest;
	inputAIdentity: SourceIdentity;
	inputBIdentity: SourceIdentity;
}): Promise<string> {
	const { preset, bound } = previewCamera({ request });
	return createHash("sha256")
		.update(
			JSON.stringify({
				version: TIMELINE_PREVIEW_CACHE_VERSION,
				presetId: request.presetId,
				packageHash: request.packageHash,
				camera: bound?.id,
				reference: referenceRevision(request),
				independentPreset: mediaPreviewKey({ id: preset?.id }),
				duration: request.duration,
				fps: request.fps,
				width: request.width,
				height: request.height,
				inputA: { ...request.inputA, inputPath: inputAIdentity },
				inputB: { ...request.inputB, inputPath: inputBIdentity },
			})
		)
		.digest("hex");
}

async function renderTimelinePreviewArtifact({
	request,
	cacheKey,
}: {
	request: JianyingTimelinePreviewRequest;
	cacheKey: string;
}): Promise<PreviewCacheArtifact> {
	const outputPath = getJianyingTransitionPreviewPath({ cacheKey });
	if (isValidPreviewFile({ filePath: outputPath })) {
		void fs.promises.utimes(outputPath, new Date(), new Date()).catch(() => {});
		return { cacheKey, cached: true };
	}
	// CLI-applied cuts can prefetch before any catalog card creates the cache.
	await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
	const { bound: preset } = previewCamera({ request });
	const partialPath = `${outputPath}.partial.mp4`;
	const { width, height, fps } = request;
	const frames = Math.round(request.duration * fps);
	const before = Math.floor(frames / 2);
	const left = {
		width,
		height,
		fps,
		source: request.inputA,
		duration: before / fps,
	};
	const right = {
		width,
		height,
		fps,
		source: request.inputB,
		duration: (frames - before) / fps,
	};
	const temporaryDirectory = preset
		? undefined
		: await mkdtemp(path.join(os.tmpdir(), "qcut-jianying-timeline-preview-"));
	try {
		await fs.promises.rm(partialPath, { force: true });
		if (preset) {
			const signal = AbortSignal.timeout(60_000);
			const { binary } = await prepareIndependentRuntime({ signal });
			await streamIndependentVideo({
				binary,
				ffmpegPath: getFFmpegPath(),
				width,
				height,
				fps,
				signal,
				outputPath: partialPath,
				source: {
					kind: "pair",
					preset,
					frames,
					exactWindow: true,
					inputA: (pipe) =>
						createTimelinePreviewSource({
							...left,
							destination: pipe,
						}),
					inputB: (pipe) =>
						createTimelinePreviewSource({
							...right,
							destination: pipe,
						}),
				},
			});
		} else if (temporaryDirectory) {
			const inputA = path.join(temporaryDirectory, "input-a.mp4");
			const inputB = path.join(temporaryDirectory, "input-b.mp4");
			const sources = await Promise.allSettled([
				createTimelinePreviewSource({ ...left, destination: inputA }),
				createTimelinePreviewSource({ ...right, destination: inputB }),
			]);
			for (const source of sources)
				if (source.status === "rejected") throw source.reason;
			await renderDesktopTransition({
				request: {
					presetId: request.presetId,
					inputA,
					inputB,
					outputPath: partialPath,
					duration: request.duration,
					fps,
					width,
					height,
					overwrite: true,
				},
			});
		}
		if (!isValidPreviewFile({ filePath: partialPath })) {
			throw new Error("Timeline transition preview output is invalid.");
		}
		await fs.promises.rename(partialPath, outputPath);
		void cleanupJianyingPreviewCache({ keepPath: outputPath });
		return { cacheKey, cached: false };
	} finally {
		await Promise.all([
			temporaryDirectory &&
				fs.promises.rm(temporaryDirectory, { recursive: true, force: true }),
			fs.promises.rm(partialPath, { force: true }),
		]);
	}
}

export async function getJianyingTimelineTransitionPreview({
	request,
}: {
	request: JianyingTimelinePreviewRequest;
}): Promise<JianyingTransitionPreviewResult> {
	const transition = resolveJianyingTransition({ value: request.presetId });
	if (!transition || transition.runtimeKind !== "transition-segment") {
		throw new Error("Unknown local Jianying timeline transition.");
	}
	if (transition.metadataMd5 !== request.packageHash) {
		throw new Error("Local Jianying transition package changed.");
	}
	validateSource({ source: request.inputA, label: "Input A" });
	validateSource({ source: request.inputB, label: "Input B" });
	const duration = requireFiniteRange({
		value: request.duration,
		label: "Duration",
		minimum: MIN_TIMELINE_PREVIEW_DURATION,
		maximum: MAX_TIMELINE_PREVIEW_DURATION,
	});
	const fps = requireFiniteRange({
		value: request.fps,
		label: "FPS",
		minimum: 1,
		maximum: MAX_TIMELINE_PREVIEW_FPS,
	});
	const width = requireEvenDimension({ value: request.width, label: "Width" });
	const height = requireEvenDimension({
		value: request.height,
		label: "Height",
	});
	if (Math.round(duration * fps) < 2)
		throw new Error("Transition must span at least two frames.");
	const dimensionNormalizedRequest = {
		...request,
		duration,
		fps,
		width,
		height,
	};
	const [inputAIdentity, inputBIdentity] = await Promise.all([
		resolveSourceIdentity({ source: dimensionNormalizedRequest.inputA }),
		resolveSourceIdentity({ source: dimensionNormalizedRequest.inputB }),
	]);
	const normalizedRequest = {
		...dimensionNormalizedRequest,
		inputA: {
			...dimensionNormalizedRequest.inputA,
			inputPath: inputAIdentity.inputPath,
		},
		inputB: {
			...dimensionNormalizedRequest.inputB,
			inputPath: inputBIdentity.inputPath,
		},
	};
	const cacheKey = await buildCacheKey({
		request: normalizedRequest,
		inputAIdentity,
		inputBIdentity,
	});
	const outputPath = getJianyingTransitionPreviewPath({ cacheKey });
	const artifact = isValidPreviewFile({ filePath: outputPath })
		? { cacheKey, cached: true }
		: await enqueueJianyingPreviewRender({
				cacheKey,
				run: () =>
					renderTimelinePreviewArtifact({
						request: normalizedRequest,
						cacheKey,
					}),
			});
	return {
		presetId: transition.id,
		packageHash: transition.metadataMd5,
		previewUrl: getJianyingTransitionPreviewUrl({ cacheKey }),
		duration,
		posterTime: duration / 2,
		cached: artifact.cached,
	};
}

export const jianyingTimelinePreviewCacheTestUtils = {
	buildCacheKey,
	buildSourceFilter,
	requireEvenDimension,
	validateSource,
};
