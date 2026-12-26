import { describe, expect, it } from "vitest";
import {
	bodyElectricGraph,
	electricFinished,
	electricMotion,
} from "../qcut-independent-effect/body-electric.js";
import { BODY_ELECTRICS } from "../qcut-independent-effect/body-electric-presets.js";

function at({
	x = 0.5,
	y = 0.6,
	score = 0.9,
}: {
	x?: number;
	y?: number;
	score?: number;
} = {}) {
	return {
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
		rect: { x: 0, y: 0, width: 1, height: 1 },
	};
}

describe("electric ring", () => {
	it("keeps the material center until a skeleton appears, then holds it across loss", () => {
		const m = electricMotion({ width: 480, height: 640, speed: 0.5 });
		m.update({ seconds: 0.25, pose: null });
		expect(m.clock()).toEqual([0.125, 0.5, 0]);
		m.update({ seconds: 0.5, pose: at() });
		expect(m.clock()[1]).toBeCloseTo(0.18);
		expect(m.clock()[2]).toBeCloseTo(0.12 / 0.75 / 1.5);
		m.update({ seconds: 0.75, pose: null });
		expect(m.clock()[1]).toBeCloseTo(0.18);
		expect(m.clock()[0]).toBeCloseTo(0.375);
	});
	it("refreshes the history on confidence recovery without moving until the neck changes", () => {
		const m = electricMotion({ width: 1080, height: 1920, speed: 0.5 });
		m.update({ seconds: 0, pose: at({ score: 0.5 }) });
		m.update({ seconds: 1 / 24, pose: at({ x: 0.48, score: 0.43 }) });
		m.update({ seconds: 2 / 24, pose: at({ x: 0.48 }) });
		expect(m.clock()[1]).toBe(0.03);
		m.update({ seconds: 3 / 24, pose: at({ x: 0.47 }) });
		expect(m.clock()[1]).toBeCloseTo(0.03 + 0.1 * 0.47 + 0.6 * 0.48);
		expect(m.clock()[2]).toBeCloseTo((0.7 * 0.6 - 0.06) / 0.5625 / 1.5);
	});
	it("stops only when even out-of-frame pose coordinates cannot light the screen", () => {
		const settings = { profile: BODY_ELECTRICS[0], width: 1080, height: 1920 };
		const done = electricFinished({ ...settings, values: [] });
		expect(done({ seconds: 10 })).toBe(false);
		expect(done({ seconds: 16 })).toBe(true);
		expect(done({ seconds: 0 })).toBe(false);
		const slow = electricFinished({ ...settings, values: [1, 1, 1, 1, 0] });
		expect(slow({ seconds: 60 })).toBe(false);
		expect(slow({ seconds: 70 })).toBe(true);
		const tall = electricFinished({ ...settings, values: [], width: 360 });
		expect(tall({ seconds: 16 })).toBe(false);
	});
	it("uses the unscaled landscape offset", () => {
		const m = electricMotion({ width: 1920, height: 1080, speed: 0.1 });
		m.update({ seconds: 2, pose: at() });
		expect(m.clock()[1]).toBeCloseTo(0.05);
		expect(m.clock()[2]).toBeCloseTo(-0.08);
	});
	it("requires skeleton capture even for a clip with no body in the first frame", () => {
		expect(() =>
			bodyElectricGraph({
				profile: BODY_ELECTRICS[0],
				width: 16,
				height: 16,
				values: [],
				shaders: [],
			})
		).toThrow("skeleton");
	});
});
