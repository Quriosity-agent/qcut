// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	curtainClock,
	curtainTimer,
} from "../qcut-independent-effect/seek-flip-curtain.js";

const text = `
local main={
 ["ADBE Scale"]={k={{0,132,110}},s={}},
 ["ADBE Rotate X"]={k={{0,-30}},s={}}
}
local msk0={["ADBE Position"]={k={{0,600,1350}},s={}}}
local msk1={["ADBE Position"]={k={{0,600,-420}},s={}}}
`;

describe("opening curtain timeline", () => {
	it("keeps both blur segments continuous and holds the final value", () => {
		expect(curtainTimer({ elapsed: -1 })).toBe(0.1);
		expect(curtainTimer({ elapsed: 0 })).toBe(0.1);
		expect(curtainTimer({ elapsed: 23 / 30 })).toBeCloseTo(0.6, 10);
		expect(curtainTimer({ elapsed: 33 / 30 })).toBeCloseTo(0.82, 10);
		expect(curtainTimer({ elapsed: 43 / 30 })).toBeCloseTo(1.04, 10);
		expect(curtainTimer({ elapsed: 900 })).toBeCloseTo(1.04, 10);
	});
	it("seeks both masks and the tilted plane using the same clock", () => {
		const clock = curtainClock({ text, rate: 1 });
		const first = clock({ seconds: 23 / 60 });
		expect(first).toHaveLength(6);
		const expected = [0.6, 1.32, 1.1 * Math.cos(Math.PI / 6), 0.55, -0.25, 0.7];
		for (const [axis, value] of expected.entries())
			expect(first[axis]).toBeCloseTo(value, 5);
		expect(clock({ seconds: 80 })[0]).toBeCloseTo(1.04, 8);
		expect(clock({ seconds: 23 / 60 })).toEqual(first);
		expect(
			curtainClock({ text, rate: 0 })({ seconds: 23 / 60 })[0]
		).toBeCloseTo(0.3, 5);
	});
	it("rejects missing masks and nonliteral animation expressions", () => {
		expect(() =>
			curtainClock({ text: text.replace("msk1", "other"), rate: 1 })
		).toThrow();
		expect(() =>
			curtainClock({ text: text.replace("132", "readScale()"), rate: 1 })
		).toThrow();
	});
});
