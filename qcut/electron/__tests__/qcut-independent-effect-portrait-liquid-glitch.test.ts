// @vitest-environment node
import { describe, expect, it } from "vitest";
import { liquidGlitchGraph } from "../qcut-independent-effect/portrait-liquid-glitch.js";
import {
	liquidGlitchMotion,
	liquidGlitchPeriod,
} from "../qcut-independent-effect/portrait-liquid-glitch-motion.js";
import { PORTRAIT_LIQUID_GLITCH } from "../qcut-independent-effect/portrait-liquid-glitch-presets.js";
import { cameraPlaneClock } from "../qcut-independent-effect/layer-camera-plane.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const [profile] = PORTRAIT_LIQUID_GLITCH;
const values = [0.33, 0.7, 0.8, 0.6];
const exposure = "ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_";
const radial = "ADBE_IE_a5be906a74ef7c9be2a4ec6_000";
const warp = "ADBE_IE_92959d1fb849aa97f8ff858_000";
const grade = "ADBE_IE_ccbd66aa580459426c9d301_000";
function group({ index, keys }: { index: number; keys: string[] }) {
	return (
		"local ae_attribute" +
		index +
		"=" +
		"{" +
		keys
			.map((key) => '["' + key + '"]={{{0,0,1,1},{0,75},{{0,0},{100,100}}}}')
			.join(",") +
		"}"
	);
}
const script = Buffer.from(
	[
		group({
			index: 1,
			keys: [
				exposure + "0",
				exposure + "1",
				"ADBE_Position_1_1",
				"ADBE_Opacity_0_0",
			],
		}),
		group({
			index: 2,
			keys: [
				radial + "2_1_1",
				radial + "3_1_2",
				radial + "4_1_3",
				"ADBE_Position_0_0",
				"ADBE_Position_0_1_5",
				"ADBE_Position_1_1_6",
				"ADBE_Position_2_1_7",
				"ADBE_Scale_1_8",
				"ADBE_Rotate_X_1_9",
				"ADBE_Rotate_Y_1_10",
				"ADBE_Rotate_Z_1_11",
			],
		}),
		group({
			index: 3,
			keys: [
				"ADBE_Displacement_Map_0005_0_1",
				"CC_Lens_0002_0_2",
				warp + "1_0_3",
				warp + "2_0_4",
				grade + "2_0_5",
				grade + "8_0_6",
				"Mettle_SkyBox_Chromatic_Aberrat_0004_0_7",
				"ADBE_IE_4b0df5c7b7f7374f12ba496_0003_0_9",
				exposure + "10",
				radial + "4_0_11",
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
const settings = {
	width: 480,
	height: 640,
	frameRate: 4,
	script,
	values,
	readMask,
};
const frame = ({ seconds }: { seconds: number }) => ({
	seconds,
	time: seconds,
	duration: 6,
});
describe("liquid glitch", () => {
	it("binds the subject bounds, four controls and five lookup images", () => {
		expect(profile.effectId).toBe("7399499074589740322");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-region",
			short: 128,
		});
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
		expect(profile.images).toHaveLength(5);
		expect(profile.shaders).toHaveLength(16);
		for (const file of [
			profile.script,
			profile.controller,
			...profile.shaders,
			...profile.images,
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("scales the two speed ranges around the normal three second period", () => {
		expect(liquidGlitchPeriod({})).toBeCloseTo(3.2);
		expect(liquidGlitchPeriod({ speed: 0 })).toBe(6);
		expect(liquidGlitchPeriod({ speed: 0.33 })).toBe(3);
		expect(liquidGlitchPeriod({ speed: 1 })).toBeCloseTo(1.5);
		expect(() => liquidGlitchPeriod({ speed: Number.NaN })).toThrow();
	});
	it("samples the preceding matte pose at the requested frame rate and the current liquid tracks", () => {
		const state = liquidGlitchMotion(settings);
		const first = state(frame({ seconds: 0 }));
		expect(first.radial).toEqual([60.671, 0.5, 0.5]);
		expect(first.lens.slice(0, 2)).toEqual([0.75, 0.25]);
		expect(first.mix[4]).toBe(0);
		const half = state(frame({ seconds: 1.5 }));
		expect(half.grade[0]).toBeCloseTo(0.5, 2);
		expect(half.grade[1]).toBeCloseTo(0.5, 2);
		const previous = state(frame({ seconds: 1.25 }));
		expect(half.radial[0]).toBeCloseTo(previous.grade[0] * 100, 6);
		expect(half.separation).toBeCloseTo(0.052, 3);
		expect(half.glow).toBeCloseTo(half.grade[0] * 100 * 0.6 * 1.3, 6);
		expect(half.mix[4]).toBeCloseTo(half.grade[0] * 100, 6);
		expect(state(frame({ seconds: 0 }))).toEqual(first);
		const absent = liquidGlitchMotion({
			...settings,
			readMask: () => ({ ...readMask(), subjectBounds: null }),
		});
		expect(absent(frame({ seconds: 0 })).lens.slice(0, 2)).toEqual([0.5, 0.5]);
	});
	it("keeps the vertical size independent of the animated horizontal scale", () => {
		const view = { dx: 0, dy: 0, pitch: 0, yaw: 0, roll: 0, scale: 2 };
		const clock = { view, aspect: 0.75, depth: 4 };
		expect(cameraPlaneClock(clock)[3]).toBe(2);
		expect(
			cameraPlaneClock({ ...clock, view: { ...view, scaleY: 0.75 } })[3]
		).toBe(0.75);
	});
	it("runs the camera, color grade and glow on independent layers", () => {
		const shaders = Array.from({ length: 16 }, () =>
			Buffer.from("void main(){}")
		);
		const graph = liquidGlitchGraph({ ...settings, shaders });
		expect(graph.passes).toHaveLength(16);
		expect(graph.passes[2].inputs).toMatchObject({ inputTex: 2 });
		expect(graph.passes[6]).toMatchObject({
			width: 289,
			height: 17,
			inputs: { combineLut: -2 },
		});
		expect(graph.passes[10].width).toBeUndefined();
		expect(graph.passes[13].uniforms).toMatchObject({
			ColorA: [1, 0, 0],
			ColorB: [0, 1, 0],
		});
		expect(graph.passes[15].inputs).toMatchObject({
			matTex: 3,
			liquidTex: 15,
			rawMatTex: 1,
		});
		const data = graph.timing(frame({ seconds: 1.5 }));
		expect(data.readFloatLE(6 * 32)).toBeCloseTo(0.5, 2);
		expect(data.readFloatLE(6 * 32 + 4)).toBeCloseTo(0.5, 2);
	});
	it("rejects malformed material, controls and animation tracks", () => {
		expect(() => liquidGlitchGraph({ ...settings, shaders: [] })).toThrow();
		expect(() => liquidGlitchMotion({ ...settings, frameRate: 0 })).toThrow();
		expect(() =>
			liquidGlitchMotion({ ...settings, values: [0.3, 1.1] })
		).toThrow();
		expect(() =>
			liquidGlitchMotion({
				...settings,
				script: Buffer.from("ae_attribute1=call()"),
			})
		).toThrow();
	});
});
