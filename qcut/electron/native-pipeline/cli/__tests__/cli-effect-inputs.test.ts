import { describe, expect, test } from "vitest";
import { parseCliArgs } from "../cli";
import { parseSessionLine } from "../cli-runner/session";
import { handleEffectLabRender } from "../cli-handlers-effect-lab";

describe("effect lab commands in one-shot and persistent CLIs", () => {
	test("keeps quoted paths, fractional timing and the order of repeated flags", () => {
		const args = [
			"effect-lab",
			"render-independent",
			"--effect",
			"悬空展示",
			"--input",
			"first take.mp4",
			"--effect-input",
			"two frames.png",
			"--effect-input",
			"三.mov",
			"--output",
			"out 1.mp4",
			"--adjust",
			"size=0.33",
			"--adjust",
			"color=1",
			"--fps",
			"24",
			"--duration",
			"1.5",
			"--start-time",
			"0.5",
			"--width",
			"480",
			"--height",
			"640",
			"--force",
		];
		const expected = {
			command: "effect-lab-render-independent",
			effect: "悬空展示",
			input: "first take.mp4",
			effectInputs: ["two frames.png", "三.mov"],
			output: "out 1.mp4",
			effectAdjustments: ["size=0.33", "color=1"],
			fps: 24,
			duration: "1.5",
			startTime: 0.5,
			width: 480,
			height: 640,
			force: true,
		};
		expect(parseCliArgs(args)).toMatchObject(expected);
		const line = args
			.map((arg) => (arg.includes(" ") ? `"${arg}"` : arg))
			.join(" ");
		expect(parseSessionLine(line, {})).toMatchObject(expected);
	});
	test("uses the requested effect panel and ignores retained editor panel state", () => {
		const args = [
			"effect-lab",
			"list-independent",
			"--query",
			"迷茫",
			"--installed-only",
			"--supported-only",
			"--limit",
			"1",
			"--category",
			"情绪",
			"--panel",
			"face-prop",
		];
		const expected = {
			command: "effect-lab-list-independent",
			query: "迷茫",
			installedOnly: true,
			supportedOnly: true,
			limit: 1,
			category: "情绪",
			panel: "face-prop",
		};
		expect(parseCliArgs(args)).toMatchObject(expected);
		expect(
			parseSessionLine(args.join(" "), { panel: "timeline" })
		).toMatchObject(expected);
		expect(
			parseSessionLine("effect-lab-list-independent --query 迷茫", {
				panel: "timeline",
			})?.panel
		).toBeUndefined();
	});
	test("rejects malformed commands without carrying options into the next line", () => {
		expect(() =>
			parseSessionLine(
				"effect-lab render-independent --effect 迷茫 --adjust",
				{}
			)
		).toThrow();
		expect(() =>
			parseSessionLine(
				"effect-lab render-independent --effect 迷茫 --effect-inpt a.png",
				{}
			)
		).toThrow();
		const next = parseSessionLine(
			"effect-lab render-independent --effect 迷茫 -i in.mov",
			{}
		);
		expect(next?.input).toBe("in.mov");
		expect(next?.effectInputs).toBeUndefined();
		expect(next?.effectAdjustments).toBeUndefined();
	});
	test("never silently sends secondary inputs to the native single-input path", async () => {
		const args = parseCliArgs([
			"effect-lab",
			"render",
			"--effect",
			"悬空展示",
			"--input",
			"a.mov",
			"--effect-input",
			"b.mov",
		]);
		await expect(handleEffectLabRender(args, () => {})).rejects.toThrow(
			"requires render-independent"
		);
	});
});
