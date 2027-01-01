/**
 * Claude Scene Detection Handler
 * Detects scene/shot boundaries using FFmpeg scene filter (Tier 1)
 * and optionally enriches with AI analysis (Tier 2).
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import { getMediaInfo } from "./claude-media-handler.js";
import { claudeLog } from "../utils/logger.js";
import { sanitizeProjectId } from "../utils/helpers.js";
import { getFFmpegPath } from "../../ffmpeg/utils.js";
import { getDecryptedApiKeys } from "../../api-key-handler.js";
import {
	detectShotsWithOnnxEngine,
	inspectOnnxEngine,
} from "../../jianying-shot-split/onnx-engine.js";
import {
	detectShotsWithJianyingRuntime,
	inspectJianyingShotSplit,
} from "../../jianying-shot-split/runtime.js";
import type { JianyingShotSplitResult } from "../../jianying-shot-split/jianying-shot-split-contract.js";
import {
	SCENE_DETECTION_ENGINE_CHOICES,
	type SceneDetectionEngine,
	type SceneDetectionEngineChoice,
	type SceneEngineAvailability,
	type SceneEngineFallback,
	type SceneEnginesStatus,
} from "../../types/claude-api.js";
import type {
	SceneBoundary,
	SceneDetectionRequest,
	SceneDetectionResult,
} from "../../types/claude-api";

const HANDLER_NAME = "SceneDetect";
const SCENE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes

/**
 * Resolve mediaId to a video file path.
 */
async function resolveVideoForScene(
	projectId: string,
	mediaId: string
): Promise<string> {
	const media = await getMediaInfo(projectId, mediaId);
	if (!media) {
		throw new Error(`Media not found: ${mediaId}`);
	}
	if (media.type !== "video") {
		throw new Error(`Media is not a video (type: ${media.type})`);
	}
	if (!existsSync(media.path)) {
		throw new Error(`Media file missing on disk: ${media.path}`);
	}
	return media.path;
}

/**
 * Tier 1: Detect scene boundaries using FFmpeg's built-in scene filter.
 * Parses showinfo output for timestamps where scene score exceeds threshold.
 */
export function detectScenesWithFFmpeg(
	videoPath: string,
	threshold = 0.3
): Promise<SceneBoundary[]> {
	const ffmpegPath = getFFmpegPath();
	const clampedThreshold = Math.max(0.05, Math.min(0.95, threshold));

	return new Promise((resolve, reject) => {
		const proc = spawn(
			ffmpegPath,
			[
				"-i",
				videoPath,
				"-filter:v",
				`select='gt(scene,${clampedThreshold})',showinfo`,
				"-fps_mode",
				"vfr",
				"-f",
				"null",
				"-",
			],
			{ windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }
		);

		let stderr = "";
		let settled = false;

		const timeout = setTimeout(() => {
			if (!settled) {
				settled = true;
				try {
					proc.kill("SIGTERM");
				} catch {
					/* ignore */
				}
				reject(new Error("Scene detection timed out"));
			}
		}, SCENE_TIMEOUT_MS);

		proc.stderr?.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});

		proc.on("close", (code) => {
			if (settled) return;
			settled = true;
			clearTimeout(timeout);
			if (code !== 0) {
				reject(new Error(`Scene detection failed (FFmpeg code ${code})`));
				return;
			}

			// FFmpeg returns 0 on success; scene filter output goes to stderr
			const scenes = parseShowInfoOutput(stderr);

			// Always add the first frame as scene 0
			if (scenes.length === 0 || scenes[0].timestamp > 0.1) {
				scenes.unshift({ timestamp: 0, confidence: 1.0 });
			}

			resolve(scenes);
		});

		proc.on("error", (err) => {
			if (settled) return;
			settled = true;
			clearTimeout(timeout);
			reject(err);
		});
	});
}

/**
 * Parse FFmpeg showinfo filter output to extract scene timestamps.
 *
 * Lines look like:
 *   [Parsed_showinfo_1 @ ...] n: 42 pts: 84000 pts_time:3.36 ...
 */
