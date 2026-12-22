// @vitest-environment node
import { describe, expect, it } from "vitest";
import { getSystemFFmpegPaths } from "../ffmpeg/paths.js";

describe("FFmpeg system binary selection", () => {
	it.each([
		"darwin",
		"linux",
		"win32",
	])("uses the requested program for every %s candidate", (platform) => {
		for (const tool of ["ffprobe", "ffmpeg"]) {
			const binaryName = platform === "win32" ? tool + ".exe" : tool;
			const paths = getSystemFFmpegPaths({ platform, binaryName });
			expect(paths.length).toBeGreaterThan(1);
			for (const entry of paths)
				expect(entry.split(/[\\/]/).at(-1)).toBe(binaryName);
			if (platform === "darwin")
				expect(paths[0]).toBe("/opt/homebrew/bin/" + binaryName);
		}
	});
});
