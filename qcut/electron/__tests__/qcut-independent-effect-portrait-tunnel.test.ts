// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tunnelMotion } from "../qcut-independent-effect/portrait-tunnel.js";

const script = Buffer.from(`local ae_attribute={
 ["ADBE_Scale_12_6"]={{{.1,.1,.9,.9},{1,17},{{100},{861}}}},
 ["ADBE_Scale_20_9"]={{{.1,.1,.9,.9},{1,11},{{30},{100}}}},
 ["duration"]={{{.1,.1,.9,.9},{1,67},{{0},{1}}}}
}`);

describe("staggered portrait tunnel", () => {
	it("keeps the native reset flags at 24fps across repeated laps", () => {
		const at = tunnelMotion({ script, values: [0.33, 0] });
		expect(at({ seconds: 204 / 24 })[15]).toBe(1);
		expect(at({ seconds: 216 / 24 })[7]).toBe(0);
		expect(at({ seconds: 228 / 24 })[13]).toBe(0);
		const frame = at({ seconds: 1.75 });
		expect(frame.length).toBe(24);
		expect(frame[22]).toBe(4);
		expect(frame[4]).toBeGreaterThan(1);
		expect(Array.from(frame.slice(18, 22))).toEqual([1, 0, 1, 1]);
		expect(at({ seconds: 0 })[4]).toBe(1);
		expect(at({ seconds: 1.75 })).toEqual(frame);
	});
	it("activates the requested planes and scales the foreground separately", () => {
		const at = tunnelMotion({ script, values: [0.4, 0.7] });
		const frame = at({ seconds: 0 });
		expect(Array.from({ length: 10 }, (_, i) => frame[2 * i + 1])).toEqual([
			0, 0, 0, 0, 1, 1, 1, 1, 1, 1,
		]);
		expect(frame[20]).toBeCloseTo(0.3);
		expect(frame[22]).toBe(0);
		expect(at({ seconds: 1.3 })[20]).toBeGreaterThan(frame[20]);
		expect(() => at({ seconds: -1 })).toThrow(RangeError);
		expect(() => at({ seconds: Number.NaN })).toThrow(RangeError);
	});
});
