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
import {
	buildOpacityTrackFilter,
	type SegmentTransform,
} from "../ffmpeg/segment-transform-filter";

/**
 * Opacity keyframes of a joined clip, through the real FFmpeg and the
 * segment encode's own commands: a white picture comes out at the level
 * each output frame's time falls on. White at level L is luma 16 + 219·L in
 * the limited range the export writes.
 */

const ffmpeg = getFFmpegPath();
/** A staged binary or one on the PATH: either runs, a missing one does not. */
const ffmpegRuns =
	spawnSync(ffmpeg, ["-version"], { timeout: 10_000 }).status === 0;
const tempDir = path.resolve(
	__dirname,
	"../../.tmp/segment-opacity-keyframes-real-test"
);
const IDENTITY: SegmentTransform = {
	x: 0,
	y: 0,
	rotationDegrees: 0,
	scaleX: 1,
	scaleY: 1,
	opacity: 1,
};
/** Level 1 until 1 s, down a straight line to 0.2 at 2 s, 0.2 from there. */
const FADE: SegmentTransform = {
	...IDENTITY,
	opacityKeyframes: [
		{ timeSeconds: 1, value: 1 },
		{ timeSeconds: 2, value: 0.2 },
	],
};
const FPS = 30;
/** The encode and the way through RGB and back move a level by under two steps. */
const LUMA_TOLERANCE = 2;

function run(args: string[]): string {
	const result = spawnSync(
		ffmpeg,
		["-hide_banner", "-nostats", "-loglevel", "error", ...args],
		{ encoding: "utf8", timeout: 120_000 }
	);
	if (result.status !== 0) throw new Error(result.stderr);
	return result.stdout;
}

/** The mean luma of every frame `input` (and an optional filter) gives. */
function frameLumas(inputArgs: string[], videoFilter?: string): number[] {
	const stats = "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-";
	const printed = run([
		...inputArgs,
		"-vf",
		videoFilter ? `${videoFilter},format=yuv420p,${stats}` : stats,
		"-f",
		"null",
		"-",
	]);
	return [...printed.matchAll(/YAVG=([0-9.]+)/g)].map((match) =>
		Number(match[1])
	);
}

function fadeLevelAt(time: number): number {
	if (time < 1) return 1;
	if (time >= 2) return 0.2;
	return 1 - 0.8 * (time - 1);
}

function whiteLuma(level: number): number {
	return 16 + 219 * level;
}

