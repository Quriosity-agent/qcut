// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	brightnessUniform,
	festivalControls,
	isFestivalLayer,
} from "../qcut-independent-effect/layer-festival.js";
import { LAYER_FESTIVAL_PRESETS } from "../qcut-independent-effect/layer-festival-presets.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";

describe("title and scenery layers", () => {
	it.each([
		[-0.4, -0.4],
		[0, 0],
		[0.2, 0.06],
		[0.7, 0.21],
		[0.8, 0.27334],
		[1, 0.4],
	])("maps brightness %s", (level, expected) => {
		expect(brightnessUniform({ level })).toBeCloseTo(expected, 6);
	});
	it("keeps the title independent from the background and the vertical offset", () => {
		expect(
			festivalControls({ kind: "summer-palms", values: [0.37, 1, 0, 0.8] })
		).toEqual({
			speed: 0.37,
			offset: 250,
			scale: 1,
			intensity: 0,
			background: 0.8,
		});
		expect(
			festivalControls({
				kind: "football-confetti",
				values: [0.6, 0.5, 0, 0, 0],
			})
		).toEqual({
			speed: 0.6,
			offset: -200,
			scale: 0.7,
			intensity: 0.5,
			background: 0,
		});
		expect(isFestivalLayer("football-confetti")).toBe(true);
		expect(isFestivalLayer("unverified")).toBe(false);
	});
	it.each(
		LAYER_FESTIVAL_PRESETS
	)("primes $name only on the first lap, including a backwards seek", ({
		clips,
		kind,
	}) => {
		const defaults = festivalControls({ kind, values: [] });
		expect(defaults).toEqual({
			speed: undefined,
			offset: 0,
			scale: 1,
			intensity: 1,
			background: 1,
		});
		for (const clip of clips) {
			const clock = layerVideoClock({
				clip: { ...clip, keyDuration: kind === "summer-palms" ? 3.04 : 3 },
				timing: { speed: 0.72, primeOnce: true },
				frameRate: 24,
			});
			expect(clock({ seconds: 52 / 24 }).index).toBe(11);
			expect(clock({ seconds: 1 / 24 }).index).toBe(1);
			expect(clock({ seconds: 52 / 24 }).index).toBe(11);
			expect(clock({ seconds: 0 }).index).toBe(0);
		}
	});
});
