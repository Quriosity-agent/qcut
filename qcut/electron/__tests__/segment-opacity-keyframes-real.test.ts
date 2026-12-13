// @vitest-environment node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getFFmpegPath } from "../ffmpeg/paths";
import {
	buildSegmentTransformFilter,
	type SegmentTransform,
} from "../ffmpeg/segment-transform-filter";

/**
 * Opacity keyframes of a joined clip, through the real FFmpeg: a white
 * picture comes out at the level each frame falls on. White at level L is
 * luma 16 + 219·L in the limited range the test reads.
 */

const ffmpeg = getFFmpegPath();
const IDENTITY: SegmentTransform = {
	x: 0,
	y: 0,
	rotationDegrees: 0,
	scaleX: 1,
	scaleY: 1,
	opacity: 1,
};
/** Three seconds of white at 15 fps. */
const WHITE = "color=c=white:s=64x36:r=15:d=3,format=yuv420p";
/** Rounding through RGB and back moves a level by under one step. */
const LUMA_TOLERANCE = 1.5;

function run(args: string[]): string {
	const result = spawnSync(
		ffmpeg,
		["-hide_banner", "-nostats", "-loglevel", "error", ...args],
		{ encoding: "utf8" }
	);
	if (result.status !== 0) throw new Error(result.stderr);
	return result.stdout;
}

/** Every frame `videoFilter` gives of `source`: its time and mean luma. */
function frameLumas(
	videoFilter: string,
	source = WHITE
): Array<{ time: number; luma: number }> {
	const printed = run([
		"-f",
		"lavfi",
		"-i",
		source,
		"-vf",
		`${videoFilter},format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`,
		"-f",
		"null",
		"-",
	]);
	const frames: Array<{ time: number; luma: number }> = [];
	let time = Number.NaN;
	for (const line of printed.split("\n")) {
		const stamp = /pts_time:([0-9.]+)/.exec(line);
		if (stamp) time = Number(stamp[1]);
		const luma = /YAVG=([0-9.]+)/.exec(line);
		if (luma) frames.push({ time, luma: Number(luma[1]) });
	}
	return frames;
}

/** Level 1 until 1 s, down a straight line to 0.2 at 2 s, 0.2 from there. */
function fadeLevelAt(time: number): number {
	if (time < 1) return 1;
	if (time >= 2) return 0.2;
	return 1 - 0.8 * (time - 1);
}

function whiteLuma(level: number): number {
	return 16 + 219 * level;
}

const FADE: SegmentTransform = {
	...IDENTITY,
	opacityKeyframes: [
		{ timeSeconds: 1, value: 1 },
		{ timeSeconds: 2, value: 0.2 },
	],
};

