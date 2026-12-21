import type { JianyingTransitionProgress } from "../../jianying-transition/render.js";
import type { IndependentPreset } from "./independent-presets.js";
import { prepareIndependentRuntime } from "./independent-runtime.js";
import {
	publishTransition,
	streamIndependentVideo,
} from "./independent-stream.js";
import { decodeInput, requirePositiveNumber } from "./transition-media.js";

export function timelineWindow({
	cutTime,
	duration,
	fps,
	frameCount = Number.MAX_SAFE_INTEGER,
}: {
	cutTime: number;
	duration: number;
	fps: number;
	frameCount?: number;
}) {
	requirePositiveNumber({ value: duration, label: "Duration", maximum: 5 });
	requirePositiveNumber({
		value: cutTime,
		label: "Cut time",
		maximum: frameCount / fps,
	});
	const frames = Math.round(duration * fps);
	const cutFrame = Math.round(cutTime * fps);
	if (frames < 2 || cutFrame < Math.floor(frames / 2))
		throw new Error(
			`Transition does not fit the timeline at frame ${cutFrame}.`
		);
	return { cutFrame, frames, duration };
}

export async function renderIndependentTimeline({
	inputPath,
	outputPath,
	width,
	height,
	fps,
	overwrite,
	ffmpegPath,
	cuts,
	onProgress,
	signal,
}: {
	inputPath: string;
	outputPath: string;
	width: number;
	height: number;
	fps: number;
	overwrite: boolean;
	ffmpegPath: string;
	cuts: { preset: IndependentPreset; cutFrame: number; frames: number }[];
	onProgress: JianyingTransitionProgress;
	signal?: AbortSignal;
}) {
	const { binary } = await prepareIndependentRuntime({ signal });
	const settings = { width, height, fps, ffmpegPath };
	onProgress({ stage: "decode", percent: 15, message: "解码 QCut 合成视频" });
	const { frameCount } = await publishTransition({
		outputPath,
		overwrite,
		signal,
		render: (encoded) =>
			streamIndependentVideo({
				...settings,
				binary,
				outputPath: encoded,
				signal,
				source: {
					kind: "timeline",
					input: (pipe) =>
						decodeInput({ ...settings, ...pipe, inputPath, strict: true }),
					audioInputPath: inputPath,
					cuts,
				},
				onCut: (index) =>
					onProgress({
						stage: "render",
						percent: 25 + Math.round((index / cuts.length) * 55),
						message: `QCut C++ · ${cuts[index].preset.localizedName}`,
					}),
				onEncode: () =>
					onProgress({
						stage: "encode",
						percent: 85,
						message: "完成 QCut 转场编码",
					}),
			}),
	});
	onProgress({ stage: "complete", percent: 100, message: "转场渲染完成" });
	return {
		outputPath,
		fps,
		width,
		height,
		frameCount,
		transitionCount: cuts.length,
	};
}
