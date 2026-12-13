import { describe, expect, it } from "vitest";
import {
	buildExportSegmentScaleFilter,
	collectExportSegments,
} from "../claude/handlers/claude-export-handler/export-engine.js";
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

describe("native export of a main-track clip's opacity keyframes", () => {
	it("reads linear opacity keyframes as a track in timeline seconds", async () => {
		const segment = await onlySegment({ keyframes: { opacity: fadeOut } });
		expect(segment.transform?.opacityKeyframes).toEqual([
			{ timeSeconds: 5.5, value: 1 },
			{ timeSeconds: 6.5, value: 0 },
		]);
	});

	it("draws the track with the segment's picture filter", async () => {
		const segment = await onlySegment({ keyframes: { opacity: fadeOut } });
		const filter = buildExportSegmentScaleFilter({
			segment,
			settings: { width: 1080, height: 1920, fps: 30 },
		});
		// Each frame at the level of the output frame, of 30 a second, it is
		// shown on.
		expect(filter).toContain(
			"5.5-6.5 [expr] colorchannelmixer@segment_opacity rr 1+(-1)*(ceil(T*30-0.000001)/30-TS)/(TE-TS)"
		);
		expect(filter).toContain(
			"6.5 [enter] colorchannelmixer@segment_opacity bb 0"
		);
		// The stage closes on a filter the rest of the chain is joined to.
		expect(filter.endsWith("[opacity_out]null")).toBe(true);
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
