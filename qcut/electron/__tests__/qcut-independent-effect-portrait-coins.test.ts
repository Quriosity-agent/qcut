// @vitest-environment node
import { describe, it, expect } from "vitest";
import { coinMotion } from "../qcut-independent-effect/portrait-coins.js";
import { PORTRAIT_COINS } from "../qcut-independent-effect/portrait-coin-presets.js";
import {
	effectControls,
	independentEffectProfile,
} from "../qcut-independent-effect/profiles.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";
import { topDownSampler } from "../qcut-independent-effect/layer-sampling.js";

const [profile] = PORTRAIT_COINS;
const defaults = effectControls({ profile }).map(
	({ defaultValue }) => defaultValue
);
function plan({ values = defaults }: { values?: number[] } = {}) {
	return coinMotion({
		streams: profile.streams,
		values,
		read: ({ name, axis = 0 }) => {
			if (name.includes("seqTime"))
				throw new Error("Sequence keys are overridden");
			const previous = name.includes("ae_pre_");
			if (name.includes("#position") || name.includes("pre_position"))
				return () => (previous ? 0.5 : axis === 0 ? 0.25 : 0.75);
			if (name.includes("scale_")) return () => (previous ? 1 : 2);
			if (name.includes("offset_")) return () => 0.625;
			if (name.includes("uvbland")) return () => 50;
			if (name.includes("Amount")) return () => 43;
			if (name.includes("exposure")) return () => 2;
			throw new Error("Unexpected channel " + name);
		},
	});
}
describe("layered coin portrait", () => {
	it("pins the lens mesh, compact mask and all six controls", () => {
		expect(independentEffectProfile(profile)).toBe(profile);
		expect(defaults).toEqual([0.8, 0.8, 0.5, 0, 0.33, 0.8]);
		expect(profile.mesh.sha256).toMatch(/^[a-f0-9]{64}$/);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(
			profile.streams.map((s) => [s.fps, s.strips[0].frames, s.paletteAlpha])
		).toEqual([
			[24, 72, true],
			[30, 90, true],
		]);
	});
	it("uses the raw phase for both sequences and holds late camera tracks at their endpoints", () => {
		const motion = plan();
		expect(
			[0, 0.25, 0.5, 1, 1.75].map(
				(seconds) => motion.indices({ seconds }).streams
			)
		).toEqual([
			[0, 0],
			[5, 7],
			[11, 14],
			[23, 29],
			[41, 52],
		]);
		const fast = plan({ values: [1, 1, 1, 1, 1, 1] });
		expect(fast.indices({ seconds: 1.5 })).toEqual({
			clips: [],
			streams: [0, 0],
		});
		expect(fast.phase({ seconds: 1.5 })).toBe(3);
		expect(fast.indices({ seconds: 4.75 })).toEqual(
			fast.indices({ seconds: 0.25 })
		);
		expect(fast.indices({ seconds: 1.5 - 1 / 48 }).streams).toEqual([71, 88]);
	});
	it("selects the foreground frame at float boundaries in a long clip", () => {
		const motion = plan();
		expect(motion.indices({ seconds: 20 }).streams).toEqual([45, 57]);
		expect(motion.indices({ seconds: 140 }).streams).toEqual([31, 39]);
	});
	it("samples the shutter at a fixed three-quarter pose and leaves offsets independent of radial amount", () => {
		const motion = plan();
		const f = { seconds: 0.25, duration: 5, time: 0.25 };
		expect(motion.pose(f)).toEqual([-0.1875, 0.1875, 1.75, 1.75]);
		expect(motion.twist(f)).toBeCloseTo(0.5);
		expect(motion.blur(f)).toBe(43);
		expect(motion.offsets(f)).toEqual([0.05, 0.05]);
		expect(motion.size).toBe(1);
		const zero = plan({ values: [0, 0, 0, 0, 0, 0] });
		expect(zero.blur(f)).toBe(0);
		expect(zero.offsets(f)).toEqual(motion.offsets(f));
		expect(zero.twist(f)).toBe(0);
		expect(zero.glow(f)).toBe(0);
		expect(zero.exposure(f)).toBe(0);
		expect(plan({ values: [] }).twist(f)).toBeCloseTo(0.625);
	});
	it("fades both sprites and lighting on the output clock including short host durations", () => {
		const motion = plan();
		const f = { seconds: 3.85, duration: 4, time: 1.7 };
		expect(motion.fade(f)).toBeCloseTo(0.5);
		expect(motion.glow(f)).toBeCloseTo(0.5);
		expect(motion.exposure(f)).toBeCloseTo(1);
		expect(motion.exposure({ ...f, seconds: 4 })).toBe(0);
		expect(motion.fade({ ...f, seconds: 1.95, duration: 2 })).toBe(1);
	});
	it("declares the top-down lookup before a helper can call it", () => {
		const source =
			"vec4 getVideoColor(vec2 uv){return texture2D(u_seqTexture, uv);} void main(){}";
		const out = topDownSampler({
			source,
			sampler: "u_seqTexture",
			before: "vec4 getVideoColor(",
		});
		expect(out.indexOf("vec4 sampleUpper(")).toBe(0);
		expect(out).toContain("return sampleUpper( uv);");
		expect(() =>
			topDownSampler({ source, sampler: "u_seqTexture", before: "missing" })
		).toThrow();
	});
});