export function parseShowInfoOutput(stderr: string): SceneBoundary[] {
	const scenes: SceneBoundary[] = [];
	const lines = stderr.split("\n");

	for (const line of lines) {
		if (!line.includes("showinfo") && !line.includes("pts_time")) continue;

		const ptsTimeMatch = line.match(/pts_time:\s*([0-9.]+)/);
		if (!ptsTimeMatch) continue;

		const timestamp = Number.parseFloat(ptsTimeMatch[1]);
		if (!Number.isFinite(timestamp)) continue;

		scenes.push({
			timestamp: Math.round(timestamp * 1000) / 1000,
			confidence: 0.8, // FFmpeg scene filter doesn't expose exact score
		});
	}

	// Sort by timestamp and deduplicate close timestamps (< 0.5s apart)
	scenes.sort((a, b) => a.timestamp - b.timestamp);
	const deduped: SceneBoundary[] = [];
	for (const scene of scenes) {
		const prev = deduped[deduped.length - 1];
		if (prev && scene.timestamp - prev.timestamp < 0.5) continue;
		deduped.push(scene);
	}

	return deduped;
}

/**
 * Extract a single frame at a given timestamp for AI analysis.
 */
function extractFrameAtTimestamp(
	videoPath: string,
	timestamp: number,
	outputPath: string
): Promise<void> {
	const ffmpegPath = getFFmpegPath();

	return new Promise((resolve, reject) => {
		const proc = spawn(
			ffmpegPath,
			[
				"-ss",
				String(timestamp),
				"-i",
				videoPath,
				"-vframes",
				"1",
				"-q:v",
				"5",
				"-y",
				outputPath,
			],
			{ windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }
		);

		let settled = false;
		const timer = setTimeout(() => {
			if (!settled) {
				settled = true;
				try {
					proc.kill("SIGTERM");
				} catch {
					/* ignore */
				}
				reject(new Error("Frame extraction timed out"));
			}
		}, 15_000);

		proc.on("close", (code) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (code === 0) resolve();
			else reject(new Error(`Frame extraction failed (code ${code})`));
		});

		proc.on("error", (err) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			reject(err);
		});
	});
}

/**
 * Tier 2: Enrich scene boundaries with AI descriptions using Gemini.
 * Extracts frames at each scene boundary and sends to Gemini for classification.
 */
async function enrichWithAI(
	videoPath: string,
	scenes: SceneBoundary[],
	model = "gemini-2.5-flash"
): Promise<SceneBoundary[]> {
	const keys = await getDecryptedApiKeys();
	const apiKey = keys.geminiApiKey;
	if (!apiKey) {
		claudeLog.warn(HANDLER_NAME, "No Gemini API key; skipping AI enrichment");
		return scenes;
	}

	// Load Gemini SDK
	let GoogleGenerativeAI: any;
	try {
		const module = await import("@google/generative-ai");
		GoogleGenerativeAI = module.GoogleGenerativeAI;
	} catch {
		const { join: pathJoin } = await import("node:path");
		const modulePath = pathJoin(
			process.resourcesPath,
			"node_modules/@google/generative-ai/dist/index.js"
		);
		const module = await import(modulePath);
		GoogleGenerativeAI = module.GoogleGenerativeAI;
	}

	const genAI = new GoogleGenerativeAI(apiKey);
	const geminiModel = genAI.getGenerativeModel({
		model,
		generationConfig: { responseMimeType: "application/json" },
	});

	// Extract frames (max 20 for cost control)
	const scenesToAnalyze = scenes.slice(0, 20);
	const tempDir = join(app.getPath("temp"), "qcut-scene-frames");
	if (!existsSync(tempDir)) {
		mkdirSync(tempDir, { recursive: true });
	}

	const { readFile } = await import("node:fs/promises");

	// Process in batches of 5 for parallelism
	const batchSize = 5;
	for (let i = 0; i < scenesToAnalyze.length; i += batchSize) {
		const batch = scenesToAnalyze.slice(i, i + batchSize);
		await Promise.all(
			batch.map(async (scene) => {
				const framePath = join(
					tempDir,
					`scene-${scene.timestamp.toFixed(3)}.jpg`
				);
				try {
					await extractFrameAtTimestamp(videoPath, scene.timestamp, framePath);
					if (!existsSync(framePath)) return;

					const frameBuffer = await readFile(framePath);
					const frameBase64 = frameBuffer.toString("base64");

					const result = await geminiModel.generateContent([
						`Analyze this video frame. Return JSON: {"description": "brief description", "shotType": "wide|medium|close-up|cutaway|unknown", "transitionType": "cut|dissolve|fade|unknown"}`,
						{ inlineData: { mimeType: "image/jpeg", data: frameBase64 } },
					]);

					const text = result.response.text();
					const parsed = JSON.parse(text);
					scene.description = parsed.description || undefined;
					scene.shotType = parsed.shotType || "unknown";
					scene.transitionType = parsed.transitionType || "cut";
				} catch (err) {
					claudeLog.warn(
						HANDLER_NAME,
						`AI analysis failed for scene at ${scene.timestamp}s:`,
						err
					);
				}
			})
		);
	}

	return scenes;
}

