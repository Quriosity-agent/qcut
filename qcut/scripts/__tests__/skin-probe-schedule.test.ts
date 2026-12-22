// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	measureInOrder,
	skinProbeSchedules,
} from "../jianying-filter-parity/skin-probe-schedule.js";

describe("controlled native filter probes", () => {
	it("isolates timestamp changes from pixel order", () => {
		const times = [0, 0.1, 0.2, 0.3];
		const runs = skinProbeSchedules({ times });
		expect(runs.map((r) => r.name)).toEqual([
			"continuous",
			"fixed-time",
			"jump-back",
			"hold-first",
			"delayed",
		]);
		const [continuous, fixed, jump, hold, delayed] = runs;
		expect(continuous.frames.map((f) => f.time)).toEqual(times);
		expect(fixed.frames.map((f) => f.time)).toEqual([0, 0, 0, 0]);
		expect(jump.frames.map((f) => f.time)).toEqual([0, 7.1, 0, 0.3]);
		expect(hold.frames.map((f) => f.index)).toEqual([0, 0, 0, 0, 0, 1, 2, 3]);
		expect(delayed.frames).toEqual(continuous.frames);
		expect(delayed.delayMs).toBeGreaterThan(0);
		for (const run of [continuous, fixed, jump, delayed])
			expect(run.frames.map((f) => f.index)).toEqual([0, 1, 2, 3]);
	});
	it("rejects malformed baseline timestamps", () => {
		for (const times of [
			[],
			[0, 1],
			[-1, 0, 1],
			[0, 0, 1],
			[0, 2, 1],
			[1, 2, Number.NaN],
		])
			expect(() => skinProbeSchedules({ times })).toThrow("distinct ordered");
	});
	it("waits for each host and stops at the first failed observation", async () => {
		const events: string[] = [];
		await expect(
			measureInOrder({
				items: [1, 2, 3],
				async measure({ item }) {
					events.push("open" + item);
					await Promise.resolve();
					events.push("close" + item);
					if (item === 2) throw new Error("missing native frame");
					return item;
				},
			})
		).rejects.toThrow("missing native frame");
		expect(events).toEqual(["open1", "close1", "open2", "close2"]);
	});
});
