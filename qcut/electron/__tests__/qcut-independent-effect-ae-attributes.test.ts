import { describe, expect, it } from "vitest";
import { attributeChannels } from "../qcut-independent-effect/ae-attributes.js";
import { twinMotion } from "../qcut-independent-effect/portrait-twin.js";
const animation = Buffer.from(`local ae_attribute={
 ["ADBE_Position_0_0"]={{{0,0,1,1},{0,90},{{360,640},{360,960}}}},
 ["ADBE_Motion_Blur_0002_1_1"]={{{0,0,1,1},{0,90},{{10},{10}}}},
 ["ADBE_Position_1_2"]={{{0,0,1,1},{0,32},{{360,640},{-50,640}}},{{0,0,1,1},{32,32},{{-50,640},{360,640}}},{{0,0,1,1},{32,90},{{360,640},{360,640}}}},
 ["ADBE_Position_2_4"]={{{0,0,1,1},{0,90},{{360,640},{900,640}}}},
 ["unused"]={}
 }`);
describe("attribute timelines", () => {
	it("samples both sides of zero-width resets and ignores unused tracks", () => {
		const { channel, at, start, end } = attributeChannels({
			animation,
			subdivisions: 14,
		});
		expect([start, end]).toEqual([0, 90]);
		const left = channel({ name: "ADBE_Position_1_2" });
		expect(left({ time: 31.999 })).toBeCloseTo(-50, 1);
		expect(left({ time: 32 })).toBe(360);
		expect(at({ progress: 0.5 })).toEqual({ time: 45 });
		expect(() => at({ progress: Number.NaN })).toThrow(RangeError);
		expect(() => channel({ name: "unused" })).toThrow();
	});
	it("preserves the authored frame range and supports zero-origin playback", () => {
		const keys = Buffer.from(
			"local ae_attribute={x={{{0,0,1,1},{5,15},{{0},{2}}}}}"
		);
		expect(
			attributeChannels({ animation: keys }).at({ progress: 0.5 }).time
		).toBe(10);
		expect(
			attributeChannels({ animation: keys, fromZero: true }).at({
				progress: 0.5,
			}).time
		).toBe(7.5);
	});
	it("decodes the implicit relative interpolation on typed scalars", () => {
		const source = Buffer.from(
			"local ae_attribute={x={{{0,1,1,1},{0,2},{{3},{3}},{6417}}}}"
		);
		const { channel } = attributeChannels({ animation: source });
		expect(channel({ name: "x" })({ time: 1 })).toBeCloseTo(3.75, 4);
	});
	it("rejects invalid intervals and executable values", () => {
		for (const content of [
			"{}",
			"{x={{{0,0,1,1},{2,1},{{0},{1}}}}}",
			"{x=fetch()}",
		])
			expect(() =>
				attributeChannels({
					animation: Buffer.from("local ae_attribute=" + content),
				})
			).toThrow();
		expect(() => attributeChannels({ animation: null })).toThrow();
	});
	it("delays only the blur clock and keeps its history per instance", () => {
		const a = twinMotion({ script: animation, values: [] });
		const b = twinMotion({ script: animation, values: [0.3, 1, 0] });
		expect(a({ seconds: 0 })[5]).toBe(0);
		const p = a({ seconds: 1.5 });
		expect(p.slice(0, 3)).toEqual([360, 640, expect.closeTo(630, 1)]);
		expect(p[4]).toBeCloseTo(0.25);
		expect(p[5]).toBe(10);
		expect(b({ seconds: 1.5 }).slice(4)).toEqual([0, 0]);
		expect(b({ seconds: 2 })[5]).toBe(20);
		expect(() => twinMotion({ script: animation, values: [-1] })).toThrow(
			RangeError
		);
	});
});
