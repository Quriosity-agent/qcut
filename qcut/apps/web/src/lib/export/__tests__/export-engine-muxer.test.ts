import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SequentialVideoRegistry } from "../export-sequential-video-source";
import type { SequentialVideoFrameSource } from "../export-sequential-video-source";

// Mock mediabunny before importing the engine
const mockAdd = vi.fn().mockResolvedValue(undefined);
const mockFinalize = vi.fn().mockResolvedValue(undefined);
const mockStart = vi.fn().mockResolvedValue(undefined);
const mockAddVideoTrack = vi.fn();
const mockAddAudioTrack = vi.fn();
const mockVideoSourceCtor = vi.fn();
const mockVideoSampleCtor = vi.fn();
const mockAudioSourceCtor = vi.fn();
const mockRenderTimelineAudio = vi.fn().mockResolvedValue(null);
const mockMeasurePriming = vi.fn().mockResolvedValue(0);

vi.mock("mediabunny", () => {
	class MockOutput {
		start = mockStart;
		finalize = mockFinalize;
		addVideoTrack = mockAddVideoTrack;
		addAudioTrack = mockAddAudioTrack;
	}
	class MockMp4OutputFormat {}
	class MockBufferTarget {
		buffer = new ArrayBuffer(100);
	}
	class MockVideoSampleSource {
		constructor(...args: any[]) {
			mockVideoSourceCtor(...args);
		}
		add = mockAdd;
	}
	class MockVideoSample {
		close = vi.fn();
		constructor(...args: any[]) {
			mockVideoSampleCtor(...args);
		}
	}
	class MockAudioBufferSource {
		constructor(...args: any[]) {
			mockAudioSourceCtor(...args);
		}
		add = mockAdd;
	}
	return {
		Output: MockOutput,
		Mp4OutputFormat: MockMp4OutputFormat,
		BufferTarget: MockBufferTarget,
		VideoSampleSource: MockVideoSampleSource,
		VideoSample: MockVideoSample,
		AudioBufferSource: MockAudioBufferSource,
		EncodedAudioPacketSource: class {},
		NullTarget: class {},
	};
});

// The engine converts frames itself; keep the converter out of jsdom's way.
vi.mock("../export-canvas-yuv", () => ({
	EXPORT_VIDEO_COLOR_SPACE: {
		primaries: "bt709",
		transfer: "bt709",
		matrix: "bt709",
		fullRange: false,
	},
	createCanvasYuvConverter: vi.fn(
		({ width, height }: { width: number; height: number }) => {
			const frame = () => ({
				data: new Uint8Array((width * height * 3) / 2),
				codedWidth: width,
				codedHeight: height,
			});
			return {
				kind: "cpu" as const,
				begin: vi.fn(),
				finish: frame,
				convert: frame,
				dispose: vi.fn(),
			};
		}
	),
}));

// The engine constructor resolves the local-mp4 policy through platform().
vi.mock("@qcut/platform-core", () => ({
	platform: () => ({ isElectron: false }),
}));

// Mock export-engine dependencies
vi.mock("@/lib/ffmpeg/ffmpeg-video-recorder", () => ({
	FFmpegVideoRecorder: class {},
	isFFmpegExportEnabled: () => false,
}));

vi.mock("@/lib/debug/debug-config", () => ({
	debugLog: vi.fn(),
	debugError: vi.fn(),
	debugWarn: vi.fn(),
}));

vi.mock("@/stores/stickers-overlay-store", () => ({
	useStickersOverlayStore: {
		getState: () => ({
			getStickersForExport: () => [],
			getVisibleStickersAtTime: () => [],
		}),
	},
}));

vi.mock("@/stores/media/media-store", () => ({
	useMediaStore: {
		getState: () => ({
			mediaItems: [],
		}),
	},
}));

vi.mock("@/stores/ai/effects-store", () => ({
	useEffectsStore: {
		getState: () => ({
			getElementEffects: () => null,
		}),
	},
}));

vi.mock("@/lib/stickers/sticker-export-helper", () => ({
	preloadStickerImages: vi.fn().mockResolvedValue(undefined),
	renderStickersToCanvas: vi.fn(),
}));

vi.mock("@/lib/audio/browser-audio-export", () => ({
	renderBrowserTimelineAudio: mockRenderTimelineAudio,
}));

vi.mock("../aac-encoder-priming", () => ({
	measureAacEncoderPriming: mockMeasurePriming,
}));

vi.mock("@/types/export", () => ({
	FORMAT_INFO: {
		webm: { extension: "webm" },
		mp4: { extension: "mp4" },
		mov: { extension: "mov" },
	},
	ExportPurpose: { PREVIEW: "preview", FINAL: "final" },
	shouldIncludeAudio: (settings: { includeAudio?: boolean }) =>
		settings.includeAudio ?? true,
}));

