// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PORTRAIT_ANGELS } from "../qcut-independent-effect/portrait-angel-presets.js";
import {
	angelFinished,
	angelMotion,
} from "../qcut-independent-effect/portrait-angel.js";
import {
	projectFaceMesh,
	rotate,
} from "../qcut-independent-effect/face-prop-transform.js";

const profile = PORTRAIT_ANGELS[0];
const frameRate = 4;
describe("3D halo and flower sequence", () => {
	it("projects a local offset through the tracked basis and respects the portrait aspect", () => {
		const m = projectFaceMesh({
			camera: { axes: rotate({}), origin: [0, 0, -12] },
			width: 1080,
			height: 1920,
			offset: [0, 4.55, 0],
			scale: [0.3, 0.3, 0.3],
		});
		expect(m).toHaveLength(16);
		expect(m[0]).toBeCloseTo((32 / 9) * 0.3);
		expect(m[5]).toBeCloseTo(0.6);
		expect(m[11]).toBeCloseTo(-0.3);
		expect(m[13]).toBeCloseTo(9.1);
		expect(m[15]).toBe(12);
		expect(m[14]).toBeLessThan(m[15]);
	});
	it("switches the mesh directly to the first advancing flower frame", () => {
		const effect = angelMotion({ profile, values: [1], frameRate });
		effect.update({ seconds: 0 });
		expect(effect.ring()).toBe(false);
		effect.update({ seconds: 1 });
		expect(effect.ring()).toBe(true);
		expect(effect.garland()).toBe(false);
		effect.update({ seconds: 1.25 });
		expect(effect.ring()).toBe(false);
		expect(effect.garland()).toBe(true);
		expect(effect.indices()[1]).toBe(4);
		effect.update({ seconds: 1.5 });
		expect(effect.indices()[1]).toBe(8);
		effect.update({ seconds: 1.75 });
		expect(effect.indices()[1]).toBe(16);
		effect.update({ seconds: 4 });
		expect(effect.garland()).toBe(false);
		expect(effect.sweep()).toEqual([0, 0, 0]);
		expect(effect.indices()).toEqual([0, 0]);
	});
	it("keeps the ribbon sample clock ahead of the outline clock", () => {
		const effect = angelMotion({ profile, values: [], frameRate });
		const trace = Array.from({ length: 24 }, (_, index) => {
			effect.update({ seconds: index / frameRate });
			return [effect.indices()[0], effect.sweep()[2]];
		});
		expect(trace.slice(16, 22)).toEqual([
			[7, 0],
			[15, 1],
			[23, 1],
			[31, 1],
			[39, 1],
			[48, 1],
		]);
		expect(trace[22]).toEqual([3, 1]);
		expect(trace[23][1]).toBe(0);
	});
	it.each([
		0, 0.33, 1,
	])("stops scheduling only after every layer has expired at %s", (value) => {
		const settings = { profile, values: [value], frameRate: 24 };
		const motion = angelMotion(settings);
		const done = angelFinished(settings);
		let active = 0,
			skipped = 0;
		for (let i = 0; i < 480; i++) {
			const tick = { seconds: i / 24 };
			motion.update(tick);
			if (motion.garland()) active++;
			if (done(tick)) {
				skipped++;
				expect(motion.sweep()).toEqual([0, 0, 0]);
				expect(motion.garland() || motion.ring()).toBe(false);
			}
		}
		expect(skipped).toBeGreaterThan(0);
		expect(active).toBeGreaterThan(0);
	});
});
