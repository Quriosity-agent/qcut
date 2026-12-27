// @vitest-environment node
import { describe, expect, it } from "vitest";
import { flowGraph } from "../qcut-independent-effect/portrait-flow.js";
import { flowMotion } from "../qcut-independent-effect/portrait-flow-motion.js";
import { PORTRAIT_FLOW } from "../qcut-independent-effect/portrait-flow-presets.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const keys = [
	"ADBE_Radial_Blur",
	"CC_Lens_Size",
	"CC_Lens_Convergence",
	"ADBE_TurblentDis_Size",
	"ADBE_TurblentDis_Evolution",
	"ADBE_Liquid_Opacity_1",
	"ADBE_Liquid_Opacity_2",
	"ADBE_Radial_Blur_Global",
	"ADBE_Adjust_Glow_Global",
	"ADBE_Adjust_Glow_Intensity_Global",
];
const script = Buffer.from(
	"data.ae_attribute={" +
		keys
			.map((key) => '["' + key + '"]={{{0,0,1,1},{0,91},{{0},{100}}}}')
			.join(",") +
		"}"
);
const values = [0.8, 0.2, 0.95, 0.2];
const readMask = () => ({
	width: 4,
	height: 2,
	orientation: "top-left" as const,
	bytes: new Uint8Array([0, 0, 255, 255, 0, 0, 0, 0]),
});
const options = { script, readMask, frameRate: 4, values };
const frame = ({ seconds }: { seconds: number }) => ({
	seconds,
	duration: 4,
	time: seconds * 4,
});
describe("two layers of portrait light", () => {
	it("pins both vector kernels and the four external controls", () => {
		const [profile] = PORTRAIT_FLOW;
		expect(profile.effectId).toBe("7399499140842999092");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-region",
			short: 128,
		});
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
		expect(profile.shaders).toHaveLength(22);
		for (const file of [profile.script, profile.controller, ...profile.shaders])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("tracks the subject through the opening, holds its anchor and reacquires on a new loop", () => {
		let present = true;
		const state = flowMotion({
			...options,
			readMask: () =>
				present ? readMask() : { ...readMask(), subjectBounds: null },
		});
		const first = state(frame({ seconds: 0 }));
		expect(first.center[0]).toBe(0.75);
		expect(first.center[1]).toBeCloseTo(0.85);
		expect(first.trailing).toBeCloseTo(11.577321);
		expect(state(frame({ seconds: 0.25 })).trailing).toBe(first.radial);
		present = false;
		const half = state(frame({ seconds: 1.5 }));
		expect(half.center).toEqual(first.center);
		expect(half.opacity[0]).toBeCloseTo(0.475, 2);
		expect(half.warp[1]).toBeCloseTo(0.5, 2);
		expect(half.secondary[1]).toBeCloseTo(0.25, 2);
		expect(half.power).toBeCloseTo(10, 1);
		expect(state(frame({ seconds: 3.5 })).center).toEqual([0.5, 0.5]);
		expect(state(frame({ seconds: 0 })).center).toEqual([0.5, 0.5]);
	});
	it("keeps the highlight at canvas size and disables the first layer when strength is zero", () => {
		const graph = flowGraph({
			...options,
			width: 480,
			height: 640,
			values: [0, 0.2, 0, 0.25],
			shaders: Array.from({ length: 22 }, () => Buffer.from("void main(){}")),
		});
		expect(graph.passes).toHaveLength(38);
		expect(graph.passes[0]).toMatchObject({
			enabledSlot: 16,
			width: 240,
			height: 320,
			uniforms: { u_Offset: 0.25 },
		});
		expect(graph.passes[5].uniforms).toMatchObject({
			u_AngleOffset: 21,
			u_RidgeSmoothness: 0.001,
			u_Amount: 1,
		});
		expect(graph.passes[16].enabledSlot).toBeUndefined();
		expect(graph.passes[34].width).toBeUndefined();
		expect(graph.passes[35]).toMatchObject({
			width: 359,
			height: 479,
			uniforms: { horzR: 50.11 },
		});
		const data = graph.timing(frame({ seconds: 1.5 }));
		expect(data.readFloatLE(16 * 32)).toBe(0);
		expect(data.readFloatLE(graph.passes[13].clockSlot * 32)).toBeCloseTo(4.2);
		expect(data.readFloatLE(graph.passes[29].clockSlot * 32)).toBeCloseTo(4.2);
	});
	it("rejects invalid timing, controls and animation expressions", () => {
		expect(() => flowMotion({ ...options, frameRate: 0 })).toThrow();
		expect(() => flowMotion({ ...options, values: [-1] })).toThrow();
		expect(() =>
			flowMotion({
				...options,
				script: Buffer.from("data.ae_attribute={radial=getValue()}"),
			})
		).toThrow();
	});
});
