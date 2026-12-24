// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	puzzleControls,
	puzzleFrame,
} from "../qcut-independent-effect/layer-puzzle.js";

describe("sliding puzzle composition", () => {
	const center = { x: 0.75, y: 0.625 };
	it("keeps the authored pivot until adjustment", () => {
		expect(puzzleControls({ values: [], center })).toMatchObject({
			scale: 1,
			opacity: 1,
			overrides: center,
		});
	});
	it("moves the mask and piece together relative to the upper-left corner", () => {
		expect(puzzleControls({ values: [1, 0, 0, 0, 0], center })).toEqual({
			speed: 1,
			scale: 0,
			overrides: { x: 0, y: 1 },
			opacity: 0,
		});
		expect(puzzleControls({ values: [0, 1, 1, 1, 1], center })).toEqual({
			speed: 0,
			scale: 2,
			overrides: { x: 1.5, y: 0.25 },
			opacity: 1,
		});
	});
	it("samples the separate slider track across a seek and the half-frame boundary", () => {
		const times = [0, 0.083333, 0.084, 2.999, 0.083333];
		expect(times.map((time) => puzzleFrame({ time }))).toEqual([
			0, 2, 3, 90, 2,
		]);
	});
});
