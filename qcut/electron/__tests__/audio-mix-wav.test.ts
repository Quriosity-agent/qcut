import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	checkMixDestination,
	renderMixWav,
} from "../claude/http/audio-mix-wav.js";

const audio = { samples: 480, channels: 2, sampleRate: 48000 };
const loudness = {
	integratedLufs: -17,
	maxShortTermLufs: -15,
	maxMomentaryLufs: -12,
	samplePeakDb: -2,
	truePeakDbtp: -1.8,
	durationSeconds: 0.01,
};
const result = { success: true, audio, loudness };
const bytes = 44 + audio.samples * audio.channels * 4;
let root = "";
let outputPath = "";
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "mix-review-"));
	outputPath = join(root, "review.wav");
});
afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

describe("master WAV review", () => {
	it("publishes a complete measured mix and removes the staging directory", async () => {
		expect(await checkMixDestination({ outputPath })).toBe(outputPath);
		const file = await renderMixWav({
			outputPath,
			render: async (wavPath) => {
				expect(wavPath).not.toBe(outputPath);
				await writeFile(wavPath, Buffer.alloc(bytes));
				return result;
			},
		});
		expect(file).toEqual({
			audio: { ...audio, outputPath, fileSize: bytes },
			loudness: { ...loudness, engine: "browser" },
		});
		expect(await readdir(root)).toEqual(["review.wav"]);
		await expect(checkMixDestination({ outputPath })).rejects.toThrow(
			"already exists"
		);
	});
	it("does not overwrite a destination created during rendering", async () => {
		await expect(
			renderMixWav({
				outputPath,
				render: async (wavPath) => {
					await writeFile(outputPath, "existing");
					await writeFile(wavPath, Buffer.alloc(bytes));
					return result;
				},
			})
		).rejects.toThrow();
		expect(await readFile(outputPath, "utf8")).toBe("existing");
		expect(await readdir(root)).toEqual(["review.wav"]);
	});
	it("does not publish an old editor response or a truncated write", async () => {
		await expect(
			renderMixWav({
				outputPath,
				render: async () => ({ success: true, loudness }),
			})
		).rejects.toThrow("stereo WAV");
		await expect(
			renderMixWav({
				outputPath,
				render: async (wavPath) => {
					await writeFile(wavPath, Buffer.alloc(bytes - 4));
					return result;
				},
			})
		).rejects.toThrow("Incomplete");
		expect(await readdir(root)).toEqual([]);
	});
	it("rejects non-WAV paths and relative names", async () => {
		for (const value of [
			false,
			"relative.wav",
			join(root, "movie.mp4"),
			join(root, "abc\0.wav"),
		]) {
			await expect(checkMixDestination({ outputPath: value })).rejects.toThrow(
				"absolute"
			);
		}
	});
});
