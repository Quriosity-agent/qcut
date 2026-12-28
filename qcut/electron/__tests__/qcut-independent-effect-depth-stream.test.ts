import { describe, expect, it, vi } from "vitest";
import {
	depthLayout,
	depthPaths,
	openDepth,
} from "../qcut-independent-effect/depth-stream.js";
import * as paths from "../qcut-independent-effect/tracker-paths.js";

describe("scene depth input", () => {
	it.each([
		[1080, 1920, 96, 160],
		[480, 640, 128, 160],
		[1920, 1080, 160, 96],
		[700, 1000, 96, 160],
		[50, 100, 96, 160],
		[1, 4096, 32, 160],
	])("rounds %dx%d after the detector blit", (width, height, w, h) => {
		expect(depthLayout({ width, height })).toEqual({ width: w, height: h });
	});
	it.each([
		0,
		-1,
		Number.NaN,
		1.2,
		Infinity,
		4097,
		1920,
	])("rejects %d by 1920", (width) => {
		expect(() => depthLayout({ width, height: 1920 })).toThrow(RangeError);
	});
	it("never opens a tracker without verified depth weights", () => {
		const root = vi
			.spyOn(paths, "managedTrackerRoot")
			.mockReturnValue(undefined);
		try {
			expect(depthPaths()).toBeUndefined();
			expect(() =>
				openDepth({
					width: 480,
					height: 640,
					signal: new AbortController().signal,
				})
			).toThrow(/Model Manager/);
			expect(root).toHaveBeenCalledWith({ feature: "effect-depth" });
		} finally {
			root.mockRestore();
		}
	});
});
