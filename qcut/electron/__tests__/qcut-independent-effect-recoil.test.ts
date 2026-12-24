// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isRecoil,
	recoilClock,
	recoilGraph,
} from "../qcut-independent-effect/seek-recoil.js";
import { SEEK_RECOIL_PRESETS } from "../qcut-independent-effect/seek-recoil-presets.js";
const animation = Buffer.from(`local ae_attribute={
 ["ADBE_IE_4817f0781a347b5a7e5599e-0001_0_0"]={{{0,0,1,1},{0,88.00009},{{0},{90}}}},
 ["ADBE_IE_4817f0781a347b5a7e5599e-0003_0_1"]={{{0,0,1,1},{0,88.00009},{{540,960},{756,576}}}},
 ["ADBE_IE_4817f0781a347b5a7e5599e-0004_0_2"]={{{0,0,1,1},{0,88.00009},{{100},{140}}}},
 ["ADBE_IE_4817f0781a347b5a7e5599e-0006_0_4"]={{{0,0,1,1},{0,88.00009},{{100},{100}}}},
 ["BCC_Fast_Lens_Blur_9961714_0_5"]={{{0,0,1,1},{0,88.00009},{{79},{79}}}},
 ["ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_6"]={{{0,0,1,1},{0,88.00009},{{4},{4}}}},
 ["ADBE_IE_6bef21f3d8718ceb19fdaaf-0006_0_7"]={{{0,0,1,1},{0,88.00009},{{2},{2}}}},
 ["BCC_RADIALBLUR_1002_0_8"]={{{0,0,1,1},{0,88.00009},{{20},{20}}}}
}`);
const at = { seconds: 1.5, time: 1.5, duration: 12 };
describe("rotation rebound", () => {
	it("holds a one-frame shutter at the cycle seam and evaluates the final fade separately", () => {
		const clock = recoilClock({ animation, values: [] });
		const middle = clock(at);
		expect(middle.motion[3]).toBeCloseTo(46.00929549, 6);
		expect(middle.motion[7]).toBeCloseTo(45, 2);
		expect(middle.motion[5]).toBeCloseTo(-0.1, 3);
		expect(middle.motion[6]).toBeCloseTo(1.2, 3);
		expect(clock({ ...at, seconds: 3 })).toEqual(clock({ ...at, seconds: 0 }));
		expect(clock({ ...at, seconds: 11.85 }).radial).toBeCloseTo(0.05, 5);
		expect(clock({ ...at, seconds: 12 }).motion.map(Math.abs)).toEqual([
			0, 0, 1, 0, 0, 0, 1, 0,
		]);
	});
	it("maps speed through the authored pivot and preserves explicit zero shutter and light", () => {
		const fast = recoilClock({ animation, values: [1, 0.5, 0.7, 0, 0] })({
			...at,
			seconds: 0.75,
		});
		expect(fast.motion[3]).toBeCloseTo(45, 2);
		expect(fast.motion.slice(0, 4)).toEqual(fast.motion.slice(4));
		expect(fast.brightness).toBe(0);
		expect(fast.aperture).toBe(1);
		expect(recoilClock({ animation, values: [0] })(at).motion[7]).toBeCloseTo(
			22.5,
			2
		);
	});
	it("resizes the aperture and stretches only the horizontal RGB lobes", () => {
		const profile = SEEK_RECOIL_PRESETS[0];
		expect(isRecoil(profile.kind)).toBe(true);
		expect(isRecoil("color-flicker")).toBe(false);
		const graph = recoilGraph({
			width: 1920,
			height: 1080,
			values: [],
			animation,
			stages: Array.from({ length: profile.stages.length + 1 }, () =>
				Buffer.from("void main(){}")
			),
		});
		const data = graph.timing(at);
		expect(graph.passes[3].clockSize).toBe(true);
		expect(data.readFloatLE(3 * 32 + 24)).toBe(480);
		expect(data.readFloatLE(3 * 32 + 28)).toBe(270);
		expect(data.readFloatLE(6 * 32)).toBe(72);
		expect(data.readFloatLE(6 * 32 + 12)).toBe(36);
		expect(graph.passes[7].uniforms.ColorRadius).toEqual([
			36,
			Math.fround(43.2),
			Math.fround(50.4),
			36,
		]);
		expect(graph.passes[graph.passes.length - 1].inputs.rendered).toBe(12);
	});
	it("rejects missing camera data", () => {
		expect(() => recoilClock({ values: [] })).toThrow();
	});
});
