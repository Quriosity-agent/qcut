import { describe, expect, it } from "vitest";
import { verifyManifest } from "../native-pipeline/editor/editor-timeline-apply-verify.js";

/**
 * `timeline apply --verify` and a clip's crop. A side a manifest leaves out
 * is not cut, so the read-back is held to all four sides: a subset match let
 * `crop: {}` pass against a clip that was still cropped.
 */

/** What verifying a one-clip manifest reports about the clip's crop. */
function cropIssues({
	asked,
	stored,
}: {
	/** The manifest's `crop`. */
	asked: Record<string, number>;
	/** The crop the timeline reads back; undefined for a clip that has none. */
	stored: Record<string, number> | undefined;
}): string[] {
	const clip = { type: "media", mediaId: "media-1", startTime: 0, duration: 2 };
	const issues = verifyManifest({
		timeline: {
			tracks: [
				{
					id: "track-id",
					type: "media",
					elements: [
						{
							id: "clip-id",
							type: "media",
							startTime: 0,
							endTime: 2,
							duration: 2,
							trimStart: 0,
							trimEnd: 0,
							...(stored ? { crop: stored } : {}),
						},
					],
				},
			],
		} as never,
		manifest: {
			tracks: [
				{ type: "media", elements: [{ ...clip, alias: "clip", crop: asked }] },
			],
		} as never,
		trackIds: new Map([["track-0", "track-id"]]),
		elementIds: new Map([["clip", "clip-id"]]),
		expectedElements: new Map([["clip", { ...clip, crop: asked } as never]]),
		transitionIds: [],
	});
	return issues.filter((issue) => issue.includes("'crop'"));
}

const MISMATCH = ["element 'clip' field 'crop' did not match"];

describe("timeline apply verifies a clip's crop", () => {
	it("passes a crop that reads back as asked", () => {
		expect(
			cropIssues({
				asked: { top: 0.1, left: 0.25 },
				stored: { top: 0.1, right: 0, bottom: 0, left: 0.25 },
			})
		).toEqual([]);
	});

	it("fails a clip still cut on a side the manifest left out", () => {
		expect(
			cropIssues({
				asked: { top: 0.1 },
				stored: { top: 0.1, right: 0, bottom: 0, left: 0.3 },
			})
		).toEqual(MISMATCH);
	});

	it("fails an empty crop against a clip that is still cropped", () => {
		expect(
			cropIssues({
				asked: {},
				stored: { top: 0.2, right: 0, bottom: 0, left: 0 },
			})
		).toEqual(MISMATCH);
	});

	it("passes a cleared crop, read back as zeros or as none", () => {
		expect(
			cropIssues({
				asked: {},
				stored: { top: 0, right: 0, bottom: 0, left: 0 },
			})
		).toEqual([]);
		expect(cropIssues({ asked: {}, stored: undefined })).toEqual([]);
		expect(
			cropIssues({
				asked: { top: 0, right: 0, bottom: 0, left: 0 },
				stored: undefined,
			})
		).toEqual([]);
	});

	it("fails a side that reads back at another value", () => {
		expect(
			cropIssues({
				asked: { top: 0.1, right: 0, bottom: 0, left: 0 },
				stored: { top: 0.4, right: 0, bottom: 0, left: 0 },
			})
		).toEqual(MISMATCH);
	});
});
