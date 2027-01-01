import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	onTestFinished,
	vi,
} from "vitest";
import {
	clearExportJobsForTests,
	getExportJobStatus,
	startExportJob,
} from "../claude/handlers/claude-export-handler";
import { collectVideoTransitions } from "../claude/handlers/claude-export-handler/export-engine";
import { renderJianyingTimelineTransitions } from "../jianying-transition/render";
import { inspectJianyingTransitionRuntime } from "../jianying-transition/runtime-discovery";
import {
	MOVE_LEFT,
	PAGE_TURN,
	INDEPENDENT_TRANSITIONS,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets";
import { prepareIndependentRuntime } from "../native-pipeline/transitions/independent-runtime";
import type {
	ClaudeTimeline,
	ClaudeTransition,
	ClaudeMediaTimingProperties,
} from "../types/claude-api";

vi.mock("electron", () => ({
	app: { getPath: () => tmpdir(), isPackaged: false },
	ipcMain: { handle: vi.fn(), on: vi.fn() },
}));
vi.mock("electron-log", () => ({
	default: {
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		debug: vi.fn(),
		log: vi.fn(),
	},
}));
vi.mock("../jianying-transition/runtime-discovery", () => ({
	inspectJianyingTransitionRuntime: vi.fn(async () => {
		throw new Error("Private transition runtime disabled");
	}),
}));
vi.mock("../jianying-transition/render", async (original) => {
	const actual =
		await original<typeof import("../jianying-transition/render")>();
	return {
		...actual,
		renderJianyingTimelineTransitions: vi.fn(
			actual.renderJianyingTimelineTransitions
		),
	};
});

const width = 320;
const height = 180;
const fps = 24;
const bin = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`${process.platform}-${process.arch}`
);
const ffmpeg = path.join(bin, "ffmpeg");
const local = {
	engine: "jianying-local",
	presetId: MOVE_LEFT.nativeId,
	packageHash: MOVE_LEFT.packageHash,
	type: "push",
	duration: 0.5,
} as const;
const lab = {
	engine: "qcut",
	presetId: "lab-quint-move-left",
	type: "push",
	easing: "easeInOutQuint",
	direction: "right",
	duration: 13 / fps,
} as const;
const traverse = {
	...local,
	presetId: "jianying-local-traverse-3",
	packageHash: "6d6fa95fe1414d4b4a45db9ddec0ee9b",
	type: "zoom-in-blur",
};

function project({
	cuts,
}: {
	cuts: Omit<ClaudeTransition, "fromElementId" | "toElementId">[];
}) {
	const ids = Array.from(
		{ length: cuts.length + 1 },
		(_, index) => `clip-${index}`
	);
	const trackId = "video";
	const timeline: ClaudeTimeline = {
		name: "Transition routing",
		width,
		height,
		fps,
		duration: ids.length,
		tracks: [
			{
				id: trackId,
				index: 0,
				type: "media",
				name: "Main",
				elements: ids.map((id, index) => ({
					id,
					trackIndex: 0,
					startTime: index,
					endTime: index + 1,
					duration: 1,
					type: "media",
					sourceId: id,
				})),
				transitions: cuts.map((cut, index) => ({
					...cut,
					fromElementId: ids[index],
					toElementId: ids[index + 1],
				})),
			},
		],
	};
	const segments = ids.map((id, index) => ({
		trackId,
		trackOrder: 0,
		elementOrder: index,
		elementId: id,
		sourceId: id,
		sourcePath: `${id}.mp4`,
		fitMode: "contain" as const,
		trimStart: 0,
		startTime: index,
		duration: 1,
	}));
	return { timeline, segments };
}

function run({ args }: { args: string[] }) {
	const result = spawnSync(
		ffmpeg,
		["-v", "error", "-nostdin", "-xerror", ...args],
		{
			timeout: 30000,
			maxBuffer: 32 * 1024 * 1024,
		}
	);
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(result.stderr.toString());
	return result.stdout;
}

afterEach(() => {
	clearExportJobsForTests();
	vi.clearAllMocks();
});

