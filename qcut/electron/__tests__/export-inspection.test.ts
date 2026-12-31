import { describe, it, expect } from "vitest";
import { inspectStreams } from "../ffmpeg/export-inspection.js";
import type { VideoProbeResult } from "../ffmpeg/types.js";

const target = { width: 1080, height: 1920, fps: 30 };
const source: VideoProbeResult = {
	path: "output.mp4",
	codec: "h264",
	pix_fmt: "yuv420p",
	width: 1080,
	height: 1920,
	fps: "30/1",
	averageFps: "0/0",
	frameCount: 75,
	videoDuration: 2.5,
	videoStart: 0,
	containerDuration: 2.512,
	hasAudio: true,
	audioStart: 0,
	audioDuration: 2.512,
};

describe("export receipts", () => {
	it("uses the measured rate for partial picture targets", () => {
		const result = inspectStreams({
			probe: { ...source, averageFps: "60/1", audioDuration: 2.52 },
			target: { height: 1920 },
		});
		expect(result.artifact?.fps).toBe(60);
		expect(result.warnings).toEqual([
			"Audio end differs from video by 20.00 ms.",
		]);
	});
	it("reports the decoded picture clock separately from a padded AAC container", () => {
		const result = inspectStreams({
			probe: source,
			target,
			plannedDuration: 2.5,
		});
		expect(result.warnings).toEqual([]);
		expect(result.duration).toBe(2.5);
		expect(result.artifact).toMatchObject({
			fps: 30,
			containerDuration: 2.512,
			frameCount: 75,
			audioStreamCount: 1,
			audioStartOffset: 0,
		});
		expect(result.artifact?.audioEndOffset).toBeCloseTo(0.012, 6);
	});
	it("flags an inherited source picture and signed stream offsets", () => {
		const result = inspectStreams({
			probe: {
				...source,
				rotation: 180,
				width: 1728,
				height: 3072,
				averageFps: "30000/1001",
				audioStart: -0.1,
				audioDuration: 3,
				audioStreamCount: 2,
			},
			target,
			plannedDuration: 3,
		});
		const report = result.warnings.join("\n");
		for (const problem of [
			"1728x3072",
			"180°",
			"29.970",
			"duration",
			"2 audio streams",
			"-100.00 ms",
			"400.00 ms",
		])
			expect(report).toContain(problem);
	});
	it("never reports planned duration as measured or assumes an unknown audio clock", () => {
		const result = inspectStreams({
			probe: {
				...source,
				hasAudio: false,
				audioStart: undefined,
				audioDuration: undefined,
				containerDuration: undefined,
				videoDuration: undefined,
			},
			target,
			plannedDuration: 5,
		});
		expect(result.duration).toBeUndefined();
		expect(result.artifact?.audioStreamCount).toBe(0);
		expect(result.artifact?.audioStartOffset).toBeUndefined();
		expect(result.artifact?.audioEndOffset).toBeUndefined();
		expect(result.warnings).toHaveLength(1);
	});
});
