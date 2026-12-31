import { describe, expect, it } from "vitest";
import { parseCliArgs } from "../native-pipeline/cli/cli.js";

describe("CLI timeline playback args", () => {
	it("parses editor:timeline:play command", () => {
		const opts = parseCliArgs(["editor:timeline:play", "--project-id", "p1"]);
		expect(opts.command).toBe("editor:timeline:play");
		expect(opts.projectId).toBe("p1");
	});

	it("preserves a zero frame number and optional capture path", () => {
		expect(
			parseCliArgs([
				"editor:timeline:seek",
				"--frame",
				"0",
				"--output",
				"still.png",
			])
		).toMatchObject({ seekFrame: 0, output: "still.png" });
	});
	it("routes a requested field projection to the summary path", () => {
		expect(
			parseCliArgs([
				"editor:timeline:export",
				"--summary",
				"--fields",
				"id,startTime",
			])
		).toMatchObject({ timelineSummary: true, timelineFields: "id,startTime" });
	});
	it("parses --time into seekTime for editor:timeline:seek", () => {
		const opts = parseCliArgs([
			"editor:timeline:seek",
			"--project-id",
			"p1",
			"--time",
			"4.25",
		]);
		expect(opts.command).toBe("editor:timeline:seek");
		expect(opts.seekTime).toBe(4.25);
	});
});
