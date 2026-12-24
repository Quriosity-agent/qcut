// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cinemaLevels,
	isCinema,
} from "../qcut-independent-effect/layer-cinema.js";
import { LAYER_CINEMA_PRESETS } from "../qcut-independent-effect/layer-cinema-presets.js";

describe("film matte adjustments", () => {
	it("keeps authored levels until each slider is touched", () => {
		expect(cinemaLevels({ values: [] })).toEqual({
			exposure: 1.3,
			opacity: 0.7,
			grain: 0.08,
		});
		expect(cinemaLevels({ values: [0, 0, 0, 0] })).toEqual({
			exposure: 1.3,
			opacity: 0,
			grain: 0,
		});
		expect(cinemaLevels({ values: [1, 1, 1, 1] })).toEqual({
			exposure: 3.3,
			opacity: 1.4,
			grain: 0.04,
		});
		const values = cinemaLevels({ values: [0.72, 0.34, 0.64, 0.42] });
		expect(values.exposure).toBeCloseTo(1.98);
		expect(values.opacity).toBeCloseTo(0.896);
		expect(values.grain).toBeCloseTo(0.0168);
	});
	it("requires the pinned film and strip resources", () => {
		const film = LAYER_CINEMA_PRESETS.find((p) => p.kind === "film-matte");
		expect(isCinema("film-matte")).toBe(true);
		expect(isCinema("film")).toBe(false);
		expect(film?.textures).toHaveLength(3);
		expect(film?.streams[0].strips[0].frames).toBe(92);
	});
});
