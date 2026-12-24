// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	pulseSeekGraph,
	isPulseSeek,
	type PulseSeekMaterial,
} from "../qcut-independent-effect/layer-pulse-seek.js";
import { LAYER_PULSE_SEEK_PRESETS } from "../qcut-independent-effect/layer-pulse-seek-presets.js";
import { repeatRate } from "../qcut-independent-effect/layer-pulse-repeat.js";

const material: PulseSeekMaterial = {
	kind: "spectrum-phantom",
	width: 1920,
	height: 1080,
	frameRate: 24,
	values: [],
	shaders: Array.from({ length: 7 }, () => Buffer.from("void main(){}")),
};
function stamp(frame: number) {
	return { seconds: frame / material.frameRate, duration: 3 };
}
describe("Seek feedback and motion profiles", () => {
	it("admits only registered, pinned packages", () => {
		for (const p of LAYER_PULSE_SEEK_PRESETS) {
			expect(isPulseSeek(p.kind)).toBe(true);
			for (const entry of [p.fragment, ...p.stages, ...p.textures]) {
				expect(entry.sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(entry.size).toBeGreaterThan(0);
			}
		}
		expect(isPulseSeek("unknown")).toBe(false);
	});
	it("samples the preceding two-frame cycle without advancing on repeat", () => {
		const { clock, passes } = pulseSeekGraph({
			...material,
			values: [0.72, 0.34, 0.64, 0.42],
		});
		expect(
			[0, 1, 2, 2, 3, 4, 8].map((f) => clock(stamp(f)).slice(0, 2))
		).toEqual([
			[0, 2],
			[0, 3],
			[0.9, 2],
			[0.9, 2],
			[0.9, 3],
			[0.9, 2],
			[0, 2],
		]);
		expect(passes[11].inputs).toMatchObject({ u_lut0: -3, u_lut1: -4 });
		expect(passes[11].uniforms.u_intensity).toBeCloseTo(0.44);
		expect(passes[8].uniforms.u_step).toBeCloseTo(0.16);
	});
	it("captures each frame at maximum phantom speed", () => {
		const { clock } = pulseSeekGraph(material);
		expect(clock(stamp(0))[0]).toBe(0);
		expect(clock(stamp(1)).slice(0, 2)).toEqual([0.9, 1]);
		expect(clock(stamp(0))[0]).toBe(0);
	});
	it("resets both flow histories on jumps, duration changes, and backwards seeks", () => {
		const { clock, passes } = pulseSeekGraph({
			...material,
			kind: "light-flow",
			values: [0, 0.3, 0.4, 0.5],
		});
		expect([0, 0, 1, 2, 7, 8, 3].map((f) => clock(stamp(f))[1])).toEqual([
			1, 1, 0, 0, 1, 0, 1,
		]);
		expect(clock({ ...stamp(4), duration: 5 })[1]).toBe(1);
		expect(passes[1].uniforms.u_alpha).toBe(0);
		expect(passes[4].uniforms.mydis).toBeCloseTo(1.3);
		expect(passes[6].uniforms.alpha).toBe(0.4);
	});
	it("distinguishes a paused lens clock from the unadjusted playback rate", () => {
		expect(repeatRate({})).toBe(1);
		expect(repeatRate({ speed: 0 })).toBe(0);
		expect(repeatRate({ speed: 0.125 })).toBeCloseTo(0.5);
		expect(repeatRate({ speed: 1 / 3 })).toBe(1);
		expect(repeatRate({ speed: 1 })).toBe(2);
	});
	it("requires the camera package's animation table", () => {
		expect(() =>
			pulseSeekGraph({ ...material, kind: "cutaway-flash" })
		).toThrow(/animation/);
		expect(() => pulseSeekGraph({ ...material, kind: "lens-repeat" })).toThrow(
			/video/
		);
	});
});
