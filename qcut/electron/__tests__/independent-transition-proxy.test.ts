// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { getJianyingTimelineTransitionPreview } from "../jianying-transition/timeline-preview-cache";
import { getJianyingTransitionPreviewCacheDir } from "../jianying-transition/preview-cache-path";
import { jianyingTransitionPreviewCacheTestUtils } from "../jianying-transition/preview-cache";
import * as presets from "../native-pipeline/transitions/independent-presets";

const storage = vi.hoisted(() => ({ directory: "" }));
vi.mock("electron", () => ({
	app: { getPath: () => storage.directory, isPackaged: false },
}));
vi.mock("../jianying-transition/runtime-discovery", () => ({
	inspectJianyingTransitionRuntime: vi.fn(() => {
		throw new Error("Private runtime disabled");
	}),
}));

const tools = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`${process.platform}-${process.arch}`
);
const ffmpeg = path.join(tools, "ffmpeg");
const ffprobe = path.join(tools, "ffprobe");

it.skipIf(!existsSync(ffmpeg) || !existsSync(ffprobe))(
	"creates the first page preview with no catalog cache and reuses it",
	async () => {
		storage.directory = mkdtempSync(path.join(tmpdir(), "qcut-cold-proxy-"));
		try {
			const inputPath = path.join(storage.directory, "clip.mp4");
			execFileSync(ffmpeg, [
				"-v",
				"error",
				"-f",
				"lavfi",
				"-i",
				"testsrc2=s=320x180:d=1:r=30",
				"-c:v",
				"libx264",
				inputPath,
			]);
			const source = {
				inputPath,
				kind: "video" as const,
				sourceStart: 0,
				playbackRate: 1,
				reverse: false,
			};
			const request = {
				presetId: presets.PAGE_TURN.nativeId,
				packageHash: presets.PAGE_TURN.packageHash,
				duration: 0.5,
				width: 320,
				height: 180,
				fps: 30,
				inputA: { ...source, sourceDuration: 7 / 30 },
				inputB: { ...source, sourceDuration: 8 / 30 },
			};
			const cache = getJianyingTransitionPreviewCacheDir();
			expect(existsSync(cache)).toBe(false);
			const first = await getJianyingTimelineTransitionPreview({ request });
			expect(first.cached).toBe(false);
			const files = readdirSync(cache);
			expect(files).toHaveLength(1);
			const count = execFileSync(
				ffprobe,
				[
					"-v",
					"error",
					"-count_frames",
					"-show_entries",
					"stream=nb_read_frames",
					"-of",
					"csv=p=0",
					path.join(cache, files[0]),
				],
				{ encoding: "utf8" }
			);
			expect(count.trim()).toBe("15");
			const next = await getJianyingTimelineTransitionPreview({ request });
			expect(next).toMatchObject({
				cached: true,
				previewUrl: first.previewUrl,
			});

			const previous = vi
				.spyOn(presets, "resolveIndependentTimelinePreset")
				.mockReturnValue(undefined);
			try {
				await expect(
					getJianyingTimelineTransitionPreview({ request })
				).rejects.toThrow("Private runtime disabled");
			} finally {
				previous.mockRestore();
			}
		} finally {
			rmSync(storage.directory, { recursive: true, force: true });
		}
	},
	30000
);

it("keeps a previous engine's smoke card out of the independent preview cache", () => {
	const { buildPreviewCacheKey } = jianyingTransitionPreviewCacheTestUtils;
	const preset = presets.resolveIndependentPreset({ value: "smoke" });
	if (!preset) throw new Error("Smoke missing from independent catalog");
	const request = {
		presetId: preset.nativeId,
		packageHash: preset.packageHash,
	};
	const current = buildPreviewCacheKey(request);
	const previous = vi
		.spyOn(presets, "resolveIndependentTimelinePreset")
		.mockReturnValue(undefined);
	try {
		expect(buildPreviewCacheKey(request)).not.toBe(current);
	} finally {
		previous.mockRestore();
	}
	expect(buildPreviewCacheKey(request)).toBe(current);
});
