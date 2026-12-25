// @vitest-environment node
import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { openPlayerAudio } from "../qcut-independent-effect/player-audio.js";
import {
	PLAYER_RATE,
	PLAYER_WINDOW,
	playerAnalyzer,
	spectrumBands,
	spectrumEnd,
} from "../qcut-independent-effect/player-spectrum.js";

const media = vi.hoisted(() => ({
	probeVideoSource: vi.fn(),
	startFilterLabFfmpeg: vi.fn(),
}));
vi.mock("../native-pipeline/filters/filter-lab-media.js", () => media);

const frameRate = 30000 / 1001;
const first = 87;
const end = first + 7;
const settings = { inputPath: "movie.mov", frameRate, first, end };

async function open({
	packets,
	signal = new AbortController().signal,
}: {
	packets: Buffer[];
	signal?: AbortSignal;
}) {
	const close = vi.fn();
	media.probeVideoSource.mockResolvedValueOnce({ hasAudio: true });
	media.startFilterLabFfmpeg.mockReturnValueOnce({
		process: { stdin: { end: close }, stdout: Readable.from(packets) },
		completion: Promise.resolve(),
	});
	const reader = await openPlayerAudio({ ...settings, signal });
	expect(close).toHaveBeenCalledOnce();
	if (!reader) throw new Error("Expected an audio stream");
	return reader;
}

describe("player audio stream", () => {
	it("does not spawn a decoder for silent video", async () => {
		media.probeVideoSource.mockResolvedValueOnce({ hasAudio: false });
		const signal = new AbortController().signal;
		const count = media.startFilterLabFfmpeg.mock.calls.length;
		expect(await openPlayerAudio({ ...settings, signal })).toBeUndefined();
		expect(media.startFilterLabFfmpeg).toHaveBeenCalledTimes(count);
	});
	it("matches a full read after a fractional-rate seek and split samples", async () => {
		const offset = spectrumEnd({ seconds: first / frameRate }) - PLAYER_WINDOW;
		const length = spectrumEnd({ seconds: (end - 1) / frameRate });
		const samples = new Float32Array(length);
		for (const index of [
			offset,
			offset + 1,
			offset + PLAYER_WINDOW - 1,
			length - 1,
		]) {
			samples[index] = 0.8;
		}
		const reference = playerAnalyzer({
			read: (stop) => spectrumBands({ samples, end: stop }),
		});
		const data = Buffer.from(samples.buffer, offset * 4);
		const reader = await open({
			packets: [
				data.subarray(0, 3),
				data.subarray(3, PLAYER_WINDOW * 4 + 1),
				data.subarray(PLAYER_WINDOW * 4 + 1, -1),
				data.subarray(-1),
			],
		});
		const args = media.startFilterLabFfmpeg.mock.lastCall?.[0].args as string[];
		expect(args[args.indexOf("-ss") + 1]).toEqual(String(offset / PLAYER_RATE));
		expect(args[args.indexOf("-t") + 1]).toEqual(
			String((length - offset) / PLAYER_RATE)
		);
		const frames = Array.from({ length: end - first }, (_, frame) => frame);
		await frames.reduce(async (previous, frame) => {
			await previous;
			expect(await reader.sample({ frame })).toEqual(
				reference({ frame, frameRate, first })
			);
		}, Promise.resolve());
	});
	it("zero pads an early end but rejects partial floats", async () => {
		const silent = await open({ packets: [] });
		const bands = await silent.sample({ frame: 0 });
		expect(bands.every((value) => value === 0)).toBe(true);
		const broken = await open({ packets: [Buffer.alloc(5)] });
		await expect(broken.sample({ frame: 0 })).rejects.toThrow(/Truncated/);
	});
	it("rejects a skipped frame and stops reading on cancellation", async () => {
		const controller = new AbortController();
		const reader = await open({ packets: [], signal: controller.signal });
		await expect(reader.sample({ frame: 1 })).rejects.toThrow(/sequential/);
		controller.abort();
		await expect(reader.sample({ frame: 0 })).rejects.toMatchObject({
			name: "AbortError",
		});
	});
});