export const INVALID_SCENE_ENGINE_MESSAGE = `Invalid scene detection engine; expected one of ${SCENE_DETECTION_ENGINE_CHOICES.join(", ")}`;

/** Whether each engine can run here, and the one `auto` would pick. */
export async function inspectSceneEngines(): Promise<SceneEnginesStatus> {
	const [jianying, onnx] = await Promise.all([
		inspectJianyingShotSplit(),
		inspectOnnxEngine(),
	]);
	const engines: SceneEngineAvailability[] = [
		{
			engine: "jianying",
			available: jianying.available,
			message: jianying.message,
			route: jianying.route,
		},
		{ engine: "onnx", available: onnx.available, message: onnx.message },
		{
			engine: "ffmpeg",
			available: true,
			message: "FFmpeg scene filter (picture-difference threshold)",
		},
	];
	return {
		engines,
		preferred: engines.find((entry) => entry.available)?.engine ?? null,
	};
}

/**
 * The engine to run for a request: the one named, or for `auto` the first
 * available one in accuracy order, with the skipped ones and their reasons.
 */
async function resolveSceneEngine({
	requested,
}: {
	requested: SceneDetectionEngineChoice;
}): Promise<{
	engine: SceneDetectionEngine;
	fallbacks: SceneEngineFallback[];
}> {
	if (requested !== "auto") return { engine: requested, fallbacks: [] };
	// Probe in accuracy order and stop at the first engine that can run: the
	// ONNX check starts a Python process, so it only runs when the bridge
	// cannot. FFmpeg is always available.
	const fallbacks: SceneEngineFallback[] = [];
	const jianying = await inspectJianyingShotSplit();
	if (jianying.available) return { engine: "jianying", fallbacks };
	fallbacks.push({ engine: "jianying", reason: jianying.message });
	const onnx = await inspectOnnxEngine();
	if (onnx.available) return { engine: "onnx", fallbacks };
	fallbacks.push({ engine: "onnx", reason: onnx.message });
	return { engine: "ffmpeg", fallbacks };
}

/** Scene boundaries from a shot-split model result, after checking its shape. */
function scenesFromShotSplitResult({
	result,
	engine,
}: {
	result: JianyingShotSplitResult;
	engine: SceneDetectionEngine;
}): { scenes: SceneBoundary[]; route: string; durationSeconds: number } {
	if (
		!Number.isFinite(result.durationSeconds) ||
		result.durationSeconds <= 0 ||
		result.cutFrames.length !== result.cutPoints.length ||
		result.cutPoints.some(
			(timestamp, index) =>
				!Number.isFinite(timestamp) ||
				timestamp <= 0 ||
				timestamp >= result.durationSeconds ||
				(index > 0 && timestamp <= result.cutPoints[index - 1])
		)
	) {
		throw new Error(`Invalid result from the ${engine} scene engine`);
	}
	// The native bridge reports no per-cut probability: its cuts are the
	// model's decisions, so they count as certain.
	const scores = new Map(result.scores ?? []);
	return {
		scenes: [
			{ timestamp: 0, confidence: 1 },
			...result.cutPoints.map((timestamp, index) => ({
				timestamp,
				confidence: result.scores
					? (scores.get(result.cutFrames[index]) ?? 0)
					: 1,
			})),
		],
		route: result.route,
		durationSeconds: result.durationSeconds,
	};
}

