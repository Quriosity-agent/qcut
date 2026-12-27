// @vitest-environment node
import { describe, expect, it } from "vitest";
import { vortexGraph } from "../qcut-independent-effect/portrait-vortex.js";
import {
	vortexControls,
	vortexMotion,
} from "../qcut-independent-effect/portrait-vortex-motion.js";
import { PORTRAIT_VORTEX } from "../qcut-independent-effect/portrait-vortex-presets.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const values = [0.33, 0.5, 0.5, 0.7, 0.7, 0.9, 0.85];
const exposure = "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_";
function tracks({ name, keys }: { name: string; keys: string[] }) {
	const members = keys.map(
		(key) => '["' + key + '"]={{{0,0,1,1},{0,55},{{0,0},{100,100}}}}'
	);
	return "AEData." + name + " = {" + members.join(",") + "}";
}
const script = Buffer.from(
	[
		tracks({
			name: "fenshenData",
			keys: [
				"ADBE_Rotate_Z_0_0",
				"ADBE_WRPMESH_0003_1_4",
				"ADBE_Radial_Blur_0001_0_0",
				exposure + "2",
				"ADBE_IE_f27e10b94d011bf31c57ec1-0002_0_3",
			],
		}),
		tracks({
			name: "fenshenUpData",
			keys: [
				"ADBE_Optics_Compensation_0001_2_4",
				"ADBE_Opacity_2_5",
				exposure + "0",
				"BCC3Spiral_Blur_0803_0_0",
				"BCC3Spiral_Blur_0806_0_1",
			],
		}),
		tracks({
			name: "finalData",
			keys: [
				exposure + "0",
				"ADBE_Motion_Blur_0001_1_1",
				"ADBE_Motion_Blur_0002_1_2",
				"ADBE_Gaussian_Blur_2_0001_1_3",
				"ADBE_Position_2_4",
				"ADBE_Scale_2_5",
			],
		}),
	].join("\n")
);
const readMask = () => ({
	width: 4,
	height: 2,
	orientation: "top-left" as const,
	bytes: new Uint8Array([0, 0, 255, 255, 0, 0, 0, 0]),
});
const frame = ({ seconds }: { seconds: number }) => ({
	seconds,
	duration: 4,
	time: seconds * 30,
});
describe("portrait vortex", () => {
	it("selects the bounded matte and pins the warp vertex stage", () => {
		const [profile] = PORTRAIT_VORTEX;
		expect(profile.effectId).toBe("7399498732552686888");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-region",
			short: 128,
		});
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
		expect(profile.shaders).toHaveLength(20);
		expect(profile.shaders[3].segments.at(-1)).toMatch(/\.vert$/);
		for (const file of [profile.script, profile.controller, ...profile.shaders])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("preserves separate no-event values and control endpoints", () => {
		expect(vortexControls({ values: [] })).toMatchObject({
			copies: 10,
			blur: 1,
			rotate: 1,
			position: 1,
			light: 1,
			distortion: 1,
		});
		expect(vortexControls({ values })).toMatchObject({
			copies: 25,
			blur: 0.75,
			position: 2.7,
		});
		expect(vortexControls({ values: Array(7).fill(0) })).toMatchObject({
			copies: 0,
			light: 0,
			position: 0,
			distortion: 0,
		});
		for (const v of [NaN, Infinity, -1, 1.01])
			expect(() => vortexControls({ values: [v] })).toThrow();
	});
	it("uses preroll once, then holds at the last key before looping", () => {
		const controls = vortexControls({ values: [] });
		const sample = vortexMotion({ script, readMask, controls });
		const first = sample(frame({ seconds: 0 }));
		expect(first.twist).toBeCloseTo((0.2 * 1.5) / controls.duration, 3);
		expect(first.copies.slice(1)).toEqual([0.75, 0.75]);
		expect(sample(frame({ seconds: 2.7 })).twist).toBeCloseTo(1.49985, 3);
		expect(sample(frame({ seconds: 3 })).twist).toBeCloseTo(0, 3);
		expect(sample(frame({ seconds: 0 }))).toEqual(first);
		expect(() =>
			vortexMotion({ script: Buffer.from("return {}"), readMask, controls })
		).toThrow();
	});
	it("uses the full grid and splits long blurs without re-reading the matte per pass", () => {
		let calls = 0;
		const graph = vortexGraph({
			width: 480,
			height: 640,
			script,
			values,
			readMask: () => {
				calls++;
				return readMask();
			},
			shaders: Array.from({ length: 20 }, () => Buffer.from("void main(){}")),
		});
		expect(graph.passes).toHaveLength(26);
		expect(graph.passes[2].mesh).toMatchObject({
			vertices: 2500,
			indices: 49 * 49 * 6,
		});
		expect(graph.passes[8]).toMatchObject({ width: 360, height: 480 });
		const data = graph.timing(frame({ seconds: 1 }));
		expect(data.readFloatLE(19 * 32)).toBe(16);
		expect(data.readFloatLE(20 * 32)).toBeGreaterThan(1);
		expect(data.readFloatLE(20 * 32 + 8)).toBe(8);
		expect(calls).toBe(1);
	});
});
