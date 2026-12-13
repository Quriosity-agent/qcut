import { describe, expect, it } from "vitest";
import { clampMediaCrop } from "@/lib/video/video-properties";
import { clampSegmentCrop } from "../../../../../../electron/ffmpeg/segment-transform-filter";

/**
 * The native export clamps a clip's crop with its own copy of the editor's
 * rule (the main process cannot load the editor's modules); on every stored
 * shape the two must give the same rectangle, or the export cuts where the
 * preview does not.
 */
describe("the native export's crop against the preview's", () => {
	it.each([
		[{ top: 0.1, right: 0.2, bottom: 0.3, left: 0.4 }],
		[{ top: 0.25 }],
		[{ left: 0.5, right: 0.5 }],
		[{ top: 0.6, bottom: 0.6, left: 0.97, right: 0.01 }],
		[{ top: 2, right: -1, bottom: Number.NaN, left: 0.95 }],
		[{ top: 0.989, bottom: 0 }],
		[{ left: 0.49, right: 0.5 }],
	])("clamps %j the way the editor does", (crop) => {
		const preview = clampMediaCrop(crop);
		expect(clampSegmentCrop({ crop })).toEqual(
			Object.values(preview).some((side) => side !== 0) ? preview : undefined
		);
	});

	it("cuts nothing where the editor cuts nothing", () => {
		expect(clampMediaCrop(undefined)).toEqual({
			top: 0,
			right: 0,
			bottom: 0,
			left: 0,
		});
		expect(clampSegmentCrop({ crop: undefined })).toBeUndefined();
	});
});
