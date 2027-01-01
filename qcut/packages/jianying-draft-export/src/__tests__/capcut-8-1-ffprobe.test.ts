import { describe, expect, it } from "vitest";
import { parseCapCut81FfprobeBanner } from "../capcut-8-1-ffprobe.js";

describe("CapCut migration FFprobe compatibility", () => {
	it.each([
		["8.1.2", 8, "8.1.2"],
		["n8.1.2-21-gce3c09c101", 8, "8.1.2-21-gce3c09c101"],
		["9.1-https://www.martin-riedl.de", 9, "9.1-https://www.martin-riedl.de"],
		["n9.1-70-g8012bd6348", 9, "9.1-70-g8012bd6348"],
	] as const)("records %s without changing the reported major", (token, major, version) => {
		const banner = `ffprobe version ${token} Copyright`;
		expect(parseCapCut81FfprobeBanner({ banner })).toEqual({
			banner,
			major,
			version,
		});
	});

	it.each([
		"ffprobe version 7.1.6",
		"ffprobe version n10.0",
		"ffprobe version 90.1",
		"ffprobe version 9garbage",
		"ffmpeg version 9.1",
		"ffprobe version N-12345",
		"",
	])("rejects unrecognized or unsupported banners (%s)", (banner) => {
		expect(() => parseCapCut81FfprobeBanner({ banner })).toThrow(
			"FFprobe major 8 or 9"
		);
	});
});
