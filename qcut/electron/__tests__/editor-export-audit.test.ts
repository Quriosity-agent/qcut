import { describe, expect, it } from "vitest";
import { compareAudioWindow } from "../native-pipeline/editor/export-audit/audio-reference.js";
import { pictureAudit } from "../native-pipeline/editor/export-audit/picture.js";
import { auditTimelineText } from "../native-pipeline/editor/export-audit/text.js";
import {
	verificationTimes,
	validateAuditRequest,
} from "../native-pipeline/editor/export-audit/report.js";
import { parseCliArgs } from "../native-pipeline/cli/cli.js";
import { getCommand } from "../native-pipeline/cli/command-registry.js";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";

describe("bounded full-decode picture checks", () => {
	const width = 32;
	const height = 56;
	const size = width * height;
	function scan({ pixels }: { pixels: Buffer }) {
		const scan = pictureAudit({ width, height, fps: 30 });
		for (let at = 0; at < pixels.length; at += 1517)
			scan.write({ chunk: pixels.subarray(at, at + 1517) });
		return scan.finish();
	}
	it("separates black frames, horizontal bars, asymmetric padding and a still photo across partial chunks", () => {
		const bars = Buffer.alloc(size);
		bars.fill(142, 12 * width, size - 12 * width);
		const left = Buffer.alloc(size, 134);
		for (let row = 0; row < height; row++)
			left.fill(0, row * width, row * width + 8);
		const report = scan({
			pixels: Buffer.concat([
				Buffer.alloc(size),
				bars,
				left,
				Buffer.alloc(size * 18, 128),
			]),
		});
		expect(report.decodedFrames).toBe(21);
		expect(report.black.examples).toEqual([{ firstFrame: 0, endFrame: 1 }]);
		expect(report.bands.top.examples).toEqual([{ firstFrame: 1, endFrame: 2 }]);
		expect(report.bands.bottom.frames).toBe(1);
		expect(report.bands.left.frames).toBe(1);
		expect(report.bands.right.frames).toBe(0);
		expect(report.maximumBandFraction).toMatchObject({
			top: 12 / height,
			left: 8 / width,
		});
		expect(report.stationary.examples).toEqual([
			{ firstFrame: 3, endFrame: 21 },
		]);
	});
	it("does not flag an uneven night sky as a letterbox", () => {
		const night = Buffer.alloc(size);
		for (let y = 12; y < height; y++)
			night.fill(85, y * width, y * width + Math.min(y - 11, width));
		expect(scan({ pixels: night }).bands.top.frames).toBe(0);
	});
	it("bounds examples even with hundreds of black flashes", () => {
		const pixels = Buffer.concat(
			Array.from({ length: 200 }, (_, i) => Buffer.alloc(size, i % 2 ? 64 : 0))
		);
		expect(scan({ pixels }).black).toMatchObject({ frames: 100, count: 100 });
		expect(scan({ pixels }).black.examples.length).toBeLessThan(100);
	});
	it("fails on a partial last frame", () =>
		expect(() => scan({ pixels: Buffer.alloc(size + 1) })).toThrow(
			/Incomplete/
		));
});

describe("reference-aligned audio", () => {
	let seed = 14;
	const source = Float32Array.from({ length: 28000 }, () => {
		seed = (1664525 * seed + 1013904223) >>> 0;
		return seed / 4294967296 - 0.5;
	});
	it.each([1024, 1440])("finds a delayed second copy at %i samples", (lag) => {
		const output = source.map(
			(sample, i) => sample + 0.8 * (source[i - lag] ?? 0)
		);
		const result = compareAudioWindow({ reference: source, output });
		expect(result?.primary.lagSamples).toBe(0);
		expect(result?.delaySamples).toBe(lag);
		expect(result?.secondary.gain).toBeCloseTo(0.8, 2);
	});
	it("distinguishes a gain change or a pure shift from a duplicate", () => {
		const output = source.map((_, i) => 0.43 * (source[i - 699] ?? 0));
		const result = compareAudioWindow({ reference: source, output });
		expect(result?.primary.lagSamples).toBe(699);
		expect(result?.primary.correlation).toBeCloseTo(1, 5);
		expect(result?.delaySamples).toBeNull();
	});
	it("leaves silence and short windows unscored", () => {
		expect(
			compareAudioWindow({
				reference: source,
				output: new Float32Array(source.length),
			})
		).toBeNull();
		expect(
			compareAudioWindow({ reference: new Float32Array(1), output: source })
		).toBeNull();
	});
});

describe("timeline layout audit", () => {
	it("checks visible intersecting boxes in the range, skips hidden cues and allows touching endpoints", () => {
		const text = {
			type: "text",
			startTime: 1,
			endTime: 2,
			width: 80,
			height: 30,
		};
		const report = auditTimelineText({
			timeline: {
				width: 160,
				height: 240,
				duration: 10,
				tracks: [
					{
						index: 0,
						name: "Text",
						type: "text",
						elements: [
							{ ...text, id: "a" },
							{ ...text, id: "b", x: 15 },
							{ ...text, id: "c", y: 70 },
							{ ...text, id: "hidden", hidden: true },
							{ ...text, id: "next", startTime: 2, endTime: 3 },
							{ ...text, id: "off", y: 116 },
							{ ...text, id: "late", startTime: 4, endTime: 5 },
							{ ...text, id: "invalid", endTime: 0 },
						],
					},
				],
			},
			start: 1.5,
			duration: 2,
		});
		expect(report).toMatchObject({
			cues: 5,
			timing: ["invalid"],
			outOfBounds: ["off"],
			overlaps: [{ ids: ["a", "b"], start: 1.5, end: 2 }],
		});
	});
});

describe("audit command options", () => {
	it("parses the local check and the in-editor comparison", () => {
		expect(
			parseCliArgs([
				"editor",
				"export",
				"check",
				"--input",
				"clip.mp4",
				"--audio-reference",
				"guide.wav",
			])
		).toMatchObject({ input: "clip.mp4", audioReference: "guide.wav" });
		expect(
			parseCliArgs([
				"editor:export:start",
				"--qa",
				"--compare-preview",
				"--verify-frames",
				"1.05",
			])
		).toMatchObject({
			exportAudit: true,
			comparePreview: true,
			verifyFrames: "1.05",
		});
		expect(
			getCommand("editor:export:check")?.flags.map((flag) => flag.name)
		).toContain("--compare-preview");
	});
	it.each([
		"-1",
		"1,,3",
		"1,abc",
		"1,Infinity",
	])("rejects invalid timestamps before starting an export: %s", (value) =>
		expect(() => verificationTimes({ value })).toThrow(/Invalid/));
	it("never changes the playhead without both a project and explicit timestamps", async () => {
		await expect(
			validateAuditRequest({ opts: { comparePreview: true } as CLIRunOptions })
		).rejects.toThrow(/--verify-frames/);
	});
});
