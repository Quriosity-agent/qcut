import { bindTimelineCamera } from "../native-pipeline/transitions/camera-layout.js";
import { constants, createReadStream, createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import {
	resolveJianyingTransition,
	type JianyingTimelineRenderRequest,
	type JianyingTimelineRenderResult,
	type JianyingTimelineTransitionSpec,
	type JianyingTransitionDefinition,
	type JianyingTransitionRenderRequest,
	type JianyingTransitionRenderResult,
} from "./jianying-transition-contract.js";
import { jianyingModelDirectory } from "../jianying-effect/model-directory.js";
import {
	INDEPENDENT_CATALOG,
	MEDIA_CATALOG,
} from "../native-pipeline/transitions/independent-catalog.js";
import { resolveIndependentTimelinePreset } from "../native-pipeline/transitions/independent-presets.js";
import {
	renderIndependentTimeline,
	timelineWindow,
} from "../native-pipeline/transitions/independent-timeline.js";
import { renderIndependentWindow } from "../native-pipeline/transitions/independent-window.js";
import { renderIndependentTransition } from "../native-pipeline/transitions/independent-render.js";
import { getFFmpegPath } from "../ffmpeg/paths.js";
import {
	inspectJianyingTransitionRuntime,
	type JianyingRuntimeInspection,
} from "./runtime-discovery.js";
import {
	findIntentionalRawBlackFrameRun,
	photoFlipBlackRun,
	findFirstInvalidRawFrame,
	rawFrameHasVisibleColor,
	repairIsolatedRawOutputFrame,
	repairIsolatedRawTransitionBoundary,
	type RawTransitionFrameIssue,
} from "./raw-video-validation.js";
import {
	countRawFrames,
	decodeInput,
	encodeOutput,
	evenDimension,
	probeDimensions,
	requirePositiveNumber,
	runProcess,
} from "../native-pipeline/transitions/transition-media.js";

const MAX_RAW_TRANSITION_RENDER_ATTEMPTS = 5;
const windowSlide = INDEPENDENT_CATALOG.find(({ id }) => id === "window-slide");
const cameraFlash = MEDIA_CATALOG.find(({ id }) => id === "seq-camera-flash");
const photoFlip = INDEPENDENT_CATALOG.find(
	({ id }) => id === "camera-photo-flip"
);

function requireLocalTransitionSegment({
	transition,
}: {
	transition: JianyingTransitionDefinition;
}): void {
	if (transition.runtimeKind === "transition-segment") return;
	throw new Error(
		`“${transition.localizedName}”是 AI 首尾帧生成效果，不能通过本机双输入转场桥渲染。`
	);
}

export type JianyingTransitionProgress = (input: {
	stage: string;
	percent: number;
	message: string;
}) => void;

async function isReadableFile({ filePath }: { filePath: string }) {
	try {
		await access(filePath, constants.R_OK);
		return (await stat(filePath)).isFile();
	} catch {
		return false;
	}
}

export function transitionBridgeEnvironment({
	transition,
}: {
	transition: Pick<JianyingTransitionDefinition, "id" | "metadataMd5">;
}): NodeJS.ProcessEnv {
	// Supplying a finder switches Swing into algorithm mode. Other packages
	// must not inherit an unrelated model directory from the parent process.
	const { JY_MODEL_DIRECTORY: _inherited, ...env } = process.env;
	if (
		cameraFlash &&
		transition.id === cameraFlash.nativeId &&
		transition.metadataMd5 === cameraFlash.packageHash
	) {
		const models = jianyingModelDirectory();
		if (models) env.JY_MODEL_DIRECTORY = models;
	}
	return env;
}

async function renderRawTransition({
	transition,
	inspection,
	packagePath,
	rawInputA,
	rawInputB,
	rawOutput,
	width,
	height,
	fps,
	duration,
}: {
	transition: JianyingTransitionDefinition;
	inspection: JianyingRuntimeInspection;
	packagePath: string;
	rawInputA: string;
	rawInputB: string;
	rawOutput: string;
	width: number;
	height: number;
	fps: number;
	duration: number;
}): Promise<void> {
	if (!inspection.runtimeRootPath || !inspection.bridgePath) {
		throw new Error(inspection.status.message);
	}
	const runtimeFrameworks = path.join(inspection.runtimeRootPath, "Frameworks");
	const appFrameworks = inspection.appBundlePath
		? path.join(inspection.appBundlePath, "Contents", "Frameworks")
		: undefined;
	await runProcess({
		command: inspection.bridgePath,
		args: [inspection.runtimeRootPath, "transition-video"],
		env: {
			...transitionBridgeEnvironment({ transition }),
			DYLD_LIBRARY_PATH: [
				runtimeFrameworks,
				appFrameworks,
				process.env.DYLD_LIBRARY_PATH,
			]
				.filter(Boolean)
				.join(":"),
			JY_TRANSITION_PACKAGE: packagePath,
			JY_RAW_INPUT_A: rawInputA,
			JY_RAW_INPUT_B: rawInputB,
			JY_RAW_OUTPUT: rawOutput,
			JY_VIDEO_WIDTH: String(width),
			JY_VIDEO_HEIGHT: String(height),
			JY_VIDEO_FPS: String(fps),
			JY_TRANSITION_DURATION: String(duration),
			JY_TRANSITION_HOLD_EXACT_ENDPOINTS: "1",
		},
	});
}

async function renderValidatedRawTransition({
	transition,
	inspection,
	packagePath,
	rawInputA,
	rawInputB,
	rawOutput,
	width,
	height,
	fps,
	duration,
	inputAFrameCount,
	expectedFrameCount,
	onRetry = () => undefined,
}: {
	transition: JianyingTransitionDefinition;
	inspection: JianyingRuntimeInspection;
	packagePath: string;
	rawInputA: string;
	rawInputB: string;
	rawOutput: string;
	width: number;
	height: number;
	fps: number;
	duration: number;
	inputAFrameCount: number;
	expectedFrameCount: number;
	onRetry?: (input: { attempt: number; frame: number }) => void;
}): Promise<number> {
	const transitionFrameCount = Math.round(duration * fps);
	const transitionStartFrame =
		inputAFrameCount - Math.floor(transitionFrameCount / 2);
	const frameBytes = width * height * 4;
	const framesBeforeCut = Math.floor(transitionFrameCount / 2);
	const opaqueBlackRun =
		photoFlip &&
		transition.id === photoFlip.nativeId &&
		transition.metadataMd5 === photoFlip.packageHash
			? photoFlipBlackRun({
					cutFrame: inputAFrameCount,
					frameCount: transitionFrameCount,
				})
			: undefined;
	const inputBFrameCount = expectedFrameCount - inputAFrameCount;
	await repairIsolatedRawTransitionBoundary({
		rawInputA,
		rawInputB,
		frameBytes,
		inputAFrameCount,
		inputBFrameCount,
	});

	const isUnexpectedEmptyFrame = async ({
		frame,
	}: {
		frame: number;
	}): Promise<boolean> => {
		const transitionFrame = frame - transitionStartFrame;
		const inputAFrame =
			transitionFrame < framesBeforeCut
				? transitionStartFrame + transitionFrame
				: inputAFrameCount - 1;
		const inputBFrame =
			transitionFrame > framesBeforeCut ? transitionFrame - framesBeforeCut : 0;
		const [inputAHasColor, inputBHasColor] = await Promise.all([
			rawFrameHasVisibleColor({
				rawPath: rawInputA,
				frameBytes,
				frame: inputAFrame,
			}),
			rawFrameHasVisibleColor({
				rawPath: rawInputB,
				frameBytes,
				frame: inputBFrame,
			}),
		]);
		return inputAHasColor && inputBHasColor;
	};
	const findFirstUnexpectedFrame = async ({
		startFrame,
		endFrame,
	}: {
		startFrame: number;
		endFrame: number;
	}): Promise<RawTransitionFrameIssue | null> => {
		if (startFrame >= endFrame) return null;
		const issue = await findFirstInvalidRawFrame({
			rawPath: rawOutput,
			frameBytes,
			startFrame,
			frameCount: endFrame - startFrame,
			opaqueBlackRun,
			// Both Window Slide cards are outside the canvas at the cut.
			transparentFrame:
				windowSlide &&
				transition.id === windowSlide.nativeId &&
				transition.metadataMd5 === windowSlide.packageHash &&
				transitionFrameCount >= 3
					? inputAFrameCount
					: undefined,
		});
		if (issue === null) return null;
		if (await isUnexpectedEmptyFrame({ frame: issue.frame })) {
			const intentionalBlackRun = await findIntentionalRawBlackFrameRun({
				rawPath: rawOutput,
				frameBytes,
				firstEmptyFrame: issue.frame,
				windowStartFrame: transitionStartFrame,
				windowEndFrame: transitionStartFrame + transitionFrameCount,
			});
			if (intentionalBlackRun === null) return issue;
			return findFirstUnexpectedFrame({
				startFrame: intentionalBlackRun.endFrameExclusive,
				endFrame,
			});
		}
		return findFirstUnexpectedFrame({
			startFrame: issue.frame + 1,
			endFrame,
		});
	};

	const renderAttempt = async ({
		attempt,
	}: {
		attempt: number;
	}): Promise<number> => {
		await renderRawTransition({
			transition,
			inspection,
			packagePath,
			rawInputA,
			rawInputB,
			rawOutput,
			width,
			height,
			fps,
			duration,
		});
		const renderedFrameCount = await countRawFrames({
			rawPath: rawOutput,
			width,
			height,
		});
		if (renderedFrameCount !== expectedFrameCount) {
			throw new Error("Jianying transition changed the video length.");
		}
		const issue = await findFirstUnexpectedFrame({
			startFrame: transitionStartFrame,
			endFrame: transitionStartFrame + transitionFrameCount,
		});
		if (issue === null) return renderedFrameCount;
		if (attempt >= MAX_RAW_TRANSITION_RENDER_ATTEMPTS) {
			const repaired = await repairIsolatedRawOutputFrame({
				rawPath: rawOutput,
				frameBytes,
				frame: issue.frame,
				frameCount: renderedFrameCount,
			});
			if (repaired) return renderedFrameCount;
			throw new Error(
				`Jianying runtime returned an ${issue.reason} RGBA frame at ${issue.frame} after ${attempt} attempts.`
			);
		}
		onRetry({ attempt: attempt + 1, frame: issue.frame });
		return renderAttempt({ attempt: attempt + 1 });
	};

	return renderAttempt({ attempt: 1 });
}

async function splitRawVideo({
	inputPath,
	inputFrameCount,
	cutFrame,
	frameBytes,
	outputA,
	outputB,
}: {
	inputPath: string;
	inputFrameCount: number;
	cutFrame: number;
	frameBytes: number;
	outputA: string;
	outputB: string;
}): Promise<void> {
	if (cutFrame <= 0 || cutFrame >= inputFrameCount) {
		throw new Error(
			`Transition cut frame ${cutFrame} is outside the rendered video.`
		);
	}
	const splitByte = cutFrame * frameBytes;
	await Promise.all([
		pipeline(
			createReadStream(inputPath, { start: 0, end: splitByte - 1 }),
			createWriteStream(outputA)
		),
		pipeline(
			createReadStream(inputPath, { start: splitByte }),
			createWriteStream(outputB)
		),
	]);
}

function planCut(spec: JianyingTimelineTransitionSpec) {
	const transition = resolveJianyingTransition({ value: spec.presetId });
	if (!transition)
		throw new Error(`Unknown Jianying transition: ${spec.presetId}`);
	requireLocalTransitionSegment({ transition });
	if (
		spec.packageHash !== undefined &&
		spec.packageHash !== transition.metadataMd5
	) {
		throw new Error(
			`Jianying transition package identity changed: ${spec.presetId}`
		);
	}
	const preset = resolveIndependentTimelinePreset({
		presetId: transition.id,
		packageHash: transition.metadataMd5,
	});
	return {
		spec,
		transition,
		preset: bindTimelineCamera({ preset, settings: spec }),
	};
}

async function applyTimelineTransition({
	cuts,
	index,
	currentRawPath,
	temporaryDirectory,
	inspection,
	frameCount,
	frameBytes,
	width,
	height,
	fps,
	onProgress,
	signal,
}: {
	cuts: ReturnType<typeof planCut>[];
	index: number;
	currentRawPath: string;
	temporaryDirectory: string;
	inspection?: JianyingRuntimeInspection;
	frameCount: number;
	frameBytes: number;
	width: number;
	height: number;
	fps: number;
	onProgress: JianyingTransitionProgress;
	signal?: AbortSignal;
}): Promise<string> {
	signal?.throwIfAborted();
	const cut = cuts[index];
	if (!cut) return currentRawPath;
	const { spec, transition, preset } = cut;
	function next({ file }: { file: string }) {
		return applyTimelineTransition({
			cuts,
			index: index + 1,
			currentRawPath: file,
			temporaryDirectory,
			inspection,
			frameCount,
			frameBytes,
			width,
			height,
			fps,
			onProgress,
			signal,
		});
	}
	const { duration, cutFrame, frames } = timelineWindow({
		duration: spec.duration ?? transition.defaultDuration,
		cutTime: spec.cutTime,
		fps,
		frameCount,
	});
	const percent = 25 + Math.round((index / cuts.length) * 55);
	if (preset) {
		onProgress({
			stage: "render",
			percent,
			message: `QCut C++ · ${preset.localizedName}`,
		});
		await renderIndependentWindow({
			preset,
			workingCopy: currentRawPath,
			width,
			height,
			cutFrame,
			frames,
			frameCount,
			signal,
		});
		return next({ file: currentRawPath });
	}
	const packagePath = inspection?.packagePaths.get(transition.id);
	if (!inspection || !packagePath)
		throw new Error(`本机尚未缓存剪映转场“${transition.localizedName}”。`);
	const rawInputA = path.join(temporaryDirectory, `timeline-${index}-a.rgba`);
	const rawInputB = path.join(temporaryDirectory, `timeline-${index}-b.rgba`);
	const rawOutput = path.join(temporaryDirectory, `timeline-${index}-out.rgba`);
	await splitRawVideo({
		inputPath: currentRawPath,
		inputFrameCount: frameCount,
		cutFrame,
		frameBytes,
		outputA: rawInputA,
		outputB: rawInputB,
	});

	onProgress({
		stage: "render",
		percent,
		message: `调用剪映本机引擎渲染${transition.localizedName}`,
	});
	try {
		await renderValidatedRawTransition({
			transition,
			inspection,
			packagePath,
			rawInputA,
			rawInputB,
			rawOutput,
			width,
			height,
			fps,
			duration,
			inputAFrameCount: cutFrame,
			expectedFrameCount: frameCount,
			onRetry: ({ attempt }) => {
				onProgress({
					stage: "render",
					percent,
					message: `检测到未完成帧，正在第 ${attempt} 次渲染${transition.localizedName}`,
				});
			},
		});
	} finally {
		await Promise.all([
			rm(rawInputA, { force: true }),
			rm(rawInputB, { force: true }),
		]);
	}
	await rm(currentRawPath, { force: true });
	return next({ file: rawOutput });
}

export async function renderDesktopTransition({
	request,
}: {
	request: JianyingTransitionRenderRequest;
}): Promise<JianyingTransitionRenderResult> {
	const { transition, preset } = planCut({
		presetId: request.presetId,
		cutTime: 0,
	});
	if (!preset) return renderJianyingTransition({ request });
	const result = await renderIndependentTransition({
		request: { ...request, presetId: preset.id },
		onProgress: () => undefined,
	});
	return { ...result, presetId: transition.id };
}

export async function renderJianyingTransition({
	request,
	onProgress = () => undefined,
}: {
	request: JianyingTransitionRenderRequest;
	onProgress?: JianyingTransitionProgress;
}): Promise<JianyingTransitionRenderResult> {
	const transition = resolveJianyingTransition({ value: request.presetId });
	if (!transition)
		throw new Error(`Unknown Jianying transition: ${request.presetId}`);
	requireLocalTransitionSegment({ transition });
	if (!(await isReadableFile({ filePath: request.inputA }))) {
		throw new Error(`Input A is not readable: ${request.inputA}`);
	}
	if (!(await isReadableFile({ filePath: request.inputB }))) {
		throw new Error(`Input B is not readable: ${request.inputB}`);
	}

	const outputPath = path.resolve(request.outputPath);
	const inputPaths = [
		path.resolve(request.inputA),
		path.resolve(request.inputB),
	];
	if (inputPaths.includes(outputPath)) {
		throw new Error("Output must not overwrite either input video.");
	}
	if (!request.overwrite && (await isReadableFile({ filePath: outputPath }))) {
		throw new Error(`Output already exists: ${outputPath}`);
	}

	onProgress({ stage: "inspect", percent: 5, message: "检查本机剪映运行时" });
	const inspection = await inspectJianyingTransitionRuntime();
	if (!inspection.runtimeRootPath) throw new Error(inspection.status.message);
	if (!inspection.bridgePath) throw new Error(inspection.status.message);
	const packagePath = inspection.packagePaths.get(transition.id);
	if (!packagePath) {
		throw new Error(`本机尚未缓存剪映转场“${transition.localizedName}”。`);
	}

	const sourceDimensions = await probeDimensions({ inputPath: request.inputA });
	const width = evenDimension({
		value: requirePositiveNumber({
			value: request.width ?? sourceDimensions.width,
			label: "Width",
			maximum: 16_384,
		}),
	});
	const height = evenDimension({
		value: requirePositiveNumber({
			value: request.height ?? sourceDimensions.height,
			label: "Height",
			maximum: 16_384,
		}),
	});
	const fps = requirePositiveNumber({
		value: request.fps ?? 30,
		label: "FPS",
		maximum: 240,
	});
	const duration = requirePositiveNumber({
		value: request.duration ?? transition.defaultDuration,
		label: "Duration",
		maximum: 5,
	});

	await mkdir(path.dirname(outputPath), { recursive: true });
	const temporaryDirectory = await mkdtemp(
		path.join(os.tmpdir(), "qcut-jianying-transition-")
	);
	const rawInputA = path.join(temporaryDirectory, "input-a.rgba");
	const rawInputB = path.join(temporaryDirectory, "input-b.rgba");
	const rawOutput = path.join(temporaryDirectory, "output.rgba");
	const ffmpegPath = getFFmpegPath();

	try {
		onProgress({ stage: "decode", percent: 15, message: "解码第一个视频" });
		await decodeInput({
			ffmpegPath,
			inputPath: request.inputA,
			outputPath: rawInputA,
			width,
			height,
			fps,
		});
		onProgress({ stage: "decode", percent: 35, message: "解码第二个视频" });
		await decodeInput({
			ffmpegPath,
			inputPath: request.inputB,
			outputPath: rawInputB,
			width,
			height,
			fps,
		});

		onProgress({
			stage: "render",
			percent: 55,
			message: `调用剪映本机引擎渲染${transition.localizedName}`,
		});
		const [inputAFrameCount, inputBFrameCount] = await Promise.all([
			countRawFrames({ rawPath: rawInputA, width, height }),
			countRawFrames({ rawPath: rawInputB, width, height }),
		]);
		const frameCount = await renderValidatedRawTransition({
			transition,
			inspection,
			packagePath,
			rawInputA,
			rawInputB,
			rawOutput,
			width,
			height,
			fps,
			duration,
			inputAFrameCount,
			expectedFrameCount: inputAFrameCount + inputBFrameCount,
			onRetry: ({ attempt }) => {
				onProgress({
					stage: "render",
					percent: 60,
					message: `检测到未完成帧，正在第 ${attempt} 次渲染${transition.localizedName}`,
				});
			},
		});
		onProgress({ stage: "encode", percent: 85, message: "编码转场视频" });
		await encodeOutput({
			ffmpegPath,
			rawPath: rawOutput,
			outputPath,
			width,
			height,
			fps,
		});
		if (!(await isReadableFile({ filePath: outputPath }))) {
			throw new Error("Encoded transition output is missing.");
		}
		onProgress({ stage: "complete", percent: 100, message: "转场渲染完成" });
		return {
			outputPath,
			presetId: transition.id,
			duration,
			fps,
			width,
			height,
			frameCount,
		};
	} finally {
		await rm(temporaryDirectory, { recursive: true, force: true });
	}
}

export async function renderJianyingTimelineTransitions({
	request,
	signal,
	onProgress = () => undefined,
}: {
	request: JianyingTimelineRenderRequest;
	signal?: AbortSignal;
	onProgress?: JianyingTransitionProgress;
}): Promise<JianyingTimelineRenderResult> {
	signal?.throwIfAborted();
	if (request.transitions.length === 0) {
		throw new Error("At least one Jianying timeline transition is required.");
	}
	if (request.transitions.length > 64) {
		throw new Error(
			"No more than 64 Jianying timeline transitions are supported."
		);
	}
	if (!(await isReadableFile({ filePath: request.inputPath }))) {
		throw new Error(`Input video is not readable: ${request.inputPath}`);
	}
	const inputPath = path.resolve(request.inputPath);
	const outputPath = path.resolve(request.outputPath);
	if (inputPath === outputPath) {
		throw new Error("Timeline transition output must not overwrite its input.");
	}
	if (!request.overwrite && (await isReadableFile({ filePath: outputPath }))) {
		throw new Error(`Output already exists: ${outputPath}`);
	}

	const cuts = request.transitions
		.map(planCut)
		.sort((a, b) => a.spec.cutTime - b.spec.cutTime);
	const native = cuts.filter(({ preset }) => !preset);
	onProgress({ stage: "inspect", percent: 5, message: "检查转场渲染器" });
	const inspection = native.length
		? await inspectJianyingTransitionRuntime()
		: undefined;
	if (inspection) {
		if (!inspection.runtimeRootPath || !inspection.bridgePath)
			throw new Error(inspection.status.message);
		const unavailable = native.find(
			({ transition }) => !inspection.packagePaths.has(transition.id)
		);
		if (unavailable)
			throw new Error(
				`本机尚未缓存剪映转场“${unavailable.transition.localizedName}”。`
			);
	}

	const sourceDimensions = await probeDimensions({ inputPath, signal });
	const width = evenDimension({
		value: requirePositiveNumber({
			value: request.width ?? sourceDimensions.width,
			label: "Width",
			maximum: 16_384,
		}),
	});
	const height = evenDimension({
		value: requirePositiveNumber({
			value: request.height ?? sourceDimensions.height,
			label: "Height",
			maximum: 16_384,
		}),
	});
	const fps = requirePositiveNumber({
		value: request.fps ?? 30,
		label: "FPS",
		maximum: 240,
	});
	const ffmpegPath = getFFmpegPath();
	if (!native.length && process.platform !== "win32") {
		return renderIndependentTimeline({
			inputPath,
			outputPath,
			width,
			height,
			fps,
			ffmpegPath,
			overwrite: request.overwrite ?? false,
			cuts: cuts.map(({ spec, preset, transition }) => {
				if (!preset) throw new Error("Missing independent transition preset.");
				return {
					preset,
					...timelineWindow({
						cutTime: spec.cutTime,
						duration: spec.duration ?? transition.defaultDuration,
						fps,
					}),
				};
			}),
			signal,
			onProgress,
		});
	}

	await mkdir(path.dirname(outputPath), { recursive: true });
	const temporaryDirectory = await mkdtemp(
		path.join(os.tmpdir(), "qcut-jianying-timeline-")
	);
	const rawInput = path.join(temporaryDirectory, "timeline-input.rgba");

	try {
		onProgress({ stage: "decode", percent: 15, message: "解码 QCut 合成视频" });
		await decodeInput({
			signal,
			strict: true,
			ffmpegPath,
			inputPath,
			outputPath: rawInput,
			width,
			height,
			fps,
		});
		const frameCount = await countRawFrames({
			rawPath: rawInput,
			width,
			height,
		});
		const finalRawPath = await applyTimelineTransition({
			cuts,
			signal,
			index: 0,
			currentRawPath: rawInput,
			temporaryDirectory,
			inspection,
			frameCount,
			frameBytes: width * height * 4,
			width,
			height,
			fps,
			onProgress,
		});
		onProgress({ stage: "encode", percent: 85, message: "编码 QCut 转场成片" });
		await encodeOutput({
			signal,
			ffmpegPath,
			rawPath: finalRawPath,
			outputPath,
			width,
			height,
			fps,
			audioInputPath: inputPath,
		});
		if (!(await isReadableFile({ filePath: outputPath }))) {
			throw new Error("Encoded timeline transition output is missing.");
		}
		onProgress({ stage: "complete", percent: 100, message: "转场渲染完成" });
		return {
			outputPath,
			fps,
			width,
			height,
			frameCount,
			transitionCount: cuts.length,
		};
	} finally {
		await rm(temporaryDirectory, { recursive: true, force: true });
	}
}
