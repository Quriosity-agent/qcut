import { constants } from "node:fs";
import {
	copyFile,
	link,
	lstat,
	mkdir,
	mkdtemp,
	rm,
	stat,
} from "node:fs/promises";
import { dirname, extname, isAbsolute, join } from "node:path";
import type { ClaudeAudioMixResponse } from "../../types/claude-audio-mix-api.js";
import { HttpError } from "../utils/http-router.js";

export async function checkMixDestination({
	outputPath,
}: {
	outputPath: unknown;
}): Promise<string> {
	if (
		typeof outputPath !== "string" ||
		!isAbsolute(outputPath) ||
		extname(outputPath).toLowerCase() !== ".wav" ||
		outputPath.includes("\0")
	)
		throw new HttpError(400, "outputPath must be an absolute .wav file path");
	try {
		await lstat(outputPath);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return outputPath;
		throw error;
	}
	throw new HttpError(
		409,
		"The WAV destination already exists. Choose a new file."
	);
}

export async function renderMixWav({
	outputPath,
	render,
}: {
	outputPath: string;
	render: (wavPath: string) => Promise<ClaudeAudioMixResponse>;
}) {
	const directory = dirname(outputPath);
	await mkdir(directory, { recursive: true });
	const staging = await mkdtemp(join(directory, ".qcut-wav-"));
	try {
		const wavPath = join(staging, "mix.wav");
		const { loudness, audio } = await render(wavPath);
		if (
			!audio ||
			!loudness ||
			!Number.isSafeInteger(audio.samples) ||
			audio.samples < 1 ||
			audio.channels !== 2 ||
			audio.sampleRate !== 48000
		)
			throw new Error("The editor did not return a stereo WAV mix");
		const { size: fileSize } = await stat(wavPath);
		if (fileSize !== 44 + audio.samples * audio.channels * 4)
			throw new Error("Incomplete float WAV from the editor");
		// A second request may have claimed the same output while the mix was rendering.
		try {
			await link(wavPath, outputPath);
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code;
			if (
				!code ||
				![
					"ENOTSUP",
					"EOPNOTSUPP",
					"ENOSYS",
					"EPERM",
					"EXDEV",
					"EINVAL",
				].includes(code)
			)
				throw error;
			await copyFile(wavPath, outputPath, constants.COPYFILE_EXCL);
		}
		return {
			loudness: { ...loudness, engine: "browser" as const },
			audio: { ...audio, outputPath, fileSize },
		};
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}
