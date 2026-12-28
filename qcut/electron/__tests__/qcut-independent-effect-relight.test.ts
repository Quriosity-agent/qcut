import { describe, expect, it } from "vitest";
import { applyPortraitAlpha } from "../qcut-independent-effect/portrait-alpha.js";
import {
	portraitRelightGraph,
	relightMotion,
} from "../qcut-independent-effect/portrait-relight.js";
import { PORTRAIT_RELIGHT } from "../qcut-independent-effect/portrait-relight-preset.js";

const script = Buffer.from(`local ae_attribute={
["ADBE_Position_2_1"]={{{0,0,1,1},{0,87},{{0},{1080}}}},
["ADBE_Scale_2_2"]={{{0,0,1,1},{0,87},{{722},{722}}}},
["ADBE_Rotate_Z_2_3"]={{{0,0,1,1},{0,87},{{0},{0}}}},
["ADBE_Opacity_4_5"]={{{0,0,1,1},{0,87},{{0},{100}}}},
["ADBE_IE_db589a16da76979db22003c-0003_1_0"]={{{0,0,1,1},{0,87},{{0},{2}}}}
}`);
const settings = { script, speed: 0.3, angle: 0, size: 0.25 };
const plan = {
	width: 480,
	height: 640,
	script,
	values: [],
	shaders: Array.from({ length: 12 }, () => Buffer.from("void main(){}")),
};

describe("dynamic light sweep", () => {
	it("keeps the last horizontal gain while the line leaves the left half", () => {
		const at = relightMotion(settings);
		const start = at({ seconds: 0 });
		expect(start.light[0]).toBeCloseTo(1);
		expect(start.line[1]).toBeCloseTo(1.42303, 5);
		const left = at({ seconds: 0.75 });
		const right = at({ seconds: 2.25 });
		expect(left.light[0]).toBeCloseTo(0.5);
		expect(right.light[0]).toEqual(left.light[0]);
		expect(right.line[2]).toBeCloseTo(0.25);
		expect(right.line[3]).toBeCloseTo(0.75);
		expect(right.line[4]).toBeCloseTo(1.5);
		expect(at({ seconds: 3 }).light[0]).toBeCloseTo(1);
		expect(() => at({ seconds: Number.NaN })).toThrow(/time/);
	});
	it("resolves the three strobes on the 90 frame clock, after microsecond rounding", () => {
		const at = relightMotion(settings);
		expect(
			[0, 0.15, 0.21, 0.24, 1.35, 1.4, 3.21].map(
				(seconds) => at({ seconds }).line[5]
			)
		).toEqual([0, 1, 2, 0, 3, 0, 2]);
		expect(
			relightMotion({ ...settings, speed: 0.75 })({ seconds: 4 / 30 }).line[5]
		).toBe(2);
	});
	it("premultiplies only strobe plates and leaves lookup tables unchanged", () => {
		const [profile] = PORTRAIT_RELIGHT;
		expect(profile.requiresSkin).toBe(true);
		expect(profile.requiresMatte).toBe(false);
		const pixels = profile.images.map(() => Buffer.from([255, 255, 255, 77]));
		applyPortraitAlpha({ profile, pixels });
		expect(pixels.map((p) => p[0])).toEqual([
			255, 255, 255, 255, 255, 77, 77, 77,
		]);
	});
	it("routes normals and skin independently and preserves native downsample sizes", () => {
		const graph = portraitRelightGraph(plan);
		expect(graph.passes).toHaveLength(12);
		expect(graph.passes.slice(0, 4).map((p) => [p.width, p.height])).toEqual([
			[240, 320],
			[192, 256],
			[240, 320],
			[192, 256],
		]);
		expect(graph.passes[4].inputs.normalTexture).toBe(-1);
		expect(graph.passes[4].uniforms.u_Light_lightType).toBe(0);
		expect(graph.passes[5].inputs.matting_sam).toBe(-2);
		expect(graph.passes[10].uniforms.u_sigmaY).toBeCloseTo(0.0162, 6);
		expect(
			graph
				.timing({ seconds: 0.21, time: 0.21, duration: 3 })
				.readFloatLE(11 * 32 + 5 * 4)
		).toBe(2);
		expect(() => portraitRelightGraph({ ...plan, shaders: [] })).toThrow(
			/Incomplete/
		);
	});
	it("links tint, intensity, blur and angle to the lighting and refraction stages", () => {
		const graph = portraitRelightGraph({
			...plan,
			values: [0.9, 0.75, 0.8, 0.28, 0.58, 0.37, 0.7],
		});
		expect(graph.passes[4].uniforms.color_bar).toBeCloseTo(0.53328);
		expect(graph.passes[4].uniforms.u_Light_diffuseIntensity).toBeCloseTo(0.3);
		expect(graph.passes[5].uniforms.albedo_Intensity).toBeCloseTo(0.63);
		expect(graph.passes[8].uniforms.u_offsetX).toBe(0);
		expect(graph.passes[9].uniforms.u_sampleX).toBe(21);
		const t = graph.timing({ time: 0, seconds: 0, duration: 3 });
		expect(t.readFloatLE(11 * 32)).toBeCloseTo(100.8);
		expect(t.readFloatLE(11 * 32 + 4)).toBeCloseTo(0.74245, 5);
	});
});
