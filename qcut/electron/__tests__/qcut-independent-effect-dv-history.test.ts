// @vitest-environment node
import { describe, expect, it } from "vitest";
import { firstTemporalDraw } from "../qcut-independent-effect/dv-passes.js";
import { fieldPasses } from "../qcut-independent-effect/seek-interlace.js";
import {
	negativeClock,
	negativePasses,
} from "../qcut-independent-effect/seek-negative-trail.js";
import { historyStep } from "../qcut-independent-effect/seek-graph.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { SEEK_ANALOG_PRESETS } from "../qcut-independent-effect/seek-analog-presets.js";

const size = { width: 1080, height: 1920 };
const shaders = Array.from({ length: 10 }, () =>
	Buffer.from("varying vec2 uv1; void main(){}")
);
const fields = { ...size, shaders, values: [] };
const trails = { ...fields, shaders: shaders.slice(0, 7) };

describe("DV history", () => {
	it("keeps the initial flag on duplicate draws and resets after a discontinuity", () => {
		const first = firstTemporalDraw();
		const step = historyStep({ frameRate: 24 });
		const flags = [0, 0, 1, 1, 2, 8, 8, 9, 0].map((frame) =>
			first({ historyChange: step({ seconds: frame / 24, duration: 5 }) })
		);
		expect(flags).toEqual([1, 1, 0, 0, 0, 1, 1, 0, 1]);
		expect(
			first({ historyChange: step({ seconds: 1 / 24, duration: 8 }) })
		).toBe(1);
	});
	it("reserves a preceding frame in the editor for both temporal profiles", () => {
		const presets = SEEK_ANALOG_PRESETS.filter(
			(p) => p.kind === "dv-fields" || p.kind === "negative-trail"
		);
		expect(presets).toHaveLength(2);
		for (const p of presets) {
			const profile = independentEffectProfile(p);
			expect(retainedHistoryFrames({ profile })).toBe(1);
		}
	});
	it("retains alternating field history before scanline composition and inverts only the wash mask", () => {
		const passes = fieldPasses(fields);
		expect(passes).toHaveLength(10);
		expect(passes[6].source).toContain("vec2(vUv.x,1.-vUv.y)");
		expect(passes[6].inputs).toMatchObject({
			inputImageTexture2: -2,
			MaskImageTexture: -1,
		});
		expect(passes[7].inputs.inputImageTexture2).toBe(-3);
		expect(passes[9].inputs).toEqual({ nowImageTexture: 9 });
		expect(passes[9].history).toEqual({
			lastImageTexture: { cache: 0, age: 1 },
		});
		expect(passes[9].uniforms.scanH).toBe(2.8);
	});
	it("distinguishes an absent camera adjustment from a zero slider", () => {
		const implicit = fieldPasses(fields);
		expect(implicit.slice(0, 2).map((p) => p.uniforms.blurSize)).toEqual([
			3.9, 3.3,
		]);
		expect(implicit[3].uniforms).toMatchObject({ blurStep1: 2, sharpness: 4 });
		expect(implicit[4].uniforms).toEqual({
			inputWidth: 720,
			inputHeight: 1280,
			blurSize: 0.6,
		});
		expect(implicit[7].uniforms.uniAlpha1).toBe(0.7);
		const zero = fieldPasses({ ...fields, values: [0, 0, 0, 0] });
		expect(zero.slice(0, 2).map((p) => p.uniforms.blurSize)).toEqual([0, 0]);
		expect(zero[3].uniforms).toMatchObject({ blurStep1: 0, sharpness: 0 });
		expect(zero[4].uniforms.blurSize).toBe(0);
		expect(zero[7].uniforms.uniAlpha1).toBe(0);
		expect(zero[8].uniforms.gx).toBe(0);
	});
	it("starts the negative envelope at the host preroll and loops at 300 seconds", () => {
		const clock = negativeClock({ speed: 1 });
		expect(clock({ seconds: 0, historyChange: 0 })).toEqual([0, 1, 0.2, 0]);
		expect(clock({ seconds: 1.5, historyChange: 2 })[3]).toBeCloseTo(0.25);
		expect(clock({ seconds: 2, historyChange: 2 })[3]).toBe(0.5);
		expect(clock({ seconds: 3.7, historyChange: 2 })[3]).toBeCloseTo(0.25);
		expect(clock({ seconds: 299.8, historyChange: 0 })).toEqual([
			299.8, 1, 0, 0,
		]);
		expect(negativeClock({ speed: 0 })({ seconds: 1 })[2]).toBe(0);
	});
	it("keeps displacement, distortion and contrast histories independent", () => {
		const pass = negativePasses({ ...trails, values: [0, 0, 0, 0] });
		expect(pass[0].history?.inputImageTexture.cache).toBe(0);
		expect(pass[2].history?.inputImageTexture.cache).toBe(1);
		expect(pass[5].history?.inputImageTexture1.cache).toBe(2);
		expect(pass[6].history?.inputImageTexture).toEqual(
			pass[5].history?.inputImageTexture1
		);
		expect(pass[6].uniforms).toMatchObject({
			u_alpha: 0.7,
			u_alpha1: 0,
			u_filter: 0,
		});
		expect(negativePasses(trails)[6].uniforms.u_alpha).toBe(0.936);
	});
	it("rejects a material with missing stages before opening a worker", () => {
		expect(() => fieldPasses(trails)).toThrow(/interlaced/);
		expect(() => negativePasses(fields)).toThrow(/negative trail/);
	});
});
