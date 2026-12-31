import { describe, expect, it } from "vitest";
import { timelineSummary } from "../http/timeline-summary";
import type { ClaudeTimeline } from "../../types/claude-api";
const timeline = {
	projectId: "p",
	name: "Project",
	width: 1080,
	height: 1920,
	duration: 4,
	fps: 30,
	tracks: [
		{
			id: "v",
			name: "picture",
			index: 0,
			type: "media",
			isMain: true,
			elements: [
				{
					id: "a",
					type: "media",
					trackIndex: 0,
					startTime: 0,
					endTime: 4,
					duration: 4,
					sourceName: "shot.mp4",
					colorSettings: { large: "curve".repeat(2000) },
					rotation: 90,
				},
			],
		},
	],
} as const;
describe("read-only timeline summaries", () => {
	it("preserves clip identity and timing without expensive payloads", () => {
		const result = timelineSummary({
			timeline: structuredClone(timeline) as unknown as ClaudeTimeline,
		});
		expect(result).toMatchObject({
			elementCount: 1,
			trackCount: 1,
			trackSummaries: [
				{ isMain: true, clips: [{ id: "a", rotation: 90, endTime: 4 }] },
			],
		});
		expect(result).not.toHaveProperty("tracks");
		expect(JSON.stringify(result).length).toBeLessThan(600);
	});
	it("allows only requested scalar fields", () => {
		const project = structuredClone(timeline) as unknown as ClaudeTimeline;
		const result = timelineSummary({
			timeline: project,
			fields: "id, startTime,id",
		});
		expect(result.trackSummaries[0]?.clips).toEqual([
			{ id: "a", startTime: 0 },
		]);
		for (const fields of ["", "__proto__", "colorSettings", "unknown"]) {
			expect(() => timelineSummary({ timeline: project, fields })).toThrow(
				"Unknown timeline fields"
			);
		}
	});
});
