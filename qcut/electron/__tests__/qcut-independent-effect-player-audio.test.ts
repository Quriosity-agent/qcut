// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	PLAYER_BANDS,
	PLAYER_WINDOW,
	spectrumEnd,
	spectrumBands,
	smoothSpectrum,
	playerAnalyzer,
} from "../qcut-independent-effect/player-spectrum.js";
import { playerPoints } from "../qcut-independent-effect/player-trace.js";

describe("player spectrum", () => {
	it("uses the extractor's partial first windows and integral hop timestamps", () => {
		const frames = [0, 1, 2, 3, 180, 2156];
		expect(frames.map((i) => spectrumEnd({ seconds: i / 24 }))).toEqual([
			1024, 3072, 7168, 9216, 334848, 3964928,
		]);
		expect(() => spectrumEnd({ seconds: -1 })).toThrow();
	});
	it("normalizes impulses by the full transform and excludes future samples", () => {
		const samples = new Float32Array(PLAYER_WINDOW + 1);
		samples[3] = 1;
		samples[PLAYER_WINDOW] = 0.5;
		const first = spectrumBands({ samples, end: 1024 });
		expect(first).toHaveLength(47);
		// The native Float32 butterflies put these bins one and two low bits below unity.
		for (const value of first)
			expect(Math.abs(value * PLAYER_WINDOW - 1)).toBeLessThanOrEqual(2 ** -23);
		expect(first[1] * PLAYER_WINDOW).toBe(1 - 2 ** -24);
		expect(first[21] * PLAYER_WINDOW).toBe(1 - 2 ** -23);
		const tail = spectrumBands({ samples, end: PLAYER_WINDOW + 4 });
		for (const value of tail)
			expect(Math.abs(value * PLAYER_WINDOW - 0.5)).toBeLessThanOrEqual(
				2 ** -24
			);
		expect(tail[40] * PLAYER_WINDOW).toBe(0.5 + 2 ** -24);
	});
	it("uses four weighted frames, clipping before smoothing", () => {
		const bins = (value: number) => new Float32Array(PLAYER_BANDS).fill(value);
		const loud = bins(1),
			silent = bins(0);
		expect(smoothSpectrum({ history: [loud] })[0]).toBeCloseTo(1.2);
		expect(smoothSpectrum({ history: [loud, silent] })[0]).toBeCloseTo(0.4224);
		expect(
			smoothSpectrum({ history: [silent, silent, silent, loud] })[0]
		).toBeCloseTo(0.0336);
		expect(() => smoothSpectrum({ history: [bins(Number.NaN)] })).toThrow();
		expect(() => smoothSpectrum({ history: [] })).toThrow();
	});
	it("reconstructs the same bands on jumps and never inherits the previous clip", () => {
		const read = (end: number) =>
			new Float32Array(PLAYER_BANDS).fill((end % 1777) / 50000);
		const analyze = playerAnalyzer({ read });
		const before = analyze({ frame: 13, frameRate: 30 });
		for (let i = 50; i > 30; i--) analyze({ frame: i, frameRate: 30 });
		expect(analyze({ frame: 13, frameRate: 30 })).toEqual(before);
		expect(analyze({ frame: 0, frameRate: 30, first: 13 })).toEqual(
			smoothSpectrum({ history: [read(spectrumEnd({ seconds: 13 / 30 }))] })
		);
	});
	it("keeps the resting line and suppresses nearby peaks", () => {
		expect(playerPoints({})[2]).toBe(0);
		const spectrum = new Float32Array(PLAYER_BANDS);
		spectrum[10] = 1;
		spectrum[11] = 0.99;
		spectrum[12] = 0.995;
		const data = playerPoints({ spectrum });
		expect(data[3]).toBeCloseTo(9 / 46);
		expect(data[4]).toBe(0);
		expect(data[7]).toBe(1);
		expect(data).not.toContain(spectrum[12]);
		expect(() => playerPoints({ spectrum: spectrum.slice(1) })).toThrow();
		expect(() => playerPoints({ spectrum: spectrum.fill(Infinity) })).toThrow();
	});
});