describe.skipIf(!ffmpegRuns)("joined clip opacity keyframes", () => {
	/** A source made by lavfi, written without loss. */
	function makeSource(name: string, lavfi: string): string {
		const file = path.join(tempDir, name);
		run([
			"-y",
			"-f",
			"lavfi",
			"-i",
			lavfi,
			...(name.endsWith(".png")
				? ["-frames:v", "1"]
				: ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "0"]),
			file,
		]);
		return file;
	}

	/** Encodes `segment` as the export does and returns its file. */
	function encodeSegment(
		name: string,
		overrides: Partial<ExportSegment> & Pick<ExportSegment, "sourcePath">
	): string {
		const segment: ExportSegment = {
			elementId: "clip",
			trackId: "track",
			trackOrder: 0,
			elementOrder: 0,
			startTime: 0,
			duration: 3,
			trimStart: 0,
			sourceId: "media",
			fitMode: "cover",
			transform: FADE,
			...overrides,
		};
		const settings = {
			width: 64,
			height: 36,
			fps: FPS,
			codec: "libx264",
			bitrate: "2M",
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
		return outputPath;
	}

	/** Every frame of the encoded segment is white at the level `levelAt` gives its time. */
	function expectLevels(
		file: string,
		frameCount: number,
		levelAt: (time: number) => number = fadeLevelAt
	) {
		const lumas = frameLumas(["-i", file]);
		expect(lumas).toHaveLength(frameCount);
		for (const [frame, luma] of lumas.entries()) {
			expect(
				Math.abs(luma - whiteLuma(levelAt(frame / FPS))),
				`output frame ${frame}`
			).toBeLessThan(LUMA_TOLERANCE);
		}
	}

	const white = (rate: string, seconds: number) =>
		`color=c=white:s=64x36:r=${rate}:d=${seconds},format=yuv420p`;

	beforeAll(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
		fs.mkdirSync(tempDir, { recursive: true });
	});

	afterAll(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
	});

	it("gives every output frame the level its time falls on", () => {
		const file = encodeSegment("plain.mov", {
			sourcePath: makeSource("white-30.mp4", white("30", 3)),
		});
		expectLevels(file, 90);
		// The fade is there at all: full level before, 0.2 after.
		const lumas = frameLumas(["-i", file]);
		expect(lumas[0]).toBeGreaterThan(232);
		expect(lumas[89]).toBeLessThan(63);
	});

	it("fades a 29.97 fps clip on a 30 fps timeline frame for frame", () => {
		// The source runs a thousandth slower, so one output frame repeats the
		// source frame before it. Drawn on the source's frames, the repeat kept
		// that frame's level and every later frame was most of a frame behind.
		expectLevels(
			encodeSegment("ntsc.mov", {
				sourcePath: makeSource("white-2997.mp4", white("30000/1001", 3)),
			}),
			90
		);
	});

	it("goes on fading a frame the export holds", () => {
		// One source frame a second, as a screen recording holds a still
		// screen: each is thirty output frames, and each of those has its own
		// level.
		expectLevels(
			encodeSegment("held.mov", {
				sourcePath: makeSource("white-1.mp4", white("1", 3)),
			}),
			90
		);
	});

	it("goes on fading the last frame of a source that ends early", () => {
		expectLevels(
			encodeSegment("short.mov", {
				sourcePath: makeSource("white-short.mp4", white("30", 1)),
			}),
			90
		);
	});

	it("fades a still", () => {
		expectLevels(
			encodeSegment("still.mov", {
				sourcePath: makeSource("white.png", white("1", 1)),
				isImage: true,
			}),
			90
		);
	});

	it("reads keyframes on the timeline's clock for a retimed clip", () => {
		// Three seconds of source at twice the speed are a second and a half
		// of the timeline; the fade is from 0.5 s to 1 s of it.
		expectLevels(
			encodeSegment("retimed.mov", {
				sourcePath: makeSource("white-30-retimed.mp4", white("30", 3)),
				duration: 1.5,
				playbackRate: 2,
				transform: {
					...IDENTITY,
					opacityKeyframes: [
						{ timeSeconds: 0.5, value: 1 },
						{ timeSeconds: 1, value: 0.2 },
					],
				},
			}),
			45,
			(time) => fadeLevelAt(time * 2)
		);
	});

	it("fades behind frame interpolation", () => {
		expectLevels(
			encodeSegment("interpolated.mov", {
				sourcePath: makeSource("white-15.mp4", white("15", 3)),
				frameInterpolation: "blend",
			}),
			90
		);
	});

	it("fades the moved picture, not the canvas around it", () => {
		// A quarter of the canvas is uncovered by the move and stays black.
		const lumas = frameLumas([
			"-i",
			encodeSegment("moved.mov", {
				sourcePath: makeSource("white-30-moved.mp4", white("30", 3)),
				transform: { ...FADE, x: 16 },
			}),
		]);
		expect(lumas).toHaveLength(90);
		for (const [frame, luma] of lumas.entries()) {
			const expected = 0.75 * whiteLuma(fadeLevelAt(frame / FPS)) + 0.25 * 16;
			expect(Math.abs(luma - expected), `output frame ${frame}`).toBeLessThan(
				LUMA_TOLERANCE
			);
		}
	});

	it("gives a keyframed level the pixels of the same static level", () => {
		const sourcePath = makeSource(
			"pattern.mp4",
			"testsrc2=s=64x36:r=30:d=0.5,format=yuv420p"
		);
		const digest = (name: string, transform: SegmentTransform) =>
			run([
				"-i",
				encodeSegment(name, { sourcePath, duration: 0.5, transform }),
				"-f",
				"md5",
				"-",
			]).trim();
		const keyframed = digest("level-keyframed.mov", {
			...IDENTITY,
			opacityKeyframes: [
				{ timeSeconds: 0, value: 0.4 },
				{ timeSeconds: 0.3, value: 0.4 },
			],
		});
		expect(keyframed).toMatch(/^MD5=[0-9a-f]{32}$/);
		expect(keyframed).toBe(
			digest("level-static.mov", { ...IDENTITY, opacity: 0.4 })
		);
	});

	it("keeps each frame's own level behind a filter that hands on several at once", () => {
		// minterpolate hands on four frames for each one it reads here. With
		// the mixer written after sendcmd, all four came out at the last one's
		// level. The segment encode puts nothing of the kind ahead of the
		// stage; this holds the stage to being right wherever it stands.
		const lumas = frameLumas(
			["-f", "lavfi", "-i", white("15", 3)],
			`minterpolate=fps=60:mi_mode=blend,${buildOpacityTrackFilter({
				keyframes: FADE.opacityKeyframes ?? [],
			})}`
		);
		expect(lumas.length).toBeGreaterThan(150);
		for (const [frame, luma] of lumas.entries()) {
			expect(
				Math.abs(luma - whiteLuma(fadeLevelAt(frame / 60))),
				`frame ${frame}`
			).toBeLessThan(LUMA_TOLERANCE);
		}
	});
});
