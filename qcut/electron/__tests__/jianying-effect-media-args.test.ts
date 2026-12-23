// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	effectDecodeFilter,
	effectEncodeArgs,
} from "../jianying-effect/media-args.js";

describe("effect media timing", () => {
	it.each([
		24,
		30000 / 1001,
	])("rebases the first video timestamp before sampling %s fps", (fps) => {
		const filter = effectDecodeFilter({ width: 854, height: 480, fps });
		expect(filter.split(",").slice(0, 3)).toEqual([
			"setpts=PTS-STARTPTS",
			`fps=${fps}`,
			"format=rgba",
		]);
		expect(filter).not.toContain("setpts=N");
	});
	it("copies the optional source audio and preserves fractional frame rates", () => {
		const args = effectEncodeArgs({
			width: 854,
			height: 480,
			frameRate: 30000 / 1001,
			rawPath: "pipe:0",
			inputPath: "source.mkv",
			outputPath: "out.mp4",
		});
		expect(args[args.indexOf("-framerate") + 1]).toBe(String(30000 / 1001));
		expect(args.join(" ")).toContain("-map 0:v:0 -map 1:a? -c:a copy");
	});
});