describe("Native editor export transition routing", () => {
	it("validates recorded flash draws against the export window and clock", () => {
		const preset = INDEPENDENT_TRANSITIONS.find(
			({ id }) => id === "camera-flash-fall"
		);
		if (!preset) throw new Error("Missing flash preset");
		const cameraLayout = {
			tweenClock: "2:2,3:350",
			layoutDraws: Array.from({ length: 47 }, () => 0.25),
		};
		const input = project({
			cuts: [
				{
					...local,
					presetId: preset.nativeId,
					packageHash: preset.packageHash,
					cameraLayout,
				},
			],
		});
		expect(
			collectVideoTransitions({ ...input, exportFps: 60 })[0].cameraLayout
		).toEqual(cameraLayout);
		expect(() => collectVideoTransitions(input)).toThrow(/draws/);
		cameraLayout.layoutDraws.pop();
		expect(() => collectVideoTransitions({ ...input, exportFps: 60 })).toThrow(
			/expected 47/
		);
	});

	it.each([
		{ timelineFps: 60, exportFps: 30, portable: true },
		{ timelineFps: 30, exportFps: 60, portable: false },
		{ timelineFps: 30, exportFps: undefined, portable: true },
		{ timelineFps: 60, exportFps: undefined, portable: false },
	])("checks slow sources at export FPS ($timelineFps to $exportFps)", ({
		timelineFps,
		exportFps,
		portable,
	}) => {
		const { timeline, segments } = project({
			cuts: [{ ...lab, presetId: "move-left", duration: 1 / 15 }],
		});
		timeline.fps = timelineFps;
		for (const item of timeline.tracks[0].elements) item.playbackRate = 0.5;
		const [cut] = collectVideoTransitions({ timeline, segments, exportFps });
		expect(cut.duration).toBeCloseTo(1 / 15);
		expect(Boolean(cut.portableTimingOnly)).toBe(portable);
	});

	it("keeps the engine and package version of local cuts", () => {
		const cuts = collectVideoTransitions(project({ cuts: [local, traverse] }));
		expect(cuts).toMatchObject([local, traverse]);
	});

	it.each([
		{ cut: { ...local, packageHash: undefined }, error: "identity is missing" },
		{
			cut: { ...local, packageHash: "0".repeat(32) },
			error: "package changed",
		},
		{
			cut: { ...traverse, packageHash: undefined },
			error: "identity is missing",
		},
		{
			cut: { ...traverse, packageHash: "0".repeat(32) },
			error: "package changed",
		},
		{
			cut: { ...traverse, presetId: "jianying-local-unknown" },
			error: "Unsupported local",
		},
		{
			cut: { ...traverse, presetId: "jianying-local-7639308680638270783" },
			error: "Unsupported local",
		},
	])("rejects invalid package identity for $cut.presetId before starting the job", ({
		cut,
		error,
	}) => {
		expect(() => collectVideoTransitions(project({ cuts: [cut] }))).toThrow(
			error
		);
	});
});

async function renderCuts({
	cuts,
	timings = [],
	hdr = false,
}: Parameters<typeof project>[0] & {
	hdr?: boolean;
	timings?: ClaudeMediaTimingProperties[];
}) {
	const directory = mkdtempSync(path.join(tmpdir(), "qcut-editor-cuts-"));
	onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
	const { timeline, segments } = project({ cuts });
	for (const [index, timing] of timings.entries()) {
		Object.assign(timeline.tracks[0].elements[index], timing);
	}
	const colors = ["red", "blue", "lime", "yellow"];
	const mediaFiles = segments.map((segment, index) => {
		const file = path.join(directory, segment.sourcePath);
		run({
			args: [
				"-f",
				"lavfi",
				"-i",
				`color=${colors[index]}:s=${width}x${height}:r=${fps}:d=1`,
				"-f",
				"lavfi",
				"-i",
				"sine=d=1:r=48000",
				"-c:v",
				"libx264",
				"-c:a",
				"aac",
				...(hdr
					? [
							"-vf",
							"setparams=colorspace=bt2020nc:color_trc=smpte2084:color_primaries=bt2020",
						]
					: []),
				file,
			],
		});
		return {
			id: segment.sourceId,
			name: segment.sourcePath,
			path: file,
			type: "video" as const,
			duration: 1,
			size: 1,
			createdAt: 1,
			modifiedAt: 1,
		};
	});
	const outputPath = path.join(directory, "joined.mp4");
	const { jobId } = await startExportJob({
		projectId: "test-cuts",
		timeline,
		mediaFiles,
		request: { engine: "native", outputPath },
	});
	await vi.waitFor(
		() => {
			expect(getExportJobStatus(jobId)?.status).toMatch(/^(completed|failed)$/);
		},
		{ timeout: 45000 }
	);

	return { job: getExportJobStatus(jobId), outputPath };
}

