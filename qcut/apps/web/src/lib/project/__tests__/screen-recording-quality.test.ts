import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createCanvasRecorder,
	normalizeScreenRecordingQualityPreset,
	resolveContainedCaptureRect,
	resolveScreenRecordingQuality,
} from "../screen-recording-quality";

describe("screen recording quality", () => {
	it("uses a full-HD capture profile for 1080p", () => {
		expect(
			resolveScreenRecordingQuality({
				width: 1920,
				height: 1080,
				frameRate: 30,
			})
		).toEqual({
			sourceWidth: 1920,
			sourceHeight: 1080,
			width: 1920,
			height: 1080,
			frameRate: 30,
			videoBitsPerSecond: 14_000_000,
			meetsFullHd: true,
			isUpscaled: false,
		});
	});

	it("gives a Retina 1440p capture enough bitrate for detailed UI", () => {
		expect(
			resolveScreenRecordingQuality({
				width: 2560,
				height: 1440,
				frameRate: 30,
			})
		).toMatchObject({
			videoBitsPerSecond: 24_000_000,
			meetsFullHd: true,
		});
	});

	it("reports captures below full HD without pretending upscaling adds detail", () => {
		expect(
			resolveScreenRecordingQuality({
				width: 1280,
				height: 720,
				preset: "1080p",
			})
		).toMatchObject({
			width: 1920,
			height: 1080,
			videoBitsPerSecond: 14_000_000,
			meetsFullHd: false,
			isUpscaled: true,
		});
	});

	it("scales bitrate for frame rates above 30 fps", () => {
		expect(
			resolveScreenRecordingQuality({
				width: 1920,
				height: 1080,
				frameRate: 60,
			}).videoBitsPerSecond
		).toBe(28_000_000);
	});

	it("downscales a native 1440p capture to a requested 1080p output", () => {
		expect(
			resolveScreenRecordingQuality({
				width: 2560,
				height: 1440,
				preset: "1080p",
			})
		).toMatchObject({
			sourceWidth: 2560,
			sourceHeight: 1440,
			width: 1920,
			height: 1080,
			isUpscaled: false,
		});
	});

	it("normalizes user-facing 2K and 4K aliases", () => {
		expect(normalizeScreenRecordingQualityPreset({ value: "2K" })).toBe(
			"1440p"
		);
		expect(normalizeScreenRecordingQualityPreset({ value: "4k" })).toBe(
			"2160p"
		);
		expect(normalizeScreenRecordingQualityPreset({ value: "auto" })).toBe(
			"native"
		);
	});

	it("rejects unknown quality values", () => {
		expect(() =>
			normalizeScreenRecordingQualityPreset({ value: "8k" })
		).toThrow('Unsupported recording quality "8k"');
	});

	it("letterboxes a non-16:9 capture without stretching it", () => {
		expect(
			resolveContainedCaptureRect({
				sourceWidth: 2048,
				sourceHeight: 1048,
				outputWidth: 1920,
				outputHeight: 1080,
			})
		).toEqual({
			x: 0,
			y: 48.75,
			width: 1920,
			height: 982.5,
		});
	});
});

describe("canvas recording encoder", () => {
	const stream = {} as MediaStream;
	const avc = "video/x-matroska;codecs=avc1";
	const quality = resolveScreenRecordingQuality({ preset: "2160p" });

	function stubRecorder({
		supported = true,
		error,
	}: {
		supported?: boolean;
		error?: DOMException;
	} = {}) {
		const attempts: MediaRecorderOptions[] = [];
		vi.stubGlobal(
			"MediaRecorder",
			class {
				static isTypeSupported(type: string) {
					return supported && type === avc;
				}
				constructor(_stream: MediaStream, options: MediaRecorderOptions) {
					attempts.push(options);
					if (options.mimeType === avc && error) throw error;
				}
			}
		);
		return attempts;
	}
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("uses AVC for UHD canvas capture in either orientation", () => {
		const attempts = stubRecorder();
		createCanvasRecorder({ stream, quality });
		createCanvasRecorder({
			stream,
			quality: resolveScreenRecordingQuality({ width: 2160, height: 3840 }),
		});
		expect(attempts).toEqual(
			Array(2).fill({ mimeType: avc, videoBitsPerSecond: 40_000_000 })
		);
	});

	it("preserves the default below UHD and explicit codec requests at UHD", () => {
		const attempts = stubRecorder();
		createCanvasRecorder({
			stream,
			quality: resolveScreenRecordingQuality({ preset: "1080p" }),
		});
		createCanvasRecorder({ stream, quality, mimeType: "video/webm" });
		expect(attempts).toEqual([
			{ videoBitsPerSecond: 14_000_000 },
			{ mimeType: "video/webm", videoBitsPerSecond: 40_000_000 },
		]);
	});

	it("keeps the default encoder without AVC support", () => {
		const attempts = stubRecorder({ supported: false });
		createCanvasRecorder({ stream, quality });
		expect(attempts).toEqual([{ videoBitsPerSecond: 40_000_000 }]);
	});

	it("retries only when the stream cannot use the advertised codec", () => {
		const attempts = stubRecorder({
			error: new DOMException("unsupported", "NotSupportedError"),
		});
		createCanvasRecorder({ stream, quality });
		expect(attempts.map(({ mimeType }) => mimeType)).toEqual([avc, undefined]);
		const denied = new DOMException("denied", "SecurityError");
		stubRecorder({ error: denied });
		expect(() => createCanvasRecorder({ stream, quality })).toThrow(
			expect.objectContaining({ name: "SecurityError" })
		);
	});
});
