// @vitest-environment node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildExportSegmentScaleFilter } from "../claude/handlers/claude-export-handler/export-engine";
import {
	buildExportSegmentEncodeArgs,
	buildExportSegmentInputArgs,
	planSegmentPictureRead,
} from "../claude/handlers/claude-export-handler/export-segment-encode";
import type { ExportSegment } from "../claude/handlers/claude-export-handler/types";
import { getFFmpegPath } from "../ffmpeg/paths";
import type { SegmentTransform } from "../ffmpeg/segment-transform-filter";

/**
 * A joined clip's crop and flips, through the real FFmpeg and the segment
 * encode's own commands. The source is white on its left half and black on
 * its right, with a grey band along its top quarter, so that a mirror in
 * either direction and a cut from any side can be told apart.
 */

const ffmpeg = getFFmpegPath();
const ffmpegRuns =
	spawnSync(ffmpeg, ["-version"], { timeout: 10_000 }).status === 0;
const tempDir = path.resolve(
	__dirname,
	"../../.tmp/segment-crop-flip-real-test"
);
const W = 128;
const H = 72;
const IDENTITY: SegmentTransform = {
	x: 0,
	y: 0,
	rotationDegrees: 0,
	scaleX: 1,
	scaleY: 1,
	opacity: 1,
};
const WHITE = 255;
const BLACK = 0;
const GREY = 128;
/** The encode moves a flat area's level by a few steps at most. */
const TOLERANCE = 8;

function run(args: string[], encoding?: "utf8"): Buffer | string {
	const result = spawnSync(
		ffmpeg,
		["-hide_banner", "-nostats", "-loglevel", "error", ...args],
		{ encoding, timeout: 120_000, maxBuffer: 64 * 1024 * 1024 }
	);
	if (result.status !== 0) throw new Error(String(result.stderr));
	return result.stdout;
}

