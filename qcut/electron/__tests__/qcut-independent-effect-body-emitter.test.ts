import { describe, expect, it } from "vitest";
import {
	emitterMotion,
	type Emitter,
} from "../qcut-independent-effect/body-emitter-motion.js";
import { BODY_EMITTERS } from "../qcut-independent-effect/body-emitter-presets.js";

function pose({ x = 0.4, score = 1, tilt = 0, width = 0.5 } = {}) {
	return {
		rect: { x: 0.1, y: 0.1, width, height: 0.8 },
		points: Array.from({ length: 18 }, (_, i) => ({
			x: i === 1 ? x : x + tilt,
			y: i === 1 ? 0.25 : 0.75,
			valid: true,
			score,
		})),
	};
}
function setup({
	layout,
	values = [],
}: {
	layout: Emitter["layout"];
	values?: number[];
}) {
	const profile = BODY_EMITTERS.find((p) => p.layout === layout);
	if (!profile) throw new Error("Missing emitter");
	return emitterMotion({ profile, values, aspect: 2, frameRate: 25 });
}
describe("body emitter timelines", () => {
	it("uses one strip with independently delayed, rotating rings", () => {
		const m = setup({ layout: "rings" });
		m.update({ seconds: 0, pose: pose() });
		expect(m.indices()).toEqual([0, 0, 0]);
		expect(m.transform({ index: 2 })[2]).toBeGreaterThan(0);
		m.update({ seconds: 0.04, pose: pose() });
		expect(m.transform({ index: 2 })[2]).toBe(0);
		m.update({ seconds: 0.8, pose: pose({ x: 0.6, tilt: 0.25 }) });
		expect(m.indices()).toEqual([3, 8, 13]);
		const middle = m.transform({ index: 1 });
		expect((m.transform({ index: 0 })[0] + middle[0]) / 2).toBeCloseTo(0.4);
		expect(middle[5]).toBeCloseTo(2 / Math.sqrt(5));
		expect(middle[6]).toBeCloseTo(-1 / Math.sqrt(5));
		expect(m.transform({ index: 0 })[0]).toBeGreaterThan(middle[0]);
		expect(m.transform({ index: 2 })[0]).toBeLessThan(middle[0]);
		m.update({ seconds: 1.96, pose: pose() });
		expect(m.transform({ index: 1 })[2]).toBe(0);
		expect(m.transform({ index: 2 })[2]).toBeGreaterThan(0);
	});
	it("hides weak joints and resumes at the last center with the new bounds", () => {
		const m = setup({ layout: "voltage", values: [0.5, 0.3, 0.75] });
		m.update({ seconds: 0.1, pose: null });
		m.update({ seconds: 0.5, pose: pose() });
		expect(m.transform({ index: 0 })[2]).toBe(0);
		m.update({ seconds: 0.8, pose: pose({ score: 0.4, x: 0.9 }) });
		expect(m.transform({ index: 0 })[2]).toBe(0);
		m.update({ seconds: 0.84, pose: pose({ x: 0.6, width: 0.75 }) });
		const [x, y, w, h, hue] = m.transform({ index: 0 });
		expect(x).toBeCloseTo(0.4);
		expect(y).toBeCloseTo(0.6);
		expect(w).toBeCloseTo(2.4);
		expect(h).toBeCloseTo(1.2);
		expect(hue).toBe(0.3);
		m.update({ seconds: 0.88, pose: null });
		expect(m.transform({ index: 0 })[2]).toBe(0);
		m.update({ seconds: 2.3, pose: pose() });
		expect(m.transform({ index: 0 })[2]).toBe(0);
	});
	it("keeps the authored flame hue separate from the timed composite", () => {
		const m = setup({ layout: "flame", values: [1, 0.2] });
		m.update({ seconds: 0.84, pose: null });
		expect(m.transform({ index: 0 })).toEqual([
			0.53125, 0.52734375, 1.978125, 0.9890625, 1,
		]);
		expect(m.mix()[0]).toBe(1);
		expect(m.mix()[3]).toBe(0.2);
		m.update({ seconds: 1.4, pose: null });
		expect(m.mix()[0]).toBe(0);
		expect(m.transform({ index: 0 })[2]).toBe(0);
	});
	it("freezes a zero-speed tail at its first frame after the authored delay", () => {
		const m = setup({ layout: "fox", values: [0, 0.5, 0] });
		m.update({ seconds: 0.04, pose: null });
		m.update({ seconds: 0.08, pose: pose() });
		expect(m.transform({ index: 0 })[2]).toBe(0);
		m.update({ seconds: 2, pose: pose() });
		expect(m.indices()).toEqual([0]);
		expect(m.transform({ index: 0 })[2]).toBeCloseTo(0.7);
		expect(() => m.update({ seconds: NaN, pose: null })).toThrow();
	});
});
