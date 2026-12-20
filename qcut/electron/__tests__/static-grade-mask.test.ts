import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	DEFAULT_VISUAL,
	buildVideoTimelineFilters,
} from "../ffmpeg-video-transform";
import { DEFAULT_VIDEO_COLOR_SETTINGS } from "../ffmpeg/color-settings";
import type { VideoMask } from "../ffmpeg/types";

const ffmpeg = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`${process.platform}-${process.arch}`,
	process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"
);

const ellipse: VideoMask = {
	id: "grade",
	type: "ellipse",
	centerX: 0.4,
	centerY: 0.55,
	width: 0.5,
	height: 0.5,
	feather: 0.1,
	rotation: 0,
	invert: false,
};

function gradeSteps({
	masks = [ellipse],
	invert = false,
	width = 200,
	height = 100,
}: {
	masks?: VideoMask[];
	invert?: boolean;
	width?: number;
	height?: number;
}) {
	const color = structuredClone(DEFAULT_VIDEO_COLOR_SETTINGS);
	color.basic.exposure = 1;
	color.mask = {
		enabled: true,
		maskIds: masks.map(({ id }) => id ?? ""),
		invert,
	};
	return buildVideoTimelineFilters({
		videoSources: [
			{
				path: "/test.mp4",
				startTime: 0,
				duration: 1,
				visual: { ...DEFAULT_VISUAL, color, masks },
			},
		],
		width,
		height,
		fps: 4,
		totalDuration: 1,
	}).filterSteps;
}

describe("static color grading masks", () => {
	it("scales the blur with the two canvas axes and computes the mask only once", () => {
		const graph = gradeSteps({ width: 400, height: 800 }).join(";");
		expect(graph).toContain("nullsrc=s=400x800:r=1:d=1");
		expect(graph).toContain("gblur=sigma=20:sigmaV=40");
		expect(graph).toContain("maskedmerge=planes=7");
	});

	it("resamples oversize masks within the FFmpeg blur limit", () => {
		const graph = gradeSteps({
			width: 3840,
			height: 2160,
			masks: [{ ...ellipse, feather: 1 }],
		}).join(";");
		expect(graph).toContain("gblur=sigma=1024:sigmaV=1024");
		expect(graph).toContain("scale=3840:2160,format=gbrap");
	});

	it.each([
		{ scenario: "zero feather", masks: [{ ...ellipse, feather: 0 }] },
		{
			scenario: "multiple masks",
			masks: [ellipse, { ...ellipse, id: "other" }],
		},
		{
			scenario: "animated geometry",
			masks: [
				{
					...ellipse,
					keyframes: {
						centerX: [
							{ id: "start", frame: 0, value: 0.2, easing: "linear" as const },
						],
					},
				},
			],
		},
		{
			scenario: "animated feather",
			masks: [
				{
					...ellipse,
					keyframes: {
						feather: [
							{ id: "start", frame: 0, value: 0.1, easing: "linear" as const },
						],
					},
				},
			],
		},
		{ scenario: "gradient", masks: [{ ...ellipse, type: "linear" as const }] },
	])("leaves $scenario on the existing expression path", ({ masks }) => {
		const graph = gradeSteps({ masks }).join(";");
		expect(graph).not.toContain("maskedmerge");
		expect(graph).toContain("alpha(X,Y)*");
	});
});

function renderGrade({
	mask,
	invert = false,
}: {
	mask: VideoMask;
	invert?: boolean;
}) {
	const steps = gradeSteps({ masks: [mask], invert });
	// Inspect alpha before the timeline composites the clip onto an opaque background.
	const end = steps.findIndex((step) => step.includes("maskedmerge="));
	expect(end).toBeGreaterThan(0);
	const data = execFileSync(
		ffmpeg,
		[
			"-v",
			"error",
			"-xerror",
			"-f",
			"lavfi",
			"-i",
			"color=0x646464@0.5:s=200x100:r=4:d=1,format=rgba",
			"-filter_complex",
			steps.slice(0, end + 1).join(";"),
			"-map",
			"[video_0_adjusted]",
			"-pix_fmt",
			"rgba",
			"-f",
			"rawvideo",
			"-",
		],
		{ timeout: 10_000 }
	);
	const frameSize = 200 * 100 * 4;
	expect(data).toHaveLength(4 * frameSize);
	expect(data.subarray(0, frameSize).equals(data.subarray(-frameSize))).toBe(
		true
	);
	for (let offset = 3; offset < frameSize; offset += 4) {
		if (data[offset] !== 127 && data[offset] !== 128)
			throw new Error("Grading changed source alpha");
	}
	return ({ x, y }: { x: number; y: number }) => data[(y * 200 + x) * 4];
}

describe.skipIf(!existsSync(ffmpeg))("static grade mask pixels", () => {
	it.each([
		"ellipse",
		"rectangle",
	] as const)("feathers the inside and outside of an offset %s while preserving alpha", (type) => {
		const pixel = renderGrade({ mask: { ...ellipse, type } });
		expect(pixel({ x: 80, y: 55 })).toBeGreaterThan(195);
		expect(pixel({ x: 10, y: 55 })).toBe(100);
		// Opposite edges average out one-pixel rasterization bias at exact boundaries.
		const horizontal = (pixel({ x: 30, y: 55 }) + pixel({ x: 130, y: 55 })) / 2;
		const vertical = (pixel({ x: 80, y: 30 }) + pixel({ x: 80, y: 80 })) / 2;
		expect(horizontal).toBeGreaterThan(135);
		expect(horizontal).toBeLessThan(165);
		expect(Math.abs(horizontal - vertical)).toBeLessThan(5);
		expect(pixel({ x: 25, y: 55 })).toBeGreaterThan(115);
		expect(pixel({ x: 35, y: 55 })).toBeLessThan(185);
	});
	it("applies shape inversion before opacity and grade inversion after it", () => {
		const inside = { x: 80, y: 55 };
		const outside = { x: 0, y: 0 };
		const half = { ...ellipse, opacity: 0.5 };
		const shape = renderGrade({ mask: { ...half, invert: true } });
		const grade = renderGrade({ mask: half, invert: true });
		expect(shape(inside)).toBe(100);
		expect(shape(outside)).toBe(150);
		expect(grade(inside)).toBe(150);
		expect(grade(outside)).toBe(200);
	});
});
