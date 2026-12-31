import { describe, expect, it } from "vitest";
import {
	canCopyPicture,
	copyFallbackAudio,
} from "../ffmpeg/copy-compatibility";
import type { VideoProbeResult } from "../ffmpeg/types";
import { displayDimensions } from "../ffmpeg/video-orientation";

const target = { width: 1080, height: 1920, fps: 30 };
const clip: VideoProbeResult = {
	...target,
	path: "a.mp4",
	codec: "h264",
	pix_fmt: "yuv420p",
	fps: "30/1",
	hasAudio: true,
	timeBase: "1/15360",
};

describe("copy preflight", () => {
	it("accepts equivalent rate fractions and rejects missing input", () => {
		expect(
			canCopyPicture({ ...target, probes: [clip, { ...clip, fps: "60/2" }] })
		).toBe(true);
		expect(canCopyPicture({ ...target, probes: [] })).toBe(false);
	});

	it.each([
		{ rotation: -180 },
		{ rotation: 90 },
		{ width: 1728 },
		{ height: 3072 },
		{ codec: "hevc" },
		{ pix_fmt: "yuv420p10le" },
		{ sourceColor: { space: "smpte170m" } },
		{ sourceColor: { range: "pc" } },
		{ sourceColor: { primaries: "bt709" } },
		{ sourceColor: { transfer: "bt709" } },
		{ hasAudio: false },
		{ timeBase: "1/30000" },
		{ fps: "30000/1001" },
		{ fps: "0/0" },
		{ averageFps: "29/1" },
	])("rejects incompatible input %o", (difference) => {
		expect(
			canCopyPicture({ ...target, probes: [clip, { ...clip, ...difference }] })
		).toBe(false);
	});

	it("keeps the trim and placement of audible clips only", () => {
		const source = { path: "a.mp4", startTime: 3, duration: 4, trimStart: 1 };
		expect(
			copyFallbackAudio({
				sources: [{ ...source, path: "silent.mp4", startTime: 0 }, source],
				probes: [{ ...clip, hasAudio: false }, clip],
			})
		).toEqual([source]);
	});

	it.each([
		90, -90, 270,
	])("reports swapped display edges at %i degrees", (rotation) => {
		expect(displayDimensions({ ...target, rotation })).toEqual({
			width: 1920,
			height: 1080,
		});
	});
});
