// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bokehAnimation } from "../qcut-independent-effect/bokeh-animation.js";
import {
	bokehGraph,
	bokehProtection,
} from "../qcut-independent-effect/portrait-bokeh.js";
import { PORTRAIT_BOKEH } from "../qcut-independent-effect/portrait-bokeh-presets.js";
import { usesCameraSkin } from "../qcut-independent-effect/camera-skin.js";

const script = Buffer.from(`local ae_attribute = {
 ["CROSSPHERE_Bokeh_0003_2_5"] = {
  {{0.33333333,0,0.66666667,1},{0,20},{{18},{14}},{6417},{0}}
 },
 ["ADBE_Scale_2_6"] = {
  {{0.33333333,0,0.66666667,1},{0,20},{{100},{120}},{6417},{0}}
 }
}`);
const values = [0.12, 0.85, 0.3, 0.34];
const plan = { script, values };
const camera = {
	...plan,
	width: 480,
	height: 640,
	shaders: Array.from({ length: 8 }, () => Buffer.from("void main(){}")),
};

describe("portrait bokeh", () => {
	it("keeps the plate, iris, grade and zoom on the same normalized clock", () => {
		const at = bokehAnimation(plan);
		expect(at({ seconds: 0 })).toMatchObject({
			index: 0,
			radius: 0,
			alpha: 0,
			amount: 0,
			spread: 0,
			threshold: 1,
		});
		const progress = at({ seconds: 0.25 });
		expect(progress.index).toBe(9);
		expect(progress.scale).toBeCloseTo(1.092243, 5);
		expect(progress.radius).toBe(1);
		expect(progress.threshold).toBeCloseTo(0.806715, 5);
		expect(progress.alpha).toBeCloseTo(0.897507, 5);
		expect(progress.spread).toBeCloseTo(0.807757, 5);
		expect(progress.amount).toBeCloseTo(0.481423, 5);
		expect(at({ seconds: 0.5 }).index).toBe(19);
		expect(at({ seconds: 0.25 })).toEqual(progress);
	});
	it("keeps scene-specific plate and iris speeds before a slider event", () => {
		const at = bokehAnimation({ script, values: [] });
		const sample = at({ seconds: 0.25 });
		expect(sample.index).toBe(9);
		expect(sample.alpha).toBeCloseTo(0.89556, 4);
		expect(sample.scale).toBeCloseTo(1.094, 4);
		expect(sample.threshold).toBeCloseTo(0.93537, 4);
		expect(sample.spread).toBeCloseTo(0.70201, 4);
		expect(sample.amount).toBeCloseTo(2.45704, 4);
	});
	it("maps the speed slider to six, three and one and a half second loops", () => {
		for (const [speed, period] of [
			[0, 6.001],
			[0.33, 3.001],
			[1, 1.501],
		]) {
			const at = bokehAnimation({ script, values: [0, 0, 0, speed] });
			expect(at({ seconds: period / 2 }).index).toBe(57);
			expect(at({ seconds: period + 0.0001 }).index).toBe(0);
			expect(at({ seconds: period - 0.0001 }).index).toBeLessThan(
				PORTRAIT_BOKEH[0].streams[0].strips[0].frames
			);
		}
	});
	it("limits highlight protection to the tracked face and clears it on loss", () => {
		const readFace = () => ({
			points: [
				{ x: 120, y: 160 },
				{ x: 360, y: 480 },
			],
		});
		expect(bokehProtection(camera)).toEqual({ opacity: 0 });
		const pose = bokehProtection({ ...camera, readFace });
		expect(pose.x).toBeCloseTo(0.5, 1);
		expect(pose.y).toBeCloseTo(0.5, 1);
		expect(pose.scaleX).toBeCloseTo(0.5, 1);
		expect(pose.scaleY).toBeCloseTo(0.5, 1);
	});
	it("requires a complete timeline and skin coverage on both the glints and grade", () => {
		expect(usesCameraSkin(PORTRAIT_BOKEH[0])).toBe(true);
		const { passes, indices } = bokehGraph(camera);
		expect(indices({ seconds: 0.25 })).toEqual([9]);
		expect(passes[2].inputs).toMatchObject({ skinTex: -1, _MainTex: -6 });
		expect(passes[3]).toMatchObject({ width: 240, height: 320 });
		expect(passes[5].inputs).toMatchObject({
			skinTex: -1,
			filterTex: -5,
			filter2Tex: -4,
		});
		expect(passes[8].uniforms).toMatchObject({
			mysize: 120,
			iResolution: [360, 480],
		});
		expect(() => bokehGraph({ ...camera, shaders: [] })).toThrow(/Incomplete/);
		expect(() =>
			bokehAnimation({ ...plan, script: Buffer.from("local ae_attribute={}") })
		).toThrow();
	});
});
