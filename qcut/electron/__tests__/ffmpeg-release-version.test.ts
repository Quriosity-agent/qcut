import { describe, expect, it } from "vitest";
import { parseFFmpegReleaseVersion } from "../ffmpeg/health.js";

describe("FFmpeg health report", () => {
	it.each([
		["ffmpeg version 9.1-https://www.martin-riedl.de", "9.1"],
		["ffmpeg version n9.1-70-g8012bd6348", "9.1"],
		["ffprobe version n8.1.2-21-gce3c09c101", "8.1.2"],
		["ffprobe version 7.1.6-0+deb13u1", "7.1.6"],
		["ffmpeg version N-12345-gabc", "unknown"],
		["ffprobe version 9x1", "unknown"],
		["", "unknown"],
	])("reads %s", (banner, version) => {
		expect(parseFFmpegReleaseVersion({ banner })).toBe(version);
	});
});
