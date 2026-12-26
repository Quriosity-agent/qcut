import { describe, expect, it } from "vitest";
import { BODY_SHOULDERS } from "../qcut-independent-effect/body-shoulder-presets.js";
import {
	bodyShoulderGraph,
	shoulderMotion,
} from "../qcut-independent-effect/body-shoulder.js";
import { bodyAverage } from "../qcut-independent-effect/body-pair-motion.js";

const settings = { width: 1080, height: 1920, values: [] };
function subject({
	neck = 0.8,
	hip = 0.4,
}: {
	neck?: number;
	hip?: number;
} = {}) {
	const points = Array.from({ length: 18 }, () => ({
		x: 0.5,
		y: 0.5,
		valid: true,
		score: hip,
	}));
	points[1] = { ...points[1], x: 0.6555555462837219, y: 0.515625, score: neck };
	return {
		rect: { x: 5 / 12, y: 0, width: Math.fround(7 / 12), height: 1 },
		points,
	};
}

describe("skeleton-bound overlays", () => {
	it("weights five samples including empty history and expires the oldest", () => {
		const avg = bodyAverage();
		const norm = 1 + 0.99 + 0.99 ** 2 + 0.99 ** 3 + 0.99 ** 4;
		expect(avg({ value: 1 })).toBeCloseTo(1 / norm, 12);
		for (let i = 0; i < 4; i++) avg({ value: 0 });
		expect(avg({ value: 0 })).toBeCloseTo(0, 12);
	});
	it("keeps the authored rotation until both hips are reliable", () => {
		const project = shoulderMotion({ ...settings, profile: BODY_SHOULDERS[0] });
		const [first] = project({ pose: subject() });
		expect(first.angle).toBeCloseTo(-8.34598, 4);
		expect(first.x).toBeCloseTo(0.5 + (0.5 * 0.255621284) / 0.425743103, 6);
		expect(first.y).toBeCloseTo(
			0.5 + (0.5 * (-0.246503174 + 0.08)) / 0.425743103,
			6
		);
		const [tilted] = project({ pose: subject({ hip: 0.75 }) });
		expect(tilted.angle).toBeCloseTo((-Math.atan(1 / 32) * 180) / Math.PI, 7);
		expect(project({ pose: null })).toEqual([{ scale: 0 }]);
		expect(project({ pose: subject() })[0].angle).toEqual(tilted.angle);
	});
	it("filters both knife pivots together without consuming a low-neck sample", () => {
		const profile = BODY_SHOULDERS[1];
		const project = shoulderMotion({ ...settings, profile });
		expect(project({ pose: subject({ neck: 0.74 }) })).toEqual([
			{ scale: 0 },
			{ scale: 0 },
		]);
		const pose = subject({ hip: 0.9 });
		const [left, right] = project({ pose });
		expect(left.angle).toBeCloseTo(
			(-Math.atan(1 / 32) * 180) /
				Math.PI /
				(1 + 0.99 + 0.99 ** 2 + 0.99 ** 3 + 0.99 ** 4),
			7
		);
		expect(left.angle).toBe(right.angle);
		expect(left.x).not.toBe(right.x);
		expect(left.scaleX).not.toBe(right.scaleX);
		const small = shoulderMotion({ ...settings, profile, values: [0, 0] })({
			pose,
		})[0];
		expect(small.scaleY).toBeCloseTo((left.scaleY ?? 0) / 1.5, 6);
		expect(small.y).toBeLessThan(left.y ?? 0);
	});
	it.each(
		BODY_SHOULDERS
	)("seeks $name on the absolute sequence clock", (profile) => {
		expect(() => bodyShoulderGraph({ ...settings, profile })).toThrow(
			/skeleton/
		);
		const graph = bodyShoulderGraph({
			...settings,
			profile,
			readPose: () => subject(),
		});
		graph.update({ seconds: 0.375 });
		expect(graph.indices()).toEqual(profile.streams.map(() => 6));
		graph.update({ seconds: 0 });
		expect(graph.indices()).toEqual(profile.streams.map(() => 0));
	});
});
