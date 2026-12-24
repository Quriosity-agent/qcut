// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	flickerGraph,
	flickerClock,
	isFlicker,
} from "../qcut-independent-effect/seek-flicker.js";
import {
	reducedEdgeSize,
	sobelSource,
} from "../qcut-independent-effect/seek-edge-pass.js";
import { SEEK_FLICKER_PRESETS } from "../qcut-independent-effect/seek-flicker-presets.js";

const animation = Buffer.from(`local ae_attribute={
 ["ADBE_Position_5_3"]={{{0,0,1,1},{0,75},{{540,960},{648,768}}}},
 ["ADBE_Scale_5_4"]={{{0,0,1,1},{0,75},{{100},{120}}}},
 ["ADBE_Opacity_4_2"]={{{0,0,1,1},{0,75},{{50},{100}}}},
 ["ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_0"]={{{0,0,1,1},{0,75},{{0},{1}}}},
 ["ADBE_IE_6bef21f3d8718ceb19fdaaf_0002_1_1"]={{{0,0,1,1},{0,75},{{-20,0,340},{-10,255,320}}}}
}`);
const middle = { time: 1.5, seconds: 1.5, duration: 12 };
describe("color flicker", () => {
	it("keeps the two motion passes in phase without advancing the color clock on speed changes", () => {
		const slow = flickerClock({ animation, values: [1, 1, 0.5, 0.6, 1, 0] });
		const fast = flickerClock({ animation, values: [1, 1, 0.5, 0.6, 1, 1] });
		expect(slow.motion(middle)[0]).toBeCloseTo(0.025, 3);
		expect(slow.motion(middle)[2]).toBeCloseTo(1.05, 3);
		expect(slow.motion(middle)[4]).toBeLessThan(slow.motion(middle)[0]);
		const pose = fast.motion(middle);
		expect(pose.slice(0, 4)).toEqual(pose.slice(4));
		expect(pose[0]).toBeCloseTo(0, 4);
		expect(slow.tone(middle)).toEqual(fast.tone(middle));
		const [r, g, b, exposure] = fast.tone(middle);
		expect([r, b]).toEqual([0, 1]);
		expect(g).toBeCloseTo(0.5, 2);
		expect(exposure).toBeCloseTo(0.5, 2);
		expect(fast.tone({ ...middle, seconds: 7.5 })).toEqual(slow.tone(middle));
	});
	it("uses authored startup controls and respects explicit zeros", () => {
		const profile = SEEK_FLICKER_PRESETS[0];
		expect(isFlicker(profile.kind)).toBe(true);
		const stages = [profile.fragment, ...profile.stages].map(() =>
			Buffer.from("void main(){}")
		);
		const plan = { animation, stages, width: 320, height: 180 };
		const graph = flickerGraph({ ...plan, values: [] });
		expect(graph.passes).toHaveLength(20);
		expect(graph.passes[2].height).toBe(126);
		expect(graph.passes[7].height).toBe(126);
		expect(graph.passes[12].uniforms.quantity).toBe(6);
		expect(graph.passes[12].uniforms.darkCornerAlpha).toBe(1);
		expect(graph.passes[18].inputs).toMatchObject({
			inputTexture: 13,
			blurTexture1: 16,
			blurTexture2: 18,
		});
		const defaults = graph.timing(middle);
		expect(defaults.readFloatLE(18 * 32)).toBe(1);
		const zero = flickerGraph({ ...plan, values: [0, 0, 0, 0, 0, 0] });
		const timing = zero.timing(middle);
		expect(zero.passes[12].uniforms.quantity).toBe(0);
		expect(timing.readFloatLE(18 * 32)).toBe(0);
		expect(timing.readFloatLE(18 * 32 + 16)).toBe(0);
		expect(timing.readFloatLE(32 + 8)).toBe(1);
		expect(timing.subarray(32, 64)).toEqual(timing.subarray(5 * 32, 6 * 32));
	});
	it("rounds once for a Sobel square sum at a bright boundary", () => {
		const source = sobelSource({
			bytes: Buffer.from(
				"float x=0.333*gx.r+0.333*gx.g+0.333*gx.b;g=vec4(x*x + y*y);g=gx*gx + gy*gy;"
			),
		});
		expect(source).toContain(".333*((gx.r+gx.g)+gx.b)");
		expect(source).toContain("fma(x,x,y*y)");
		expect(source).toContain("fma(gx,gx,gy*gy)");
		expect(reducedEdgeSize({ width: 1, height: 719 })).toEqual({
			width: 1,
			height: 503,
		});
	});
});
