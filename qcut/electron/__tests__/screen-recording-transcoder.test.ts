import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finalizeRecordingOutput } from "../screen-recording-handler/transcoder.js";

vi.mock("electron", () => ({}));
vi.mock("../screen-recording-handler/logger.js", () => ({
	log: { warn: vi.fn() },
}));
vi.mock("../ffmpeg/utils.js", () => ({
	getFFmpegPath: () => {
		throw new Error("FFmpeg unavailable");
	},
}));

// The first 64 bytes of a Chromium 4K H.264 capture.
const MATROSKA =
	"1a45dfa3a34286810142f7810142f2810442f381084282886d6174726f736b6142878104428581021853806701ffffffffffffff1549a966992ad7b1830f4240";
const WEBM = "1a45dfa3874282847765626d";
const DOC_TYPE = "4282886d6174726f736b61";

describe("screen recording fallback after failed MP4 conversion", () => {
	let directory: string;
	beforeEach(async () => {
		directory = await mkdtemp(join(tmpdir(), "qcut-transcoder-"));
	});
	afterEach(async () => {
		await rm(directory, { recursive: true, force: true });
	});

	async function finalize({ hex }: { hex: string }) {
		const captureFilePath = join(directory, "recording-123.capture.webm");
		const bytes = Buffer.from(hex, "hex");
		await writeFile(captureFilePath, bytes);
		const result = await finalizeRecordingOutput({
			sessionData: {
				captureFilePath,
				filePath: join(directory, "recording.mp4"),
				outputFormat: "mp4",
			},
		});
		expect(await readFile(result)).toEqual(bytes);
		return result;
	}

	it.each([
		{ name: "Matroska", hex: MATROSKA, extension: "mkv" },
		{ name: "WebM", hex: WEBM, extension: "webm" },
		{ name: "truncated header", hex: MATROSKA.slice(0, 54), extension: "webm" },
		{ name: "bare marker", hex: DOC_TYPE, extension: "webm" },
		{
			name: "marker after EBML header",
			hex: `1a45dfa380${DOC_TYPE}`,
			extension: "webm",
		},
		{
			name: "marker inside Void data",
			hex: `1a45dfa38dec8b${DOC_TYPE}`,
			extension: "webm",
		},
		{ name: "empty recording", hex: "", extension: "webm" },
	])("preserves $name as .$extension", async ({ hex, extension }) => {
		expect(await finalize({ hex })).toBe(
			join(directory, `recording.${extension}`)
		);
	});

	it.each([
		{ hex: MATROSKA, extension: "mkv" },
		{ hex: WEBM, extension: "webm" },
	])("does not overwrite an existing .$extension recording", async ({
		hex,
		extension,
	}) => {
		const existing = join(directory, `recording.${extension}`);
		await writeFile(existing, "original");
		const result = await finalize({ hex });
		expect(result).toBe(join(directory, `recording-123.capture.${extension}`));
		expect(await readFile(existing, "utf8")).toBe("original");
	});
});