describe.skipIf(!ffmpegRuns)("joined clip crop and flip", () => {
	let sourcePath = "";

	/** The first frame of the segment `transform` gives, as grey levels. */
	function firstFrame(name: string, transform: SegmentTransform): Buffer {
		const segment: ExportSegment = {
			elementId: "clip",
			trackId: "track",
			trackOrder: 0,
			elementOrder: 0,
			sourcePath,
			startTime: 0,
			duration: 0.5,
			trimStart: 0,
			sourceId: "media",
			fitMode: "cover",
			transform,
		};
		const settings = {
			width: W,
			height: H,
			fps: 30,
			codec: "libx264",
			bitrate: "4M",
		};
		const read = planSegmentPictureRead({ segment });
		const outputPath = path.join(tempDir, name);
		run(
			buildExportSegmentEncodeArgs({
				inputArgs: buildExportSegmentInputArgs({ segment, read }),
				scaleFilter: buildExportSegmentScaleFilter({ segment, settings }),
				segment,
				settings,
				audio: null,
				outputPath,
				read,
			})
		);
		return run([
			"-i",
			outputPath,
			"-frames:v",
			"1",
			"-f",
			"rawvideo",
			"-pix_fmt",
			"gray",
			"-",
		]) as Buffer;
	}

	/** Checks the level at points given as fractions of the canvas. */
	function expectLevels(
		frame: Buffer,
		points: Array<[x: number, y: number, level: number]>
	) {
		for (const [x, y, level] of points) {
			const actual = frame[Math.floor(y * H) * W + Math.floor(x * W)];
			expect(
				Math.abs(actual - level),
				`at ${x}, ${y}: ${actual} for ${level}`
			).toBeLessThanOrEqual(TOLERANCE);
		}
	}

	beforeAll(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
		fs.mkdirSync(tempDir, { recursive: true });
		sourcePath = path.join(tempDir, "pattern.mp4");
		run([
			"-y",
			"-f",
			"lavfi",
			"-i",
			[
				`color=c=black:s=${W}x${H}:r=30:d=1`,
				`drawbox=x=0:y=0:w=${W / 2}:h=${H}:color=white:t=fill`,
				`drawbox=x=0:y=0:w=${W}:h=${H / 4}:color=gray:t=fill`,
				"format=yuv420p",
			].join(","),
			"-c:v",
			"libx264",
			"-preset",
			"ultrafast",
			"-crf",
			"0",
			sourcePath,
		]);
	});

	afterAll(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
	});

	it("draws the pattern as it is without a crop or a flip", () => {
		expectLevels(firstFrame("plain.mov", IDENTITY), [
			[0.25, 0.6, WHITE],
			[0.75, 0.6, BLACK],
			[0.25, 0.1, GREY],
			[0.75, 0.1, GREY],
		]);
	});

	it("covers both edges after a quarter turn", () => {
		expectLevels(
			firstFrame("turned.mov", { ...IDENTITY, rotationDegrees: 90 }),
			[
				[0.05, 0.2, WHITE],
				[0.05, 0.8, BLACK],
				[0.95, 0.2, GREY],
				[0.95, 0.8, GREY],
			]
		);
	});

	it("mirrors left to right", () => {
		expectLevels(
			firstFrame("hflip.mov", { ...IDENTITY, flipHorizontal: true }),
			[
				[0.25, 0.6, BLACK],
				[0.75, 0.6, WHITE],
				[0.5, 0.1, GREY],
			]
		);
	});

	it("mirrors top to bottom", () => {
		expectLevels(firstFrame("vflip.mov", { ...IDENTITY, flipVertical: true }), [
			[0.25, 0.4, WHITE],
			[0.75, 0.4, BLACK],
			[0.25, 0.9, GREY],
			[0.25, 0.1, WHITE],
		]);
	});

	it("leaves black where a side is cut away", () => {
		// A quarter from the left: half of the white is gone, and of the band.
		expectLevels(
			firstFrame("crop.mov", {
				...IDENTITY,
				crop: { top: 0, right: 0, bottom: 0, left: 0.25 },
			}),
			[
				[0.12, 0.6, BLACK],
				[0.12, 0.1, BLACK],
				[0.37, 0.6, WHITE],
				[0.37, 0.1, GREY],
				[0.75, 0.1, GREY],
			]
		);
		// The band, from the top, and a third from the bottom.
		expectLevels(
			firstFrame("crop-rows.mov", {
				...IDENTITY,
				crop: { top: 0.25, right: 0, bottom: 1 / 3, left: 0 },
			}),
			[
				[0.25, 0.1, BLACK],
				[0.25, 0.45, WHITE],
				[0.25, 0.8, BLACK],
			]
		);
	});

	it("cuts in the picture's own frame, before it is flipped", () => {
		// The picture's left quarter is cut, then the picture is mirrored: the
		// black strip is on the right.
		expectLevels(
			firstFrame("crop-hflip.mov", {
				...IDENTITY,
				flipHorizontal: true,
				crop: { top: 0, right: 0, bottom: 0, left: 0.25 },
			}),
			[
				[0.88, 0.6, BLACK],
				[0.88, 0.1, BLACK],
				[0.63, 0.6, WHITE],
				[0.25, 0.6, BLACK],
				[0.25, 0.1, GREY],
			]
		);
	});

	it("flips before it scales and moves", () => {
		// Half size, moved a quarter of the canvas to the right: the mirrored
		// picture covers x 0.5–1.0, its white half x 0.75–1.0.
		expectLevels(
			firstFrame("hflip-moved.mov", {
				...IDENTITY,
				flipHorizontal: true,
				scaleX: 0.5,
				scaleY: 0.5,
				x: W / 4,
			}),
			[
				[0.88, 0.6, WHITE],
				[0.62, 0.6, BLACK],
				[0.25, 0.6, BLACK],
				[0.88, 0.3, GREY],
			]
		);
	});
});
