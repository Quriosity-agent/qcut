// @vitest-environment node
import { describe, it, expect } from "vitest";
import { spinMotion } from "../qcut-independent-effect/spin-motion.js";
import { spinCamera } from "../qcut-independent-effect/face-spin.js";
import { sampleShutter } from "../qcut-independent-effect/layer-camera-shutter.js";

function key({ value, end = 90 }: { value: number; end?: number }) {
	return "{{{0,0,1,1},{0," + end + "},{{" + value + "},{" + value + "}}}}";
}
const controller = Buffer.from(`local ae_attribute={
 ADBE_Scale_0_3=${key({ value: 150 })},
 ADBE_IE_4817f0781a347b5a7e5599e_0006_0_2=${key({ value: 50 })},
 ADBE_Rotate_Z_0_0=${key({ value: -20 })},
 ADBE_Rotate_Z_0_1=${key({ value: 5 })},
 ADBE_Rotate_Z_0_2=${key({ value: 12 })},
 ADBE_Scale_0_0=${key({ value: 80 })}
}`);
const script = Buffer.from(`local ae_keyframes={
 ["LuaRadialBlur_127-effect0#amount#number"]=${key({ value: -5, end: 3 })},
 ["AdjustGlow_125-effect0#glowIntensity#number"]=${key({ value: 2, end: 3 })}
}`);
const source = {
	script,
	controller,
	width: 480,
	height: 640,
	values: [0.25, 0.75, 0.5, 0.33],
};
describe("rotating face zoom", () => {
	it("uses landmark 46 for the current frame and centers on loss", () => {
		const nose = { x: 120, y: 160 };
		let present = true;
		const read = spinMotion({
			...source,
			readFace: () =>
				present
					? {
							points: Array.from({ length: 106 }, (_, i) =>
								i === 46 ? nose : { x: 0, y: 0 }
							),
						}
					: null,
		});
		const pose = read({ seconds: 1, duration: 6 });
		expect(pose.center).toEqual([0.25, 0.75]);
		expect(pose.blur).toBeCloseTo(-7.5);
		expect(pose.brightness).toBeCloseTo(1.67);
		expect(pose.transform).toEqual([-25, 6.25, 15, 1]);
		present = false;
		expect(read({ seconds: 1.25, duration: 6 }).center).toEqual([0.5, 0.5]);
	});
	it("fades at the clip ends without restarting the fade each loop", () => {
		const read = spinMotion({ ...source, values: [] });
		const start = read({ seconds: 0, duration: 6 });
		expect(start.shutter.current.scaleX).toBe(1);
		expect(start.brightness).toBe(0);
		expect(read({ seconds: 3, duration: 6 }).brightness).toBeCloseTo(3.34);
		expect(read({ seconds: 5.85, duration: 6 }).brightness).toBeCloseTo(1.67);
		expect(read({ seconds: 1.95, duration: 2 }).brightness).toBeCloseTo(3.34);
		expect(() => read({ seconds: NaN, duration: 2 })).toThrow(RangeError);
		expect(() => spinMotion({ ...source, controller: undefined })).toThrow();
	});
	it("converts source translation separately for all eleven zoom poses", () => {
		const { shutter } = spinMotion(source)({ seconds: 1.5, duration: 6 });
		const samples = sampleShutter({ ...shutter, poses: 11 });
		expect(samples).toHaveLength(88);
		expect(samples[2]).toBe(1.875);
		for (let index = 0; index < 11; index++) {
			expect(samples[index * 8 + 1]).toBeCloseTo(
				-0.0781561 * (0.25 - index * 0.05) * 1.875,
				6
			);
		}
	});
	it("keeps the sampler array length and the final pivot distinct", () => {
		const shutter = Buffer.from(
			"uniform vec2 u_pivotVec2Vector[11];void main(){u_positionVec2Vector[10];u_rotationFloatVector[10];u_pivotVec2Vector[10];u_scaleVec2Vector[10];}"
		);
		const graph = spinCamera({
			...source,
			shaders: [
				shutter,
				...Array.from({ length: 6 }, () => Buffer.from("void main(){}")),
			],
		});
		expect(graph.passes[0].source).toContain("qExposure[21].yz");
		expect(graph.passes[0].source).toContain("u_pivotVec2Vector[11]");
		expect(graph.passes.map((p) => [p.width, p.height]).slice(3, 6)).toEqual([
			[60, 80],
			[120, 160],
			[120, 160],
		]);
		graph.update({ seconds: 0.25, duration: 3 });
		expect(
			graph.timing({ seconds: 0.25, time: 0.25, duration: 3 }).length
		).toBeGreaterThan(0);
	});
});
