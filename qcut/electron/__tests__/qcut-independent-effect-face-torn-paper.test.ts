import { describe, expect, it } from "vitest";
import {
	paperMotion,
	paperFaces,
} from "../qcut-independent-effect/face-torn-paper-motion.js";
import { TORN_PAPER } from "../qcut-independent-effect/face-torn-paper-preset.js";
describe("torn paper composition", () => {
	it("matches repeatable random poses and steps once when skipping frames", () => {
		const step = paperMotion({ width: 180, height: 240, speed: 0.35 });
		const run = (seconds: number) => step({ sample: null, seconds });
		const first = run(0);
		expect(first.background[0]).toBeCloseTo(357.347076, 4);
		expect(first.background[1]).toBeCloseTo(482.453796, 4);
		expect(first.paper[3]).toBeCloseTo(0.00281749, 6);
		expect(run(0.02)).toEqual({ ...first, first: false });
		const changed = run(0.5);
		expect(changed.index).toBe(3);
		expect(changed.paper[3]).toBeCloseTo(12.44596, 4);
		expect(run(0)).toEqual(first);
	});
	it("encloses a group then cycles through separate face windows", () => {
		const sample = {
			points: [
				{ x: 30, y: 30 },
				{ x: 50, y: 70 },
			],
			secondary: {
				points: [
					{ x: 80, y: 60 },
					{ x: 110, y: 120 },
				],
			},
		};
		const face = (step: number) =>
			paperFaces({ width: 128, height: 224, sample, step });
		expect(face(0)).toMatchObject({ multiple: true, x: 70 / 128, w: 80 / 128 });
		expect(face(1)).toMatchObject({ multiple: false, x: 95 / 128 });
		expect(face(1)?.y).toBeCloseTo((224 - 120 + 0.6 * 60) / 224);
		expect(face(2)?.x).toBeCloseTo(40 / 128);
	});
	it("pins both 8-frame strips and bounds the no-face crop at every phase", () => {
		expect(TORN_PAPER.streams.map((s) => s.strips[0].frames)).toEqual([8, 8]);
		const run = paperMotion({ width: 1920, height: 1080, speed: 0.35 });
		for (let i = 0; i < 60; i++) {
			const { index, paper } = run({ sample: null, seconds: i / 24 });
			expect(index).toBeLessThan(8);
			expect(paper[2]).toBeGreaterThanOrEqual(144);
			expect(paper[2]).toBeLessThanOrEqual(1080);
			expect(paper[2] / paper[4]).toBeCloseTo(471 / 543);
		}
	});
});