/** Create a mock canvas with a stubbed 2D context (JSDOM doesn't support canvas) */
function createMockCanvas(width = 1280, height = 720) {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;

	const mockCtx = {
		clearRect: vi.fn(),
		fillRect: vi.fn(),
		drawImage: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		scale: vi.fn(),
		translate: vi.fn(),
		rotate: vi.fn(),
		beginPath: vi.fn(),
		rect: vi.fn(),
		clip: vi.fn(),
		fillText: vi.fn(),
		measureText: vi.fn(() => ({ width: 0 })),
		getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
		putImageData: vi.fn(),
		imageSmoothingEnabled: true,
		imageSmoothingQuality: "high",
		globalAlpha: 1,
		fillStyle: "",
		strokeStyle: "",
		font: "",
		textAlign: "left",
		textBaseline: "top",
		filter: "none",
	} as unknown as CanvasRenderingContext2D;

	// Override getContext to return our mock
	const origGetContext = canvas.getContext.bind(canvas);
	canvas.getContext = ((type: string, options?: any) => {
		if (type === "2d") return mockCtx;
		return origGetContext(type, options);
	}) as typeof canvas.getContext;

	return { canvas, mockCtx };
}

describe("ExportEngineMuxer", () => {
	let ExportEngineMuxer: any;

	beforeEach(async () => {
		vi.clearAllMocks();
		const mod = await import("../export-engine-muxer");
		ExportEngineMuxer = mod.ExportEngineMuxer;
	});

	it("can be constructed with standard export engine arguments", () => {
		const { canvas } = createMockCanvas();
		const getContext = vi.spyOn(canvas, "getContext");
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			2
		);
		expect(engine).toBeDefined();
		expect(getContext).toHaveBeenNthCalledWith(1, "2d", {
			willReadFrequently: false,
			alpha: true,
			desynchronized: false,
		});
	});

	it("preserves preview alpha and desynchronization with the shared composition hint", () => {
		const { canvas } = createMockCanvas();
		const getContext = vi.spyOn(canvas, "getContext");
		new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "preview.mp4",
				width: 1280,
				height: 720,
				purpose: "preview",
			},
			[],
			[],
			2
		);
		expect(getContext).toHaveBeenNthCalledWith(1, "2d", {
			willReadFrequently: false,
			alpha: false,
			desynchronized: true,
		});
	});

	it.each([
		false,
		true,
	])("paints the project background behind contained video with crop=%s", async (cropped) => {
		const { canvas, mockCtx } = createMockCanvas(4, 4);
		const source = document.createElement("canvas");
		source.width = 4;
		source.height = 2;
		const decoder = vi
			.spyOn(SequentialVideoRegistry.prototype, "getOrOpen")
			.mockResolvedValue({
				frameAt: async () => ({ canvas: source, timestamp: 0, duration: 1 }),
				dispose: async () => {},
			} as unknown as SequentialVideoFrameSource);
		const backgrounds: Array<{
			color: string | CanvasGradient | CanvasPattern;
			bounds: number[];
		}> = [];
		vi.mocked(mockCtx.fillRect).mockImplementation((...bounds) => {
			backgrounds.push({ color: mockCtx.fillStyle, bounds });
		});
		try {
			const engine = new ExportEngineMuxer(
				canvas,
				{
					format: "mp4",
					quality: "720p",
					filename: "background.mp4",
					width: 4,
					height: 4,
					backgroundColor: "#14283c",
				},
				[
					{
						id: "track",
						name: "Video",
						type: "media",
						elements: [
							{
								id: "clip",
								name: "Clip",
								type: "media",
								mediaId: "video",
								startTime: 0,
								duration: 1,
								trimStart: 0,
								trimEnd: 0,
								fitMode: "contain",
								...(cropped
									? { crop: { left: 0.25, right: 0, top: 0, bottom: 0 } }
									: {}),
							},
						],
					},
				],
				[
					{
						id: "video",
						name: "Video",
						type: "video",
						file: new File(["source"], "source.mp4"),
						url: "blob:source",
					},
				],
				1
			);
			await engine.renderFrame(0);
			expect(backgrounds).toEqual([{ color: "#14283c", bounds: [0, 0, 4, 4] }]);
			expect(mockCtx.drawImage).toHaveBeenCalledWith(source, 0, 1, 4, 2);
			if (cropped) expect(mockCtx.rect).toHaveBeenCalledWith(1, 0, 3, 4);
			expect(
				vi.mocked(mockCtx.fillRect).mock.invocationCallOrder[0]
			).toBeLessThan(vi.mocked(mockCtx.drawImage).mock.invocationCallOrder[0]);
		} finally {
			decoder.mockRestore();
		}
	});

	it("checks visible fonts before encoding and fails on a missing local asset", async () => {
		const runtime = await import("@/lib/fonts/local-font-runtime");
		const prepare = vi
			.spyOn(runtime, "ensureTimelineLocalFontsLoaded")
			.mockRejectedValueOnce(new Error("missing test font"));
		const { canvas } = createMockCanvas();
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			1
		);
		try {
			await expect(engine.export()).rejects.toThrow("missing test font");
			expect(prepare).toHaveBeenCalledWith({ tracks: [], visibleOnly: true });
			expect(mockStart).not.toHaveBeenCalled();
		} finally {
			prepare.mockRestore();
		}
	});

	it("exports a Blob using mediabunny pipeline", async () => {
		const { canvas } = createMockCanvas();
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[], // no tracks = no audio
			[],
			1 // 1 second = 30 frames
		);

		const progressUpdates: Array<{ progress: number; status: string }> = [];
		const blob = await engine.export((progress: number, status: string) => {
			progressUpdates.push({ progress, status });
		});

		// Should return a blob
		expect(blob).toBeInstanceOf(Blob);
		expect(blob.type).toBe("video/mp4");

		// Should have called mediabunny Output.start and finalize
		expect(mockStart).toHaveBeenCalledOnce();
		expect(mockFinalize).toHaveBeenCalledOnce();

		// Should have added a video track
		expect(mockAddVideoTrack).toHaveBeenCalledOnce();

		// Should NOT have added audio track (no tracks with audio)
		expect(mockAddAudioTrack).not.toHaveBeenCalled();

		// Should have progress updates including completion
		expect(progressUpdates.length).toBeGreaterThan(0);
		const lastUpdate = progressUpdates[progressUpdates.length - 1];
		expect(lastUpdate.progress).toBe(100);
	});

	it("keeps frame timestamps deterministic when rendering is slower than playback", async () => {
		const { canvas } = createMockCanvas();
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "slow-render.mp4",
				width: 1280,
				height: 720,
				frameRate: 30,
			},
			[],
			[],
			0.1
		);
		engine.renderFrame = vi.fn(async () => {
			await new Promise((resolve) => setTimeout(resolve, 5));
		});

		await engine.export();

		expect(
			mockVideoSampleCtor.mock.calls.map(([, init]) => [
				init.timestamp,
				init.duration,
			])
		).toEqual([
			[0, 1 / 30],
			[1 / 30, 1 / 30],
			[2 / 30, 1 / 30],
		]);
	});

	it("renders a review window on absolute project frames while presenting the first encoded sample at zero", async () => {
		const { canvas } = createMockCanvas();
		const range = { startTime: 2551 / 30, endTime: 2554 / 30 };
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "range.mp4",
				width: 1280,
				height: 720,
				frameRate: 30,
				range,
			},
			[],
			[],
			97
		);
		const render = vi.fn(async (_time: number) => {});
		engine.renderFrame = render;
		await engine.export();
		expect(render.mock.calls.map(([time]) => time)).toEqual([
			2551 / 30,
			2552 / 30,
			2553 / 30,
		]);
		expect(
			mockVideoSampleCtor.mock.calls.map(([, init]) => init.timestamp)
		).toEqual([0, 1 / 30, 2 / 30]);
		expect(mockRenderTimelineAudio).toHaveBeenCalledWith(
			expect.objectContaining({ range, totalDuration: 97 })
		);
	});

	it("ends the last frame where the timeline ends instead of a frame later", async () => {
		const { canvas } = createMockCanvas();
		// 0.11 s at 30 fps is 3.3 frames: four frames, the last one 0.01 s long.
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "short-tail.mp4",
				width: 1280,
				height: 720,
				frameRate: 30,
			},
			[],
			[],
			0.11
		);
		engine.renderFrame = vi.fn(async () => {});

		await engine.export();

		const samples = mockVideoSampleCtor.mock.calls.map(([, init]) => ({
			timestamp: init.timestamp as number,
			duration: init.duration as number,
		}));
		expect(samples.map((sample) => sample.timestamp)).toEqual([
			0,
			1 / 30,
			2 / 30,
			3 / 30,
		]);
		expect(samples.slice(0, 3).map((sample) => sample.duration)).toEqual([
			1 / 30,
			1 / 30,
			1 / 30,
		]);
		expect(samples[3].duration).toBeCloseTo(0.01, 9);
		const end = samples[3].timestamp + samples[3].duration;
		expect(end).toBeCloseTo(0.11, 9);
	});

	it("throws when export is already in progress", async () => {
		const { canvas } = createMockCanvas();
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		// Start first export (don't await)
		const first = engine.export();

		// Second export should throw
		await expect(engine.export()).rejects.toThrow("Export already in progress");

		// Clean up first export
		await first;
	});

	it("starts the AAC track before zero by the encoder's priming", async () => {
		const { canvas } = createMockCanvas();
		const audio = { duration: 0.1, numberOfChannels: 2, sampleRate: 48_000 };
		mockRenderTimelineAudio.mockResolvedValueOnce(audio);
		mockMeasurePriming.mockResolvedValueOnce(2112);
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		await engine.export();

		expect(mockMeasurePriming).toHaveBeenCalledWith({
			sampleRate: 48_000,
			numberOfChannels: 2,
			bitrate: 128_000,
		});
		// mediabunny turns the negative start into an edit list that skips the
		// priming, so the first real sample plays at zero.
		expect(mockAudioSourceCtor).toHaveBeenCalledWith(
			{ codec: "aac", bitrate: 128_000, onEncodedPacket: expect.any(Function) },
			{ startTimestamp: -2112 / 48_000 }
		);
		expect(mockAddAudioTrack).toHaveBeenCalledTimes(2);
		expect(mockAdd).toHaveBeenCalledWith(audio);
	});

	it("still exports, unshifted, when the priming cannot be measured", async () => {
		const { canvas } = createMockCanvas();
		const audio = { duration: 0.1, numberOfChannels: 2, sampleRate: 48_000 };
		mockRenderTimelineAudio.mockResolvedValueOnce(audio);
		mockMeasurePriming.mockRejectedValueOnce(
			new Error("AAC encoding is not supported")
		);
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		await expect(engine.export()).resolves.toBeInstanceOf(Blob);

		expect(mockAudioSourceCtor).toHaveBeenCalledWith(
			{ codec: "aac", bitrate: 128_000 },
			{ startTimestamp: 0 }
		);
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("AAC encoder priming not measured"),
			expect.any(Error)
		);
		warn.mockRestore();
	});

	it("uses correct bitrate for quality preset", async () => {
		const { canvas } = createMockCanvas(1920, 1080);

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "1080p",
				filename: "test.mp4",
				width: 1920,
				height: 1080,
			},
			[],
			[],
			0.1
		);

		await engine.export();

		// VideoSampleSource should have been configured with 8 Mbps for 1080p
		expect(mockVideoSourceCtor).toHaveBeenCalledWith(
			expect.objectContaining({
				codec: "avc",
				bitrate: 8_000_000,
			})
		);
	});

	it("uses 480p bitrate for low quality preset", async () => {
		const { canvas } = createMockCanvas(854, 480);

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "480p",
				filename: "test.mp4",
				width: 854,
				height: 480,
			},
			[],
			[],
			0.1
		);

		await engine.export();

		expect(mockVideoSourceCtor).toHaveBeenCalledWith(
			expect.objectContaining({
				codec: "avc",
				bitrate: 2_500_000,
			})
		);
	});

	it("falls back to default bitrate for unknown quality", async () => {
		const { canvas } = createMockCanvas();

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "4k" as any,
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		await engine.export();

		// Unknown quality falls back to 5_000_000
		expect(mockVideoSourceCtor).toHaveBeenCalledWith(
			expect.objectContaining({
				bitrate: 5_000_000,
			})
		);
	});

	it("can be cancelled during export", async () => {
		const { canvas } = createMockCanvas();
		// Make add() slow so we can cancel mid-export
		mockAdd.mockImplementation(
			() => new Promise((resolve) => setTimeout(resolve, 50))
		);

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			1 // 30 frames gives time to cancel
		);

		const exportPromise = engine.export();

		// Cancel after a short delay
		setTimeout(() => engine.cancel(), 10);

		await expect(exportPromise).rejects.toThrow("Export cancelled by user");

		// Reset mock
		mockAdd.mockResolvedValue(undefined);
	});

	it("re-throws non-cancellation errors", async () => {
		const { canvas } = createMockCanvas();
		mockStart.mockRejectedValueOnce(new Error("output start failed"));

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		await expect(engine.export()).rejects.toThrow("output start failed");
		// isExporting should be reset in finally block
	});

	it("resets isExporting after failure", async () => {
		const { canvas } = createMockCanvas();
		mockStart.mockRejectedValueOnce(new Error("fail"));

		const engine = new ExportEngineMuxer(
			canvas,
			{
				format: "mp4",
				quality: "720p",
				filename: "test.mp4",
				width: 1280,
				height: 720,
			},
			[],
			[],
			0.1
		);

		await expect(engine.export()).rejects.toThrow("fail");

		// Should be able to export again (isExporting was reset)
		mockStart.mockResolvedValue(undefined);
		const blob = await engine.export();
		expect(blob).toBeInstanceOf(Blob);
	});
});
