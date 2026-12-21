// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderJianyingTimelineTransitions } from "../jianying-transition/render";
import { MOVE_LEFT } from "../native-pipeline/transitions/independent-presets";
import { renderIndependentTransition } from "../native-pipeline/transitions/independent-render";
import { prepareIndependentRuntime } from "../native-pipeline/transitions/independent-runtime";
import {
	streamIndependentVideo,
	type VideoPipe,
} from "../native-pipeline/transitions/independent-stream";
import { decodeInput } from "../native-pipeline/transitions/transition-media";

vi.mock("electron", () => ({
	app: { getPath: () => tmpdir(), isPackaged: false },
}));

const tools = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`${process.platform}-${process.arch}`
);
const ffmpegPath = path.join(tools, "ffmpeg");
const settings = { ffmpegPath, width: 160, height: 90, fps: 24 };
const supported =
	process.platform !== "win32" &&
	existsSync(ffmpegPath) &&
	existsSync(path.join(tools, "ffprobe"));

describe.skipIf(!supported)("Independent transition pipe lifecycle", () => {
	let root: string;
	let inputPath: string;

	beforeAll(async () => {
		// Keep the cold C++ build outside the simultaneous decoder deadlines.
		root = mkdtempSync(path.join(tmpdir(), "qcut-pipe-tests-"));
		await prepareIndependentRuntime();
		inputPath = path.join(root, "clip.mp4");
		execFileSync(ffmpegPath, [
			"-v",
			"error",
			"-f",
			"lavfi",
			"-i",
			"testsrc2=s=160x90:d=2:r=24",
			"-f",
			"lavfi",
			"-i",
			"sine=duration=2",
			"-c:v",
			"libx264",
			"-c:a",
			"aac",
			inputPath,
		]);
	}, 180_000);
	afterAll(() => {
		if (root) rmSync(root, { recursive: true, force: true });
	});

	function expectProtected({ outputPath }: { outputPath: string }) {
		expect(readFileSync(outputPath, "utf8")).toBe("previous");
		expect(
			readdirSync(root).filter((file) => file.startsWith(".qcut-publish-"))
		).toEqual([]);
	}

	it("drains simultaneous clip pairs without adding frames at decoder EOF", async () => {
		const results = await Promise.all(
			[24, 30].map((fps) =>
				renderIndependentTransition({
					request: {
						inputA: inputPath,
						inputB: inputPath,
						outputPath: path.join(root, `pair-${fps}.mp4`),
						duration: 1,
						fps,
						width: 180,
						height: 320,
					},
					signal: AbortSignal.timeout(20000),
					onProgress: () => {},
				})
			)
		);
		expect(results.map(({ frameCount }) => frameCount)).toEqual([96, 120]);
		expect(results.every(({ streaming }) => streaming)).toBe(true);
	}, 30000);

	it.each([
		"render",
		"encode",
	])("cancels during %s, preserves the destination and retries", async (phase) => {
		const outputPath = path.join(root, `${phase}.mp4`);
		writeFileSync(outputPath, "previous");
		const request = {
			inputA: inputPath,
			inputB: inputPath,
			outputPath,
			overwrite: true,
			fps: settings.fps,
		};
		const controller = new AbortController();
		await expect(
			renderIndependentTransition({
				request,
				signal: controller.signal,
				onProgress: ({ stage }) => {
					if (stage === phase) controller.abort(new Error("cut cancelled"));
				},
			})
		).rejects.toThrow("cut cancelled");
		expectProtected({ outputPath });
		const result = await renderIndependentTransition({
			request,
			onProgress: () => {},
		});
		expect(result).toMatchObject({
			frameCount: 96,
			streaming: true,
			spillBytes: 0,
		});
	}, 30000);

	it("rejects a late invalid window without publishing the already encoded prefix", async () => {
		const outputPath = path.join(root, "short.mp4");
		writeFileSync(outputPath, "previous");
		const cut = { presetId: MOVE_LEFT.nativeId, duration: 0.5 };
		await expect(
			renderJianyingTimelineTransitions({
				request: {
					inputPath,
					outputPath,
					overwrite: true,
					fps: settings.fps,
					transitions: [
						{ ...cut, cutTime: 0.5 },
						{ ...cut, cutTime: 1.95 },
					],
				},
			})
		).rejects.toThrow(/fit both clips/);
		expectProtected({ outputPath });
	}, 30000);

	it("cancels the timeline after the first cut and recovers with the audio stream intact", async () => {
		const outputPath = path.join(root, "timeline.mp4");
		writeFileSync(outputPath, "previous");
		const request = {
			inputPath,
			outputPath,
			overwrite: true,
			fps: settings.fps,
			transitions: [0.5, 1].map((cutTime) => ({
				presetId: MOVE_LEFT.nativeId,
				duration: 0.75,
				cutTime,
			})),
		};
		const controller = new AbortController();
		await expect(
			renderJianyingTimelineTransitions({
				request,
				signal: controller.signal,
				onProgress: ({ stage }) => {
					if (stage === "render")
						controller.abort(new Error("timeline cancelled"));
				},
			})
		).rejects.toThrow("timeline cancelled");
		expectProtected({ outputPath });
		const result = await renderJianyingTimelineTransitions({ request });
		expect(result).toMatchObject({ frameCount: 48, transitionCount: 2 });
		const audio = ({ file }: { file: string }) =>
			execFileSync(ffmpegPath, [
				"-v",
				"error",
				"-i",
				file,
				"-map",
				"0:a",
				"-c:a",
				"copy",
				"-f",
				"adts",
				"-",
			]);
		expect(audio({ file: outputPath }).equals(audio({ file: inputPath }))).toBe(
			true
		);
	}, 30000);

	it.each([
		"true",
		"false",
	])("reaps waiting FFmpeg processes if the host exits early (%s)", async (name) => {
		const outputPath = path.join(root, `${name}.mp4`);
		const pipes: string[] = [];
		const decode = (pipe: VideoPipe) => {
			pipes.push(pipe.outputPath);
			return decodeInput({ ...settings, ...pipe, strict: true, inputPath });
		};
		const signal = AbortSignal.timeout(10000);
		await expect(
			streamIndependentVideo({
				...settings,
				outputPath,
				signal,
				binary: `/usr/bin/${name}`,
				source: {
					kind: "pair",
					preset: MOVE_LEFT,
					frames: 12,
					inputA: decode,
					inputB: decode,
				},
			})
		).rejects.toThrow(name === "true" ? /completion report/ : /false failed/);
		expect(signal.aborted).toBe(false);
		expect(pipes).toHaveLength(2);
		for (const pipe of pipes)
			expect(existsSync(path.dirname(pipe))).toBe(false);
	}, 15000);
});
