import { expect, it, describe } from "vitest";
import {
	waveMotion,
	type Wave,
} from "../qcut-independent-effect/body-wave-motion.js";
import { BODY_WAVES } from "../qcut-independent-effect/body-wave-presets.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";

function motion({
	layout,
	values = [],
}: {
	layout: Wave["layout"];
	values?: number[];
}) {
	const profile = BODY_WAVES.find((v) => v.layout === layout);
	if (!profile) throw new Error("Missing preset");
	return waveMotion({ profile, frameRate: 4, width: 480, height: 640, values });
}

function body({
	score = 0.4,
	x = 0.75,
}: {
	score?: number;
	x?: number;
} = {}): BodyPose {
	const points = Array.from({ length: 18 }, () => ({
		x: 0.5,
		y: 0.25,
		valid: true,
		score,
	}));
	points[7] = { x, y: 0.6, valid: true, score };
	points[4] = { x: 0, y: 0, valid: true, score: 0.4 };
	points[8].y = 0.75;
	points[11].y = 0.75;
	return { points, rect: { x: 0, y: 0, width: 0.5, height: 0.5 } };
}

describe("tracked shock waves", () => {
	it("keeps the two sprite clocks independent from the wave and from each other", () => {
		const m = motion({ layout: "dream" });
		m.update({ seconds: 0, pose: null });
		expect(m.indices()).toEqual([0, 0]);
		expect(m.visible({ index: 0 })).toBe(false);
		expect(m.visible({ index: 1 })).toBe(true);
		m.update({ seconds: 0.25, pose: null });
		expect(m.indices()).toEqual([6, 8]);
		expect(m.wave()[0]).toBeCloseTo(0.5, 12);
		m.update({ seconds: 0.5, pose: null });
		expect(m.indices()).toEqual([10, 0]);
		expect(m.visible({ index: 1 })).toBe(false);
		m.update({ seconds: 0.75, pose: null });
		expect(m.visible({ index: 0 })).toBe(false);
		expect(m.wave()[0]).toBeCloseTo(1, 12);
	});
	it("uses the first available wrists for the entire burst, rejecting exact threshold scores", () => {
		const m = motion({ layout: "dream" });
		m.update({ seconds: 0, pose: body() });
		m.update({ seconds: 0.25, pose: body({ score: 0.8 }) });
		const left = m.hand({ index: 0 });
		expect(left[0]).toBe(0.75);
		expect(left[1]).toBeCloseTo(0.6);
		expect(left[3]).toBeCloseTo(
			(0.42 * (1 - 0.99 ** 5)) / (0.01 * (2 * 0.99 + 2))
		);
		expect(m.hand({ index: 1 })[0]).toBe(0.5);
		expect(m.wave()[1]).toBeCloseTo(0.375);
		m.update({ seconds: 0.5, pose: body({ x: 0.1, score: 0.9 }) });
		expect(m.hand({ index: 0 })).toEqual(left);
		m.update({ seconds: 1, pose: null });
		expect(m.wave()[1]).toBeCloseTo(0.375);
	});
	it("anchors the matte sweep to the torso even below the shoulder follow threshold", () => {
		const m = motion({ layout: "transform" });
		m.update({ seconds: 0, pose: null });
		expect(m.background()).toEqual([1, 1, -0.35, -0.35, 0, 0]);
		m.update({ seconds: 0.25, pose: body() });
		expect(m.background()[5]).toBeCloseTo(0.4);
		expect(m.background()[2]).toBeCloseTo(0.19133333);
		expect(m.indices()).toEqual([0, 9]);
		m.update({ seconds: 0.5, pose: null });
		expect(m.background()[4]).toBe(0.5);
		expect(m.background()[5]).toBeCloseTo(0.4, 12);
		expect(m.wave()[0]).toBe(-1);
		m.update({ seconds: 0.75, pose: null });
		expect(m.wave()[0]).toBeCloseTo(0.06);
		expect(m.background()[0]).toBe(0);
		expect(m.indices()).toEqual([4, 0]);
	});
	it("applies the 0.5 to 2.5 speed range before opening the foreground mask", () => {
		const m = motion({ layout: "transform", values: [1, 0.25] });
		m.update({ seconds: 0.25, pose: null });
		expect(m.wave()[0]).toBeCloseTo(0.15);
		expect(m.hue).toBe(0.25);
		m.update({ seconds: 0.5, pose: null });
		expect(m.background()[1]).toBe(0);
		expect(m.visible({ index: 0 })).toBe(false);
	});
});
