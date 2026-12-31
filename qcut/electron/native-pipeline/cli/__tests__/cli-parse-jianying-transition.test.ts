import { describe, expect, it } from "vitest";
import { parseCliArgs } from "../cli.js";
import { parseSessionLine } from "../cli-runner/session.js";
import { getCommand, getCommandFlag } from "../command-registry.js";

describe("Transition Lab CLI registration", () => {
	it("registers list, doctor, and render commands", () => {
		expect(getCommand("transition-list")?.category).toBe("transition");
		expect(getCommand("transition-doctor")?.category).toBe("transition");
		expect(getCommand("transition-render")?.category).toBe("transition");
		expect(getCommandFlag("transition-render", "--input-a")?.required).toBe(
			true
		);
		expect(getCommandFlag("transition-render", "--input-b")?.required).toBe(
			true
		);
	});

	it("preserves camera draws from CLI and session input", () => {
		const line =
			"transition render --engine independent --layout-draws 0,0.3333333333333333,9.9e-9";
		const draws = [0, 1 / 3, 9.9e-9];
		expect(parseCliArgs(line.split(" ")).layoutDraws).toEqual(draws);
		expect(parseSessionLine(line, {})?.layoutDraws).toEqual(draws);
		expect(getCommandFlag("transition-render", "--layout-draws")).toBeDefined();
	});

	it.each([
		"0,",
		",0",
		"1",
		"-0.01",
		"3e-0",
		"NaN",
		"Infinity",
		"0.5@1",
		"0x0",
		"0,,0",
		"0.99999999999999999999",
	])("rejects invalid layout draw %s", (draw) => {
		const line = `transition render --layout-draws=${draw}`;
		expect(() => parseCliArgs(line.split(" "))).toThrow();
		expect(() => parseSessionLine(line, {})).toThrow();
	});

	it("keeps clock jumps separate from the seeded film grain", () => {
		const line =
			"transition render --engine independent --preset camera-flash-fall --seed 43 --tween-clock 1:1,4:2";
		const expected = { tweenClock: "1:1,4:2", seed: 43 };
		expect(parseCliArgs(line.split(" "))).toMatchObject(expected);
		expect(parseSessionLine(line, {})).toMatchObject(expected);
		expect(getCommandFlag("transition-render", "--tween-clock")).toBeDefined();
	});

	it("keeps startup timing in regular and session renders", () => {
		const clock = "0:1,50:3,199:60000";
		const line = `transition render --engine independent --preset camera-tunnel --tunnel-clock ${clock}`;
		expect(parseCliArgs(line.split(" ")).tunnelClock).toBe(clock);
		expect(parseSessionLine(line, {})?.tunnelClock).toBe(clock);
		expect(getCommandFlag("transition-render", "--tunnel-clock")).toBeDefined();
	});

	it.each([
		"0:0",
		"1",
		"1.5:2",
		"1:2,2:2",
		"3:2,1:4",
		"2:1,2:2",
		"200:1",
		"1:60001",
		"1:1,",
		"01:2",
		"0:1@3",
		"-1:1",
	])("rejects invalid camera startup %s", (clock) => {
		for (const flag of ["--tunnel-clock", "--tween-clock"]) {
			const line = `transition render ${flag}=${clock}`;
			expect(() => parseCliArgs(line.split(" "))).toThrow();
			expect(() => parseSessionLine(line, {})).toThrow();
		}
	});

	it.each([
		"0",
		"27",
		"4294967295",
	])("preserves camera seed %s in CLI and session mode", (seed) => {
		const line = `transition render --engine independent --preset camera-screen-spin --seed ${seed}`;
		expect(parseCliArgs(line.split(" ")).seed).toBe(Number(seed));
		expect(parseSessionLine(line, {})?.seed).toBe(Number(seed));
		expect(getCommandFlag("transition-render", "--seed")).toBeDefined();
	});
	it.each([
		"-1",
		"1.5",
		"1suffix",
		"4294967296",
	])("rejects invalid camera seed %s", (seed) => {
		const line = `transition render --seed=${seed}`;
		expect(() => parseCliArgs(line.split(" "))).toThrow();
		expect(() => parseSessionLine(line, {})).toThrow();
	});

	it("parses the grouped render command", () => {
		const options = parseCliArgs([
			"transition",
			"render",
			"--preset",
			"jianying-local-traverse-3",
			"--input-a",
			"a.mp4",
			"--input-b",
			"b.mp4",
			"--output",
			"joined.mp4",
			"--duration",
			"0.8",
			"--fps",
			"24",
			"--force",
		]);

		expect(options).toMatchObject({
			command: "transition-render",
			preset: "jianying-local-traverse-3",
			inputA: "a.mp4",
			inputB: "b.mp4",
			output: "joined.mp4",
			duration: "0.8",
			fps: 24,
			force: true,
		});
	});
});

describe("Research transition dispatch", () => {
	it.each([
		"list",
		"doctor",
		"render",
	])("exposes the engine for %s", (action) => {
		const command = `transition-${action}`;
		const flag = getCommandFlag(command, "--engine");
		expect(flag?.default).toBe("jianying-local");
		expect(flag?.enum).toEqual(["jianying-local", "independent"]);
		expect(parseCliArgs(["transition", action]).engine).toBeUndefined();
		expect(
			parseCliArgs(["transition", action, "--engine", "independent"])
		).toMatchObject({ command, engine: "independent" });
	});

	it("parses a grouped research job in a CLI session", () => {
		const line =
			'transition render --engine independent --preset move-left --input-a "前 景.mp4" --input-b b.mp4 --output "out dir/result.mp4" --duration 1.1 --fps 30 --width 1080 --height 1920 --force';
		expect(parseSessionLine(line, {})).toMatchObject({
			command: "transition-render",
			engine: "independent",
			preset: "move-left",
			inputA: "前 景.mp4",
			inputB: "b.mp4",
			output: "out dir/result.mp4",
			duration: "1.1",
			fps: 30,
			width: 1080,
			height: 1920,
			force: true,
		});
		expect(
			parseSessionLine("transition list --engine independent", {})
		).toMatchObject({ command: "transition-list", engine: "independent" });
		expect(parseSessionLine("transition doctor", {})?.engine).toBeUndefined();
	});

	it.each([
		"--force=false",
		"--force false",
		"--width",
		"--fps",
		"--duration",
		"--engine",
		"--engnie independent",
	])("rejects malformed arguments %s", (flags) => {
		const line = `transition render ${flags}`;
		expect(() => parseCliArgs(line.split(" "))).toThrow();
		expect(() => parseSessionLine(line, {})).toThrow();
	});
});