describe.skipIf(!existsSync(ffmpeg) || !existsSync(path.join(bin, "ffprobe")))(
	"Native editor transition videos",
	() => {
		// A clean checkout compiles the C++ host before the export clock starts.
		beforeAll(async () => {
			await prepareIndependentRuntime();
		}, 180_000);

		it("renders saved camera draws and a cut-seeded layout without the private runtime", async () => {
			const preset = INDEPENDENT_TRANSITIONS.find(
				({ id }) => id === "camera-screen-spin"
			);
			if (!preset) throw new Error("Missing camera preset");
			const base = {
				...local,
				presetId: preset.nativeId,
				packageHash: preset.packageHash,
			};
			const cameraLayout = {
				tweenClock: "1:1",
				layoutDraws: Array.from({ length: 96 }, (_, i) => i / 96),
			};
			const { job, outputPath } = await renderCuts({
				cuts: [
					{ ...base, id: "captured", cameraLayout },
					{ ...base, id: "transition-copy" },
				],
			});
			expect(job?.status, job?.error).toBe("completed");
			expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
			const [call] = vi.mocked(renderJianyingTimelineTransitions).mock.calls;
			expect(call[0].request.transitions).toEqual([
				{
					presetId: preset.nativeId,
					packageHash: preset.packageHash,
					cutTime: 1,
					duration: base.duration,
					...cameraLayout,
				},
				{
					presetId: preset.nativeId,
					packageHash: preset.packageHash,
					cutTime: 2,
					duration: base.duration,
					layoutSeed: 2726738716,
				},
			]);
			const frames = run({
				args: [
					"-i",
					outputPath,
					"-an",
					"-pix_fmt",
					"rgb24",
					"-f",
					"rawvideo",
					"-",
				],
			});
			expect(frames.length).toBe(width * height * 3 * fps * 3);
		}, 60000);

		it("renders even and odd left slides once, leaving a customized slide in the FFmpeg graph with sound", async () => {
			const { job, outputPath } = await renderCuts({
				cuts: [lab, local, { ...lab, direction: "left" }],
			});
			expect(job?.status, job?.error).toBe("completed");
			expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
			expect(renderJianyingTimelineTransitions).toHaveBeenCalledTimes(1);
			const call = vi.mocked(renderJianyingTimelineTransitions).mock
				.calls[0][0];
			expect(call).toMatchObject({
				signal: expect.any(AbortSignal),
				request: { fps, width, height },
			});
			expect(call.request.transitions).toEqual(
				[lab, local].map(({ duration }, index) => ({
					presetId: MOVE_LEFT.nativeId,
					packageHash: MOVE_LEFT.packageHash,
					cutTime: index + 1,
					duration,
				}))
			);
			const raw = run({
				args: [
					"-i",
					outputPath,
					"-an",
					"-pix_fmt",
					"rgb24",
					"-f",
					"rawvideo",
					"-",
				],
			});
			expect(raw.length).toBe(width * height * 3 * fps * 4);
			function pixel({ second, x }: { second: number; x: number }) {
				const offset = ((second * fps * height + height / 2) * width + x) * 3;
				return Array.from(raw.subarray(offset, offset + 3), (channel) =>
					Number(channel > 128)
				);
			}
			for (const [second, left, right] of [
				[1, [1, 0, 0], [0, 0, 1]],
				[2, [0, 0, 1], [0, 1, 0]],
				[3, [1, 1, 0], [0, 1, 0]],
			] as const) {
				expect(pixel({ second, x: width / 4 })).toEqual(left);
				expect(pixel({ second, x: (width * 3) / 4 })).toEqual(right);
			}
			const pcm = run({
				args: [
					"-i",
					outputPath,
					"-map",
					"0:a:0",
					"-ac",
					"1",
					"-ar",
					"48000",
					"-f",
					"s16le",
					"-",
				],
			});
			expect(Math.abs(pcm.length / 2 - 4 * 48000)).toBeLessThan(2048);
			expect(pcm.some((sample) => sample !== 0)).toBe(true);
		}, 60000);
		it.skipIf(!INDEPENDENT_TRANSITIONS.some(({ id }) => id === "seq-tunnel"))(
			"exports a mixed tunnel timeline without the private runtime when its plates are installed",
			async () => {
				const { job, outputPath } = await renderCuts({
					cuts: [local, traverse],
				});
				expect(job.status).toBe("completed");
				expect(existsSync(outputPath)).toBe(true);
				expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
			},
			60000
		);
		it("surfaces a missing private engine on a mixed timeline", async () => {
			const nativeIds = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
			onTestFinished(() => syncRendererMediaPresets({ nativeIds }));
			syncRendererMediaPresets({ nativeIds: [] });
			const { job, outputPath } = await renderCuts({ cuts: [local, traverse] });
			expect(job).toMatchObject({
				status: "failed",
				error: expect.stringContaining("Private transition runtime disabled"),
			});
			expect(inspectJianyingTransitionRuntime).toHaveBeenCalledTimes(1);
			expect(
				vi.mocked(renderJianyingTimelineTransitions).mock.calls[0][0].request
					.transitions
			).toMatchObject([
				{
					presetId: local.presetId,
					packageHash: local.packageHash,
					cutTime: 1,
				},
				{
					presetId: traverse.presetId,
					packageHash: traverse.packageHash,
					cutTime: 2,
				},
			]);
			expect(existsSync(outputPath)).toBe(false);
		}, 60000);
		describe.runIf(process.platform === "darwin")(
			"standard Mac presets",
			() => {
				const slide = { ...lab, presetId: "move-left", duration: 1 };
				const page = {
					engine: "qcut",
					presetId: "page-flip",
					type: "page-flip",
					easing: "linear",
					direction: "left",
					tuning: { intensity: 0.7 },
					duration: 0.5,
				} as const;
				beforeEach(() => {
					vi.stubGlobal(
						"process",
						Object.create(process, {
							resourcesPath: { value: path.resolve(__dirname, "../resources") },
						})
					);
					onTestFinished(() => {
						vi.unstubAllGlobals();
					});
				});

				it.each([
					{
						...slide,
						resource: MOVE_LEFT.nativeId,
						hash: MOVE_LEFT.packageHash,
					},
					{
						...slide,
						presetId: "move-right",
						direction: "left" as const,
						resource: "jianying-local-6726711296063967748",
						hash: "2e46c4b5b3e23b5e1ea5561646a08f31",
					},
				])("decodes $presetId and Page Flip to the same frames as their lab cuts", async ({
					resource,
					hash,
					...push
				}) => {
					const standard = await renderCuts({ cuts: [push, page] });
					expect(standard.job?.status, standard.job?.error).toBe("completed");
					expect(renderJianyingTimelineTransitions).toHaveBeenCalledTimes(1);
					const reference = await renderCuts({
						cuts: [
							{
								...local,
								presetId: resource,
								packageHash: hash,
								duration: push.duration,
							},
							{
								...local,
								presetId: PAGE_TURN.nativeId,
								packageHash: PAGE_TURN.packageHash,
							},
						],
					});
					expect(reference.job?.status, reference.job?.error).toBe("completed");
					const [first, second] = vi.mocked(renderJianyingTimelineTransitions)
						.mock.calls;
					expect(first[0].request.transitions).toEqual(
						second[0].request.transitions
					);
					const rgb = ({ outputPath }: { outputPath: string }) =>
						run({
							args: [
								"-i",
								outputPath,
								"-an",
								"-pix_fmt",
								"rgb24",
								"-f",
								"rawvideo",
								"-",
							],
						});
					const frames = rgb(standard);
					expect(frames).toHaveLength(width * height * 3 * fps * 3);
					expect(frames.equals(rgb(reference))).toBe(true);
					expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
				}, 60000);

				it("keeps a freeze on the outgoing side and a ramp on the incoming side portable", async () => {
					const { job } = await renderCuts({
						cuts: [slide, page],
						timings: [
							{ freezeFrameDuration: 0.5 },
							{},
							{
								speedKeyframes: [
									{ id: "slow", frame: 0, value: 0.5, easing: "linear" },
									{ id: "fast", frame: 12, value: 2, easing: "linear" },
								],
							},
						],
					});
					expect(job?.status, job?.error).toBe("completed");
					expect(renderJianyingTimelineTransitions).not.toHaveBeenCalled();
					expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
				}, 60000);

				it("leaves edited, keyframed and single-frame cuts in FFmpeg", async () => {
					const { job } = await renderCuts({
						cuts: [
							{ ...slide, direction: "left" },
							{
								...page,
								tuningKeyframes: {
									intensity: [
										{ id: "i", position: 0.5, value: 1, easing: "linear" },
									],
								},
							},
							{ ...page, duration: 1 / fps },
						],
					});
					expect(job?.status, job?.error).toBe("completed");
					expect(renderJianyingTimelineTransitions).not.toHaveBeenCalled();
				}, 60000);

				it("keeps standard HDR cuts on the existing export path", async () => {
					const { job } = await renderCuts({ cuts: [slide, page], hdr: true });
					expect(job?.status, job?.error).toBe("completed");
					expect(renderJianyingTimelineTransitions).not.toHaveBeenCalled();
				}, 60000);
			}
		);
		it("rejects HDR before the SDR-only timeline pass", async () => {
			const { job, outputPath } = await renderCuts({ cuts: [lab], hdr: true });
			expect(job).toMatchObject({
				status: "failed",
				error: expect.stringContaining("requires SDR"),
			});
			expect(renderJianyingTimelineTransitions).not.toHaveBeenCalled();
			expect(existsSync(outputPath)).toBe(false);
		}, 60000);
	}
);