/**
 * Main scene detection function exposed to HTTP server.
 */
export async function detectScenes(
	projectId: string,
	request: SceneDetectionRequest
): Promise<SceneDetectionResult> {
	const requested: SceneDetectionEngineChoice =
		request.engine === undefined ? "auto" : request.engine;
	if (
		!SCENE_DETECTION_ENGINE_CHOICES.some((candidate) => candidate === requested)
	) {
		throw new Error(INVALID_SCENE_ENGINE_MESSAGE);
	}
	if (
		request.aiAnalysis !== undefined &&
		typeof request.aiAnalysis !== "boolean"
	) {
		throw new Error("aiAnalysis must be a boolean");
	}
	if (
		request.threshold !== undefined &&
		requested !== "ffmpeg" &&
		requested !== "auto"
	) {
		throw new Error("threshold is only supported by the FFmpeg scene engine");
	}
	const safeProjectId = sanitizeProjectId(projectId);

	claudeLog.info(
		HANDLER_NAME,
		`Scene detection: project=${safeProjectId}, media=${request.mediaId}`
	);

	// 1. Resolve video path
	const videoPath = await resolveVideoForScene(safeProjectId, request.mediaId);
	const { engine, fallbacks } = await resolveSceneEngine({ requested });

	let scenes: SceneBoundary[];
	let route: string | undefined;
	let durationSeconds: number | undefined;
	if (engine === "jianying") {
		const result = await detectShotsWithJianyingRuntime({
			request: { sourcePath: videoPath },
		});
		if (result.engine !== "bridge") {
			throw new Error("Invalid result from the jianying scene engine");
		}
		({ scenes, route, durationSeconds } = scenesFromShotSplitResult({
			result,
			engine,
		}));
	} else if (engine === "onnx") {
		const result = await detectShotsWithOnnxEngine({
			request: { sourcePath: videoPath },
		});
		if (result.engine !== "onnx") {
			throw new Error("Invalid result from the ONNX scene engine");
		}
		({ scenes, route, durationSeconds } = scenesFromShotSplitResult({
			result,
			engine,
		}));
	} else {
		scenes = await detectScenesWithFFmpeg(videoPath, request.threshold ?? 0.3);
	}
	claudeLog.info(
		HANDLER_NAME,
		`${engine} detected ${scenes.length} scene boundaries`
	);

	// 3. Tier 2: Optional AI analysis
	if (request.aiAnalysis === true) {
		scenes = await enrichWithAI(videoPath, scenes, request.model);
	}

	// 4. Compute statistics
	const totalScenes = scenes.length;
	let averageShotDuration = 0;
	if (durationSeconds !== undefined && totalScenes > 0) {
		averageShotDuration = Math.round((durationSeconds / totalScenes) * 10) / 10;
	} else if (totalScenes > 1) {
		const totalDuration =
			scenes[totalScenes - 1].timestamp - scenes[0].timestamp;
		averageShotDuration =
			Math.round((totalDuration / (totalScenes - 1)) * 10) / 10;
	}

	// `auto` may land on a model engine; a threshold given for FFmpeg is then
	// ignored, which the caller should hear rather than guess.
	const warnings =
		request.threshold !== undefined && engine !== "ffmpeg"
			? [
					`threshold ${request.threshold} ignored: the ${engine} engine has no threshold`,
				]
			: [];
	return {
		engine,
		...(requested !== engine ? { requestedEngine: requested } : {}),
		...(fallbacks.length > 0 ? { fallbacks } : {}),
		...(warnings.length > 0 ? { warnings } : {}),
		route,
		durationSeconds,
		scenes,
		totalScenes,
		averageShotDuration,
	};
}

// CommonJS export for compatibility
module.exports = {
	detectScenes,
	detectScenesWithFFmpeg,
	parseShowInfoOutput,
	inspectSceneEngines,
};
