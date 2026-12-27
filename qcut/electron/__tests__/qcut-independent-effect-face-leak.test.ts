// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { FACE_LEAK } from "../qcut-independent-effect/face-leak-presets.js";
import { leakCamera } from "../qcut-independent-effect/face-leak.js";
import { leakMotion } from "../qcut-independent-effect/face-leak-motion.js";
import { paletteBlend } from "../qcut-independent-effect/layer-animated-lut.js";

const profile = FACE_LEAK[0];
const script = Buffer.from(`local AE={
 Position_1={k={{0,-462,-806}},s={}},Position_2={k={{0,540,720}},s={}},
 FOV={k={{0,0}},s={}},Scale={k={{0,100}},s={}},Opacity={k={{0,85}},s={}},
 Light_Threshold={k={{0,100}},s={}},Light_GlowIntensity={k={{0,1}},s={}}
}`);
const options = { width: 480, height: 640, values: [], script };
function stamp({ seconds }: { seconds: number }) {
	return { time: seconds, seconds, duration: 9 };
}
const box = { x: 0.25, y: 0.25, width: 0.25, height: 0.5, roll: 0 };

describe("tracked light sweeps", () => {
	it("uses six color tables for all 58 keys, including repeated pairs", () => {
		const { palette, images } = profile;
		expect(images).toHaveLength(6);
		expect(new Set(images.map((pin) => pin.sha256)).size).toBe(6);
		const mix = ({ frame }: { frame: number }) =>
			paletteBlend({ palette, last: 57, frame });
		expect(mix({ frame: 1.5 })).toEqual([0, 1, 0.5]);
		expect(mix({ frame: 18.25 })).toEqual([2, 3, 0.25]);
		expect(mix({ frame: 31.75 })).toEqual([2, 2, 0.75]);
		expect(mix({ frame: 46.5 })).toEqual([0, 5, 0.5]);
		expect(() => mix({ frame: Number.NaN })).toThrow(RangeError);
		expect(() => paletteBlend({ palette, frame: 0, last: 1.5 })).toThrow(
			RangeError
		);
		expect(mix({ frame: 80 })).toEqual([5, 5, 0]);
		expect(() => paletteBlend({ palette: [], frame: 0, last: 2 })).toThrow();
	});
	it("locks each sweep once and forgets a stale subject on the next cycle", () => {
		const second = { ...box, x: 0.5 };
		const readFocus = vi
			.fn()
			.mockReturnValueOnce(box)
			.mockReturnValueOnce(second)
			.mockReturnValue(undefined);
		const read = leakMotion({ ...options, readFocus });
		const initial = read(stamp({ seconds: 0.25 }));
		expect(initial.mask.slice(2, 4)).toEqual([0.375, 0.5]);
		expect(initial.mask[4]).toBeCloseTo(415.56875, 5);
		expect(read(stamp({ seconds: 0.25 }))).toBe(initial);
		expect(read(stamp({ seconds: 0.5 })).mask.slice(2, 4)).toEqual([
			0.375, 0.5,
		]);
		expect(read(stamp({ seconds: 0.75 })).mask.slice(2, 4)).toEqual([
			0.625, 0.5,
		]);
		expect(Math.fround(read(stamp({ seconds: 1.25 })).mask[4])).toBeCloseTo(
			332.078583,
			5
		);
		expect(read(stamp({ seconds: 1.75 })).mask[4]).toBe(340);
		expect(read(stamp({ seconds: 2 })).late).toBe(true);
		expect(read(stamp({ seconds: 3 })).late).toBe(false);
		expect(read(stamp({ seconds: 3.25 })).mask[2]).toBeCloseTo(20.357, 4);
		expect(readFocus).toHaveBeenCalledTimes(8);
	});
	it("scales the shutter and light without applying a global end fade", () => {
		const read = leakMotion({ ...options, values: [1, 0, 0.8, 1] });
		const band = read(stamp({ seconds: 0.25 }));
		expect(band.mask[7]).toBe(0);
		expect(band.mask[5]).toBe(690);
		expect(band.brightness).toBe(1.6);
		expect(read(stamp({ seconds: 1 })).late).toBe(true);
		expect(read(stamp({ seconds: 1.5 })).late).toBe(false);
		expect(() => read(stamp({ seconds: -1 }))).toThrow();
	});
	it.each([
		[480, 640],
		[481, 640],
		[480, 639],
	])("resolves the central crop with texel alignment at %ix%i", (width, height) => {
		const shaders = profile.shaders.map(() =>
			Buffer.from("varying vec2 v_uv;void main(){}")
		);
		shaders[0] = Buffer.from(
			"void main(){_f2(c, u_lut1, a);_f2(c, u_lut2, a);}"
		);
		const graph = leakCamera({ ...options, width, height, profile, shaders });

		expect(
			graph.passes.filter(
				(p) => p.width === 2 * width && p.height === 2 * height
			)
		).toHaveLength(3);
		expect(
			graph.passes.some((pass) =>
				String(pass.source).includes("greaterThan(abs(vUv-.5)")
			)
		).toBe(true);
		expect(graph.timing(stamp({ seconds: 0 })).length).toBeGreaterThan(0);
		graph.update(stamp({ seconds: 2.1 }));
		expect(graph.indices()).toEqual([]);
	});
});
