// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	probeFilterLabMedia,
	probeVideoSource,
} from "../native-pipeline/filters/filter-lab-media.js";

vi.mock("../ffmpeg/paths.js", () => ({
	getFFprobePath: async () => "ffprobe",
}));
vi.mock("node:child_process", () => ({
	execFile: (
		_exe: string,
		_args: string[],
		_options: unknown,
		done: (error: null, result: { stdout: string }) => void
	) =>
		done(null, {
			stdout: JSON.stringify({
				streams: [
					{
						codec_type: "video",
						width: 7680,
						height: 4320,
						avg_frame_rate: "24/1",
						duration: "2",
					},
				],
			}),
		}),
	spawn: vi.fn(),
}));

describe("source dimensions", () => {
	it("allows an 8K effect source for downscaling while maintaining filter lab limits", async () => {
		const options = {
			filePath: "large.mov",
			signal: new AbortController().signal,
		};
		await expect(probeVideoSource(options)).resolves.toMatchObject({
			width: 7680,
			height: 4320,
			frameRate: 24,
			duration: 2,
		});
		await expect(probeFilterLabMedia(options)).rejects.toThrow(/16 megapixels/);
	});
});
