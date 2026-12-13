import { describe, expect, it } from "vitest";
import {
	buildExportSegmentScaleFilter,
	collectExportSegments,
} from "../claude/handlers/claude-export-handler/export-engine.js";
import {
	buildExportSegmentEncodeArgs,
	buildExportSegmentInputArgs,
} from "../claude/handlers/claude-export-handler/export-segment-encode.js";
import type { ExportSegment } from "../claude/handlers/claude-export-handler/types.js";
import type { ClaudeTimeline, MediaFile } from "../types/claude-api.js";

/**
 * A main-track clip's opacity keyframes reach the native export's joined
 * picture: a fade to black set with keyframes used to export at full level.
 */

const mediaFiles: MediaFile[] = [
	{
		id: "media-1",
		name: "clip.mp4",
		type: "video",
		path: "/tmp/clip.mp4",
		size: 1000,
		duration: 20,
		createdAt: 0,
		modifiedAt: 0,
	},
];

function timelineWith(element: Record<string, unknown>): ClaudeTimeline {
	return {
		name: "Fade out",
		duration: 6.5,
		width: 1080,
		height: 1920,
		fps: 30,
		tracks: [
			{
				id: "media-track",
				index: 0,
				name: "Media",
				type: "media",
				elements: [
					{
						id: "el-1",
						trackIndex: 0,
						type: "media",
						sourceId: "media-1",
						startTime: 0,
						endTime: 6.5,
						duration: 6.5,
						...element,
					},
				] as ClaudeTimeline["tracks"][number]["elements"],
			},
		],
	};
}

const fadeOut = [
	{ id: "k1", frame: 165, value: 1, easing: "linear" },
	{ id: "k2", frame: 195, value: 0, easing: "linear" },
];

async function onlySegment(element: Record<string, unknown>) {
	const segments = await collectExportSegments({
		timeline: timelineWith(element),
		mediaFiles,
	});
	expect(segments).toHaveLength(1);
	return segments[0];
}

/** The picture filter of the command that encodes `segment`. */
function pictureFilter(segment: ExportSegment): string {
	const settings = {
		width: 1080,
		height: 1920,
		fps: 30,
		codec: "libx264",
		bitrate: "8M",
	};
	const args = buildExportSegmentEncodeArgs({
		inputArgs: buildExportSegmentInputArgs({ segment }),
		scaleFilter: buildExportSegmentScaleFilter({ segment, settings }),
		segment,
		settings,
		audio: null,
		outputPath: "/tmp/segment.mov",
	});
	return args[args.indexOf("-vf") + 1];
}

describe("native export of a main-track clip's opacity keyframes", () => {
	it("reads linear opacity keyframes as a track in timeline seconds", async () => {
		const segment = await onlySegment({ keyframes: { opacity: fadeOut } });
		expect(segment.transform?.opacityKeyframes).toEqual([
			{ timeSeconds: 5.5, value: 1 },
			{ timeSeconds: 6.5, value: 0 },
		]);
	});

	it("draws the track on the segment's finished frames, ahead of the colour conversion", async () => {
		const filter = pictureFilter(
			await onlySegment({ keyframes: { opacity: fadeOut } })
		);
		const stage = filter.indexOf("null[opacity_in]");
		// After the cut to the export's frames, each at its own time.
		expect(filter.indexOf("fps=30:start_time=0:round=up")).toBeLessThan(stage);
		expect(filter.indexOf("trim=end_frame=195")).toBeLessThan(stage);
		expect(filter).toContain(
			"5.5-6.5 [expr] colorchannelmixer@segment_opacity rr 1+(-1)*(T-5.5)/1"
		);
		expect(filter).toContain(
			"6.5 [enter] colorchannelmixer@segment_opacity bb 0"
		);
		// The conversion is the mixer's way back from RGB.
		expect(filter.indexOf("[opacity_out]null,scale=out_color_matrix")).toBe(
			filter.lastIndexOf("[opacity_out]null")
		);
		// Nothing of the track among the transform stages before the cut.
		expect(filter.slice(0, filter.indexOf("tpad="))).not.toContain(
			"colorchannelmixer"
		);
	});

	it("leaves a clip without a track as it was", async () => {
		const filter = pictureFilter(await onlySegment({ opacity: 0.5 }));
		expect(filter).not.toContain("sendcmd");
		expect(filter.indexOf("colorchannelmixer=rr=0.5")).toBeLessThan(
			filter.indexOf("scale=out_color_matrix")
		);
		expect(filter.indexOf("scale=out_color_matrix")).toBeLessThan(
			filter.indexOf("tpad=")
		);
		expect(filter.endsWith("trim=end_frame=195")).toBe(true);
	});

	it("puts keyframes in time order", async () => {
		const segment = await onlySegment({
			keyframes: { opacity: [...fadeOut].reverse() },
		});
		expect(
			segment.transform?.opacityKeyframes?.map(({ value }) => value)
		).toEqual([1, 0]);
	});

	it("sets the keyframes aside with the blend section switched off", async () => {
		const segment = await onlySegment({
			blendEnabled: false,
			opacity: 0.5,
			keyframes: { opacity: fadeOut },
		});
		expect(segment.transform).toBeUndefined();
	});

	it("keeps the static opacity for an eased track, as for an eased position", async () => {
		const segment = await onlySegment({
			opacity: 0.5,
			keyframes: {
				opacity: [fadeOut[0], { ...fadeOut[1], easing: "easeOut" }],
			},
		});
		expect(segment.transform?.opacityKeyframes).toBeUndefined();
		expect(segment.transform?.opacity).toBe(0.5);
	});
});
