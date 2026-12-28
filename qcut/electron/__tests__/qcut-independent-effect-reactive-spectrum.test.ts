import { describe, expect, it } from "vitest";
import {
	particleClock,
	particleColor,
} from "../qcut-independent-effect/audio-particles.js";
import { AUDIO_PARTICLES } from "../qcut-independent-effect/audio-particles-preset.js";
import { curtainMotion } from "../qcut-independent-effect/audio-curtain-motion.js";
import { AUDIO_CURTAIN } from "../qcut-independent-effect/audio-curtain-preset.js";
import {
	FEATURE_BANDS,
	hasReactiveSpectrum,
	reactiveSpectrum,
	readReactiveSpectrum,
} from "../qcut-independent-effect/reactive-spectrum.js";

function pulse({
	level = 248,
	bass = 0.03,
}: {
	level?: number;
	bass?: number;
} = {}) {
	const frame = new Float32Array(FEATURE_BANDS);
	frame[4] = bass;
	frame[FEATURE_BANDS - 1] = level / 255;
	return frame;
}
describe("shared transient spectrum", () => {
	it("extracts an attack from a synthetic click and leaves a steady signal quiet", () => {
		const samples = new Float32Array(8192);
		expect(
			readReactiveSpectrum({
				spectrum: reactiveSpectrum({ samples, end: 8192 }),
			})
		).toEqual({ onset: 0, energy: 0 });
		samples.fill(0.8, 7680, 7936);
		const trigger = readReactiveSpectrum({
			spectrum: reactiveSpectrum({ samples, end: 8192 }),
		});
		expect(trigger.onset).toBe(1);
		expect(trigger.energy).toBeGreaterThan(0);
		samples.fill(0.8);
		expect(
			readReactiveSpectrum({
				spectrum: reactiveSpectrum({ samples, end: 8192 }),
			}).onset
		).toBe(0);
	});
	it("selects the curtain and particle profiles without changing the player contract", () => {
		expect(hasReactiveSpectrum(AUDIO_CURTAIN)).toBe(true);
		expect(hasReactiveSpectrum(AUDIO_PARTICLES)).toBe(true);
		expect(hasReactiveSpectrum({ effectId: "other" })).toBe(false);
		for (const spectrum of [
			new Float32Array(47),
			pulse({ level: -1 }),
			pulse({ bass: Number.NaN }),
		]) {
			expect(() => readReactiveSpectrum({ spectrum })).toThrow();
		}
	});
});

describe("rainbow curtain triggers", () => {
	it("follows the first captured 24 fps beam and holds until the next rising edge", () => {
		const tick = curtainMotion({ width: 180, height: 240, values: [] });
		expect(tick({ seconds: 0 }).count).toBe(0);
		const first = tick({ seconds: 1 / 24, spectrum: pulse(), center: 0.5 });
		expect(first.count).toBe(1);
		expect(first.main[0]).toBeCloseTo(0.2, 6);
		expect(first.main[1]).toBeCloseTo(-0.674, 6);
		expect(first.main[2]).toBeCloseTo(-0.00826997, 6);
		expect(first.main[3]).toBeCloseTo(0.8746674, 6);
		expect(first.extra[2]).toBeCloseTo(0.9, 6);
		expect(tick({ seconds: 2 / 24, spectrum: pulse() }).count).toBe(1);
		tick({ seconds: 3 / 24 });
		expect(tick({ seconds: 4 / 24, spectrum: pulse() }).count).toBe(2);
		expect(tick({ seconds: 1.2 }).count).toBe(0);
		expect(tick({ seconds: 0, spectrum: pulse() }).main[2]).toBeCloseTo(
			-0.00826997,
			6
		);
	});
	it("keeps control thresholds independent of low-band strength and caps active beam slots", () => {
		const tick = curtainMotion({ width: 1920, height: 1080, values: [0.65] });
		expect(tick({ seconds: 0, spectrum: pulse({ level: 119 }) }).count).toBe(0);
		for (let i = 0; i < 9; i++) {
			const beam = tick({
				seconds: i / 24 + 0.01,
				spectrum: pulse({ bass: 0 }),
			});
			expect(beam.extra[0]).toBe(1);
			expect(beam.count).toBe(Math.min(i + 1, 5));
			tick({ seconds: i / 24 + 0.03 });
		}
	});
});

describe("audio-driven particle emitter", () => {
	it("integrates the 20–130 Hz normalized drive and excludes coarse seeks", () => {
		const tick = particleClock({ speed: 0.33, intensity: 0.75 });
		expect(tick({ seconds: 0 })).toBe(0);
		expect(tick({ seconds: 1 / 24, spectrum: pulse() })).toBeCloseTo(
			0.013445,
			5
		);
		expect(tick({ seconds: 2 / 24, spectrum: pulse() })).toBeCloseTo(
			0.03238637,
			5
		);
		expect(tick({ seconds: 1 })).toBeCloseTo(0.03238637, 5);
		expect(tick({ seconds: 0 })).toBe(0);
		expect(tick({ seconds: 0.25 })).toBe(0);
	});
	it("respects the gray slider corner and hue wrap", () => {
		expect(particleColor({ hue: 0, saturation: 0.75, value: 1 })).toEqual([
			0.75, 0.75, 0.75,
		]);
		expect(particleColor({ hue: 0.01, saturation: 1, value: 1 })).toEqual([
			1, 0, 0,
		]);
		expect(particleColor({ hue: 0.34, saturation: 1, value: 1 })).toEqual([
			0, 1, 0,
		]);
		expect(particleColor({ hue: 1, saturation: 1, value: 1 })).toEqual([
			1, 0, 0,
		]);
	});
});
