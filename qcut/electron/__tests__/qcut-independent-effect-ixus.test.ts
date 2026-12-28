import { describe, expect, it } from "vitest";
import {
	fixedStamp,
	stampClock,
	stampLayout,
} from "../qcut-independent-effect/camera-stamp.js";
import { ixusGraph } from "../qcut-independent-effect/portrait-ixus.js";
import { IXUS } from "../qcut-independent-effect/portrait-ixus-preset.js";

function controller() {
	const origin = Buffer.alloc(12);
	origin.writeFloatLE(1.6);
	origin.writeFloatLE(-4.7, 4);
	const scale = Buffer.alloc(8);
	scale.writeDoubleLE(2.1);
	return Buffer.concat([
		Buffer.from("34pos"),
		Buffer.from("7160eb2707000000", "hex"),
		origin,
		Buffer.from("34scale"),
		Buffer.from("004798ae05000000", "hex"),
		scale,
	]);
}

const options = {
	width: 180,
	height: 240,
	shaders: IXUS.shaders.map(() => Buffer.from("void main(){}")),
	values: [],
	controller: controller(),
};
describe("IXUS flash and timestamp", () => {
	it("uses local calendar fields and zero-filled minute/second places", () => {
		expect(stampClock({ date: new Date(2026, 0, 4, 3, 2, 1) })).toEqual([
			2026, 104, 30201,
		]);
		expect(stampClock({ date: new Date(2024, 1, 29, 23, 59, 59) })).toEqual([
			2024, 229, 235959,
		]);
	});
	it("uses UTC for fixed render stamps, including the Unix epoch", () => {
		expect(fixedStamp({})).toBeUndefined();
		expect(fixedStamp({ epoch: "0" })).toEqual([1970, 101, 0]);
		expect(
			fixedStamp({ epoch: String(Date.UTC(2026, 11, 28, 15, 9, 53) / 1000) })
		).toEqual([2026, 1228, 150953]);
		for (const epoch of [
			"",
			"-1",
			"1.5",
			"1e3",
			"NaN",
			" 10",
			"253402300800",
			"1234567890123",
		])
			expect(() => fixedStamp({ epoch })).toThrow(RangeError);
	});
	it("reads the nearest portrait stamp scale and projects the glyph strip", () => {
		const { center, extent } = stampLayout({
			scene: controller(),
			aspect: 0.75,
		});
		expect(center[0]).toBeCloseTo(0.684752, 5);
		expect(center[1]).toBeCloseTo(0.092968, 5);
		expect(extent[0] * 360).toBeCloseTo(66.25, 0);
		expect(extent[1] * 480).toBeCloseTo(6.71, 1);
	});
	it("fails closed for malformed stamp data", () => {
		const bad = controller();
		bad.writeDoubleLE(Number.NaN, bad.length - 8);
		for (const scene of [Buffer.alloc(0), bad, bad.subarray(0, -1)])
			expect(() => stampLayout({ scene, aspect: 0.75 })).toThrow();
	});
	it("keeps the two authored render resolutions and samples three independent masks", () => {
		const { passes } = ixusGraph(options);
		expect(passes).toHaveLength(11);
		expect(passes[0]).toMatchObject({ width: 720, height: 960 });
		expect(passes[0].uniforms.blurSize).toBeCloseTo(0.308);
		expect(passes[2].uniforms.intensity).toBeCloseTo(0.2816);
		expect(passes[4]).toMatchObject({ width: 800, height: 1066 });
		expect(passes[7].inputs).toEqual({
			scene: 7,
			normals: -1,
			hair: -2,
			matte: -3,
		});
		expect(passes[8].uniforms.u_intensity).toBeCloseTo(0.1125);
		expect(passes[10].inputs).toEqual({
			inputImageTexture: 10,
			blendTexture: -6,
		});
	});
	it("skips the wall clock and preserves explicit zero adjustments", () => {
		const { passes } = ixusGraph({ ...options, values: [0, 0, 0, 0, 0] });
		expect(passes).toHaveLength(10);
		expect(passes[2].uniforms.intensity).toBe(0);
		expect(passes[3].uniforms.skinMaskAlpha).toBe(0);
		expect(passes[6].uniforms.u_Alpha).toBe(0);
		expect(passes[9].uniforms.u_intensity).toBe(0);
	});
	it("rejects missing passes and malformed sliders", () => {
		expect(() => ixusGraph({ ...options, shaders: [] })).toThrow();
		expect(() => ixusGraph({ ...options, values: [Number.NaN] })).toThrow();
	});
});
