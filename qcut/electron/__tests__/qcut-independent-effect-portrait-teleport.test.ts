import { describe, expect, it } from "vitest";
import {
	teleportGraph,
	teleportMotion,
} from "../qcut-independent-effect/portrait-teleport.js";
import { attributePlayback } from "../qcut-independent-effect/ae-attributes.js";
import { directionalSamples } from "../qcut-independent-effect/directional-samples.js";
const constant = "{{{0,0,1,1},{8,76},{{100},{100}}}}";
const point = "{{{0,0,1,1},{8,76},{{540,960},{540,960}}}}";
const script = Buffer.from(`local ae_attribute={
ADBE_Position_0_3=${point},ADBE_Position_4_11=${point},
ADBE_Motion_Blur_0001_0_0=${constant},
ADBE_Motion_Blur_0002_0_1=${constant},
PEDG_0002_0_2=${constant},PEDG_0002_1_4=${constant},PEDG_0002_2_7=${constant},
PEDG_0024_1_5=${constant},PEDG_0024_2_8=${constant},
ADBE_Opacity_1_6=${constant},ADBE_Opacity_2_9=${constant}
}`);
const options = {
	script,
	values: [0.33, 0.5, 0.5, 1],
	width: 1080,
	height: 1920,
	shaders: Array.from({ length: 6 }, () =>
		Buffer.from("uniform int GLOWSAMPLE; varying vec2 uv0;")
	),
};
describe("three-plane teleport", () => {
	it("gates the side copies independently and preserves subframe positions", () => {
		const motion = teleportMotion(options);
		const sample = (seconds: number) => {
			const { glow } = motion({ seconds });
			return [glow[7], glow[11]];
		};
		expect(sample(0.1)).toEqual([0, 0]);
		expect(sample(0.42)).toEqual([1, 0]);
		expect(sample(0.7)).toEqual([1, 1]);
		expect(sample(1.06)).toEqual([0, 1]);
		expect(sample(2)).toEqual([0, 0]);
		const { bg, glow, blur } = motion({ seconds: 0.7 });
		expect(bg).toEqual([0.25, 0.25, 100, 50]);
		expect(blur).toEqual([100, 100]);
		expect(glow[4]).toBeCloseTo(-400 / 1080);
		expect(glow[8]).toBeCloseTo(400 / 1080);
	});
	it("propagates all eight levels from the cutout and restarts the glow budget on a new session", () => {
		const graph = teleportGraph(options);
		const timing = () => graph.timing({ seconds: 0, duration: 4, time: 0 });
		const first = timing(),
			next = timing();
		expect(graph.passes).toHaveLength(21);
		expect(graph.passes[2]).toMatchObject({
			inputs: { u_InputTex: 1 },
			width: 540,
			height: 960,
		});
		expect(graph.passes[3]).toMatchObject({
			inputs: { u_InputTex: 3 },
			width: 324,
			height: 576,
		});
		expect(graph.passes[18].inputs).toMatchObject({
			u_GlowBlurTex1: 4,
			u_GlowBlurTex8: 18,
		});
		expect(first.readFloatLE(16 * 32)).toBe(64);
		expect(next.readFloatLE(16 * 32)).toBe(100);
		expect(
			teleportGraph(options).timing({ seconds: 0, duration: 4, time: 0 })
		).toEqual(first);
	});
	it("keeps the sequence and palette boundaries separate and rejects missing samplers", () => {
		const clock = attributePlayback({ speed: 0, duration: 1 });
		expect(clock({ seconds: 2 }).cycle).toBe(1);
		expect(clock({ seconds: 2 }).progress).toBeGreaterThan(0.999);
		expect(() => clock({ seconds: -1 })).toThrow();
		expect(() => attributePlayback({ duration: 0, speed: 0 })).toThrow();
		expect(() =>
			directionalSamples({
				bytes: Buffer.from("void main(){}"),
				count: "qClock.y",
			})
		).toThrow();
	});
});