describe.skipIf(!existsSync(ffmpeg))("joined clip opacity keyframes", () => {
	it("gives every frame the level its time falls on", () => {
		const frames = frameLumas(
			buildSegmentTransformFilter({
				transform: FADE,
				width: 64,
				height: 36,
				fps: 15,
			})
		);
		expect(frames).toHaveLength(45);
		for (const { time, luma } of frames) {
			expect(
				Math.abs(luma - whiteLuma(fadeLevelAt(time))),
				`frame at ${time} s`
			).toBeLessThan(LUMA_TOLERANCE);
		}
		// The fade is there at all: full level before, 0.2 after.
		expect(frames[0].luma).toBeGreaterThan(233);
		expect(frames[44].luma).toBeLessThan(62);
	});

	it("keeps each frame's own level behind a filter that hands on several at once", () => {
		// minterpolate, as frame interpolation runs it ahead of the transform,
		// hands on four frames for each one it reads here. With the mixer
		// written after sendcmd, all four came out at the last one's level.
		const frames = frameLumas(
			`minterpolate=fps=60:mi_mode=blend,${buildSegmentTransformFilter({
				transform: FADE,
				width: 64,
				height: 36,
				fps: 60,
			})}`
		);
		expect(frames.length).toBeGreaterThan(150);
		for (const { time, luma } of frames) {
			expect(
				Math.abs(luma - whiteLuma(fadeLevelAt(time))),
				`frame at ${time} s`
			).toBeLessThan(LUMA_TOLERANCE);
		}
	});

	it("gives a frame the level of the output frame it is shown on", () => {
		// A 29.97 fps clip on a 30 fps timeline, cut the way a segment is: its
		// time a millisecond early, then each output frame the source frame on
		// screen at its time. Read at their own times, the frames of the fade
		// came out most of an output frame brighter than the preview's.
		const frames = frameLumas(
			[
				"settb=AVTB",
				"setpts=PTS-1000",
				buildSegmentTransformFilter({
					transform: FADE,
					width: 64,
					height: 36,
					fps: 30,
				}),
				"fps=30:start_time=0:round=up",
			].join(","),
			"color=c=white:s=64x36:r=30000/1001:d=3,format=yuv420p"
		);
		expect(frames.length).toBeGreaterThanOrEqual(89);
		// The output frame a source frame is first shown on. The source runs
		// a thousandth slower, so one output frame (31) repeats the frame
		// before it, at that frame's level; every other one has its own.
		const firstShownOn = (sourceFrame: number) =>
			Math.ceil(((sourceFrame * 1001) / 30_000 - 0.001) * 30 - 0.000_001);
		let sourceFrame = 0;
		for (const [frame, { luma }] of frames.entries()) {
			while (firstShownOn(sourceFrame + 1) <= frame) sourceFrame += 1;
			const level = fadeLevelAt(firstShownOn(sourceFrame) / 30);
			expect(
				Math.abs(luma - whiteLuma(level)),
				`output frame ${frame}`
			).toBeLessThan(LUMA_TOLERANCE);
		}
		expect(firstShownOn(40)).toBe(41);
	});

	it("reads keyframe times on the source clock of a retimed clip", () => {
		// At twice the speed the half second from 0.5 s of the timeline is the
		// second from 1 s of the source, and a 30 fps export shows each of the
		// source's 15 frames a second on a frame of its own.
		const frames = frameLumas(
			buildSegmentTransformFilter({
				transform: {
					...IDENTITY,
					opacityKeyframes: [
						{ timeSeconds: 0.5, value: 1 },
						{ timeSeconds: 1, value: 0.2 },
					],
				},
				width: 64,
				height: 36,
				playbackRate: 2,
				fps: 30,
			})
		);
		for (const { time, luma } of frames) {
			expect(
				Math.abs(luma - whiteLuma(fadeLevelAt(time))),
				`frame at ${time} s`
			).toBeLessThan(LUMA_TOLERANCE);
		}
	});

	it("fades the moved picture, not the canvas around it", () => {
		// A quarter of the canvas is uncovered by the move and stays black.
		const frames = frameLumas(
			buildSegmentTransformFilter({
				transform: { ...FADE, x: 16 },
				width: 64,
				height: 36,
				fps: 15,
			})
		);
		for (const { time, luma } of frames) {
			const expected = 0.75 * whiteLuma(fadeLevelAt(time)) + 0.25 * 16;
			expect(Math.abs(luma - expected), `frame at ${time} s`).toBeLessThan(
				LUMA_TOLERANCE
			);
		}
	});

	it("gives a keyframed level the pixels of the same static level", () => {
		const pattern = "testsrc2=s=64x36:r=15:d=0.4,format=yuv420p";
		const digest = (transform: SegmentTransform) =>
			run([
				"-f",
				"lavfi",
				"-i",
				pattern,
				"-vf",
				`${buildSegmentTransformFilter({ transform, width: 64, height: 36, fps: 15 })},format=yuv420p`,
				"-f",
				"md5",
				"-",
			]).trim();
		const keyframed = digest({
			...IDENTITY,
			opacityKeyframes: [
				{ timeSeconds: 0, value: 0.4 },
				{ timeSeconds: 0.2, value: 0.4 },
			],
		});
		expect(keyframed).toMatch(/^MD5=[0-9a-f]{32}$/);
		expect(keyframed).toBe(digest({ ...IDENTITY, opacity: 0.4 }));
	});
});
