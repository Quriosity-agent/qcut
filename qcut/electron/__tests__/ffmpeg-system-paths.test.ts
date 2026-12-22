// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSystemFFmpegPaths } from "../ffmpeg/paths.js";

describe("FFmpeg system binary selection", () => {
	let home: string;
	beforeEach(() => {
		home = mkdtempSync(join(tmpdir(), "qcut-winget-"));
		vi.stubEnv("HOME", home);
		vi.stubEnv("USERPROFILE", home);
		return () => {
			vi.unstubAllEnvs();
			rmSync(home, { recursive: true, force: true });
		};
	});

	it.each([
		{ binaryName: "ffmpeg.exe" },
		{ binaryName: "ffprobe.exe" },
	])("discovers $binaryName in WinGet and falls back when the package is absent", ({
		binaryName,
	}) => {
		const packages = join(
			home,
			"AppData",
			"Local",
			"Microsoft",
			"WinGet",
			"Packages"
		);
		mkdirSync(packages, { recursive: true });
		const lookup = () =>
			getSystemFFmpegPaths({ platform: "win32", binaryName });
		const fallback = [
			win32.join("C:\\ProgramData\\chocolatey\\bin", binaryName),
			win32.join(home, "scoop", "shims", binaryName),
		];
		expect(lookup()).toEqual(fallback);

		const bin = join(packages, "Gyan.FFmpeg_WinGet", "ffmpeg-build", "bin");
		mkdirSync(bin, { recursive: true });
		writeFileSync(join(bin, "ffmpeg.exe"), "");
		writeFileSync(join(bin, "ffprobe.exe"), "");
		expect(lookup()).toEqual([join(bin, binaryName), ...fallback]);
	});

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
