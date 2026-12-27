import { describe, it, expect } from "vitest";
import {
	chromaticMotion,
	chromaticTime,
} from "../qcut-independent-effect/chromatic-motion.js";
import { FACE_STRETCH } from "../qcut-independent-effect/face-stretch-presets.js";

const camera = "lumi_motion_blur_2d_101-effect1#";
function script({ scale = 2 }: { scale?: number } = {}) {
	const animation: Record<string, number[]> = {
		[camera + "vIntensity#number"]: [1],
		"AE_Transform_101-trs#p0_position#vector": [810, 480],
		"LuaStrongSharpen_106-effect0#offsetY#number": [0.5],
		"LuaStrongSharpen_106-effect0#strength#number": [0.2],
		"LumiDirectionBlur_105-effect0#angle#number": [-45],
		"LumiDirectionBlur_105-effect0#intensity#number": [98],
		"AE_Transform_108-trs#opacity#number": [20],
		"LumiDeepGlow_126-effect0#exposure#number": [0.4],
	};
	for (const prefix of ["ae_pre_", ""]) {
		const key = camera + prefix;
		animation[key + "position#vector"] = prefix ? [0.5, 0.5] : [0.625, 0.375];
		animation[key + "scale_x#number"] = [scale];
		animation[key + "scale_y#number"] = [1];
	}
	const rows = Object.entries(animation).map(([name, point]) => {
		const data = "{" + point.join(",") + "}";
		return (
			'["' +
			name +
			'"]={{{0,0,1,1},{0,3},{' +
			data +
			"," +
			data +
			"},{6417},{2}}}"
		);
	});
	return Buffer.from("local ae_keyframes={" + rows.join(",") + "}");
}

const canvas = { width: 480, height: 640 };
const time = { seconds: 1, duration: 6 };

describe("chromatic camera", () => {
	it("loops the keyframes independently of the unscaled release", () => {
		const scene = chromaticTime({ seconds: 3.9, duration: 4, rate: 1 });
		expect(scene.time).toBeCloseTo(0.6, 6);
		expect(scene.fade).toBeCloseTo(0.5, 6);
		expect(chromaticTime({ seconds: 2.4, duration: 2.5 }).time).toBe(0);
		expect(chromaticTime({ seconds: 2.4, duration: 2.5 }).fade).toBe(1);
	});
	it("holds a missing face but fades its pivot and separate offsets together", () => {
		let visible = true;
		const points = Array.from({ length: 45 }, () => ({ x: 0, y: 0 }));
		points[44] = { x: 360, y: 160 };
		const motion = chromaticMotion({
			...canvas,
			script: script(),
			values: [],
			readFace: () => (visible ? { points } : null),
		});
		const frame = motion(time);
		expect(frame.shutter.current).toMatchObject({
			x: 0.375,
			y: 0.125,
			scaleX: 2,
			scaleY: 1,
		});
		expect(frame.shutter.previous).toMatchObject({ x: 0.25, y: 0.25 });
		expect(frame.placement).toEqual({ x: 0.75, y: 0.75 });
		expect(frame.direction).toEqual([9, 135]);
		visible = false;
		expect(motion({ ...time, seconds: 2 }).shutter.anchorX).toBe(0.25);
		const exit = motion({ ...time, seconds: 5.9 });
		expect(exit.shutter.anchorY).toBeCloseTo(0.125, 5);
		expect(exit.shutter.current.x).toBeCloseTo(0.1875, 5);
		expect(exit.shade).toBeCloseTo(0.1, 5);
		expect(exit.brightness).toBeCloseTo(0.8, 5);
	});
	it("applies translation only above the authored zoom threshold", () => {
		const motion = chromaticMotion({
			...canvas,
			script: script({ scale: 1.5 }),
			values: [],
		});
		expect(motion(time).placement).toEqual({ x: 0.5, y: 0.5 });
	});
	it("distinguishes the missing color event from panel defaults and explicit zero", () => {
		const preset = FACE_STRETCH.find((p) => p.layout === "chromatic");
		if (!preset) throw new Error("Missing chromatic camera");
		const defaults = [
			preset.defaultValue,
			preset.secondaryDefault,
			...preset.extraControls.map((p) => p.defaultValue),
		];
		const evaluate = ({ values }: { values: number[] }) =>
			chromaticMotion({ ...canvas, script: script(), values })(time);
		expect(evaluate({ values: [] }).gaussian).toBe(12.5);
		expect(evaluate({ values: defaults }).gaussian).toBe(3.75);
		expect(evaluate({ values: defaults.map(() => 0) })).toMatchObject({
			gaussian: 0,
			offset: 0,
			direction: [0, 135],
			brightness: 0,
			shade: 0,
			sharpen: 0.2,
		});
	});
});
