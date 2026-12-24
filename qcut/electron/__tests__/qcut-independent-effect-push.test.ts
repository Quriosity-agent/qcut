// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isPush, pushClock } from "../qcut-independent-effect/seek-push.js";
import { SEEK_PUSH_PRESETS } from "../qcut-independent-effect/seek-push-presets.js";
const camera = Array.from(
	{ length: 5 },
	(_, j) =>
		`{{0,0,1,1},{${15 * j},${15 * (j + 1)}},{{50,50,0},{50,50,0},{50,50,0},{50,50,0}},{6413},{0}}`
).join(",");
const animation = Buffer.from(`local AEx={
 ["ADBE_Position_0_0"]={${camera}},
 ["ADBE_Scale_0_0"]={{{0,0,1,1},{0,75},{{100},{200}}}}
}
local AE={
 ["ADBE IE-2528058df9f12b8e1d3123e-0002_3"]={k={{0,80}},s={}},
 ["ADBE IE-2528058df9f12b8e1d3123e-0003_4"]={k={{0,25}},s={}},
 ["ADBE IE-5a1ff1b7caffac514aaba44-0001_2"]={k={{0,1}},s={}},
 ["ADBE IE-92959d1fb849aa97f8ff858-0001_2"]={k={{0,0}},s={}},
 ["ADBE IE-92959d1fb849aa97f8ff858-0004_5"]={k={{0,-72}},s={}}
}`);
const canvas = { width: 320, height: 180, animation };
describe("sampled camera push", () => {
	it("samples the start and end of the two-frame shutter on the design canvas", () => {
		const q = pushClock({ ...canvas, values: [1 / 3] });
		expect(isPush(SEEK_PUSH_PRESETS[0].kind)).toBe(true);
		expect(isPush("heartbeat-two")).toBe(false);
		expect(q.view).toEqual([1920, 1080]);
		const a = q.matrices({ seconds: 1.5 });
		expect(a).toHaveLength(49 * 9);
		expect(a[0]).toBeCloseTo(2 / 3, 3);
		expect(a[0]).toBe(a[4]);
		expect(a[6]).toBeCloseTo(960 * (1 - a[0]), 3);
		expect(a[7]).toBeCloseTo(540 * (1 - a[0]), 3);
		expect(a.slice(-9)[0]).toBeCloseTo(1 / (1.5 + 2 / 75), 3);
		expect(a[8]).toBe(1);
		expect(q.matrices({ seconds: 4.5 })).toEqual(a);
		expect(q.matrices({ seconds: 2.99 }).slice(-9)[0]).toBe(0.5);
	});
	it("moves adjacent handles without changing the first or final stops", () => {
		const shifted = pushClock({
			...canvas,
			values: [1 / 3, 0.6, 0.6, 1, 0.3, 1, 0],
		});
		const plain = pushClock({ ...canvas, values: [1 / 3] });
		const sample = { seconds: 1.8 };
		const a = shifted.matrices(sample),
			b = plain.matrices(sample);
		expect(a[6] - b[6]).toBeCloseTo(-100, 3);
		expect(a[7] - b[7]).toBeCloseTo(100, 3);
		expect(shifted.matrices({ seconds: 0 })).toEqual(
			plain.matrices({ seconds: 0 })
		);
		expect(shifted.matrices({ seconds: 2.99 }).slice(-9)).toEqual(
			plain.matrices({ seconds: 2.99 }).slice(-9)
		);
		expect(shifted.tone(sample)).toEqual([0.2, -0.2, 1, 0, 2]);
	});
	it("respects explicit zero intensity in portrait and validates the entire camera path", () => {
		const q = pushClock({
			...canvas,
			width: 180,
			height: 320,
			values: [0, 0, 0, 0, 0, 1, 1],
		});
		expect(q.view).toEqual([1080, 1920]);
		expect(q.matrices({ seconds: 1.5 }).slice(0, 9)).toEqual(
			new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1])
		);
		expect(() =>
			pushClock({
				...canvas,
				animation: Buffer.from(
					animation.toString().replace("{50,50,0}", "{0,0}")
				),
				values: [],
			})
		).toThrow(/point/);
	});
});
