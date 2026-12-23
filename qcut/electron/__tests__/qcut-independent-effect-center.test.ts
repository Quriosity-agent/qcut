// @vitest-environment node
import { describe, expect, it } from "vitest";
import { centerTimeline } from "../qcut-independent-effect/seek-center.js";

const tracks = Array.from(
	{ length: 8 },
	(_, i) =>
		`["ADBE Scale_0${i + 1}"]={k={{0,100},{1,200}},s={{o={{0,100}},i={{1,200}}}}}`
);
const text = `local AE={${tracks.join(",")}}`;

describe("center flash animation", () => {
	it("solves all eight tracks and cycles the noise inside the shutter cycle", () => {
		const timeline = centerTimeline({ text, values: [] });
		const values = timeline.clock({ seconds: 0.372, duration: 4 });
		expect(values).toHaveLength(12);
		for (const scale of values.slice(0, 8)) expect(scale).toBeCloseTo(1.373, 4);
		expect(values.slice(8)).toEqual([0, 1, 0, 0]);
		expect(timeline.indices({ seconds: 28 / 30 })).toEqual([0]);
		expect(timeline.indices({ seconds: 108 / 30 })).toEqual([24]);
		expect(timeline.indices({ seconds: 109 / 30 })).toEqual([0]);
	});
	it("flashes on alternate frames at double speed", () => {
		const timeline = centerTimeline({ text, values: [1] });
		const flags = ({ frame }: { frame: number }) =>
			timeline.clock({ seconds: frame / 60, duration: 5 }).slice(8, 10);
		expect(flags({ frame: 48 })).toEqual([0, 1]);
		expect(flags({ frame: 50 })).toEqual([1, 1]);
		expect(flags({ frame: 51 })).toEqual([0, 1]);
		expect(flags({ frame: 62 })).toEqual([1, 1]);
		expect(flags({ frame: 63 })).toEqual([0, 0]);
	});
	it("fades just the final scale, filter and grain with a three second minimum", () => {
		const timeline = centerTimeline({ text, values: [1 / 3, 0.4, 0.8] });
		expect(timeline.clock({ seconds: 1.9, duration: 2 }).slice(7)).toEqual([
			2, 0, 1, 0.8, 0.4,
		]);
		const fade = timeline.clock({ seconds: 2.85, duration: 3 });
		expect(fade[6]).toBe(2);
		expect(fade[7]).toBeCloseTo(1.5);
		expect(fade[10]).toBeCloseTo(0.4);
		expect(fade[11]).toBeCloseTo(0.2);
	});
	it("rejects incomplete animation data", () => {
		expect(() =>
			centerTimeline({ text: `local AE={${tracks[0]}}`, values: [] })
		).toThrow();
	});
});
