import { describe, expect, it } from "vitest";
import { BODY_GEOMETRY } from "../qcut-independent-effect/body-geometry-presets.js";
import {
	geometryFinished,
	geometryMotion,
} from "../qcut-independent-effect/body-geometry.js";
import { shoulderRig } from "../qcut-independent-effect/body-shoulders.js";

const options = {
	profile: BODY_GEOMETRY[0],
	width: 1080,
	height: 1920,
	frameRate: 24,
	values: [],
};
function pose({ x = 0.5, score = 1 }: { x?: number; score?: number } = {}) {
	const points = Array.from({ length: 18 }, () => ({
		x,
		y: 0.5,
		valid: true,
		score,
	}));
	return { rect: { x: 0, y: 0, width: 1, height: 1 }, points };
}

describe("shoulder geometry", () => {
	it("gates the two arrows separately and switches the glow every 50 ms", () => {
		const m = geometryMotion(options);
		function at({ frame }: { frame: number }) {
			m.update({ seconds: frame / 24, pose: null });
			return m.clock();
		}
		at({ frame: 1 });
		expect(m.arrow({ left: true })[2]).toBeGreaterThan(0);
		expect(m.arrow({ left: false })[2]).toBe(0);
		at({ frame: 10 });
		expect(m.arrow({ left: false })[2]).toBeGreaterThan(0);
		expect(at({ frame: 15 })[3]).toBe(0);
		expect(at({ frame: 16 })).toEqual([1, 2.5, 1, 1]);
		expect(at({ frame: 18 })).toEqual([0, 0, 1, 1]);
		expect(at({ frame: 19 })).toEqual([1, 2.5, 1, 1]);
	});
	it("locks the left shoulder but follows the right and rearms on a new activation", () => {
		const rig = shoulderRig({ aspect: 1, reference: 0.35 });
		rig.update({ pose: pose(), active: true });
		rig.update({ pose: pose({ x: 0.3 }), active: true });
		expect(rig.transform({ left: true, visible: true })[0]).toBeCloseTo(0.55);
		expect(rig.transform({ left: false, visible: true })[0]).toBeCloseTo(0.3);
		rig.update({ pose: null, active: false });
		rig.update({ pose: pose({ x: 0.6 }), active: true });
		expect(rig.transform({ left: true, visible: true })[0]).toBeCloseTo(0.65);
		rig.update({ pose: null, active: true });
		expect(rig.transform({ left: true, visible: true })[0]).toBeCloseTo(0.6);
	});
	it("advances the triangle atlas from its only seek at normal playback speed", () => {
		const m = geometryMotion(options);
		for (let i = 0; i <= 49; i++) {
			m.update({ seconds: i / 24, pose: null });
			if (i === 31) expect(m.indices()[1]).toBe(0);
			if (i === 40) expect(m.indices()[1]).toBe(6);
		}
		expect(m.indices()[1]).toBe(12);
		expect(m.visible()).toBe(true);
	});
	it("rounds the half-second atlas seek before selecting the frame", () => {
		for (const [value, frame] of [
			[0, 4],
			[1, 16],
		]) {
			const m = geometryMotion({ ...options, frameRate: 4, values: [value] });
			m.update({ seconds: 0.25, pose: null });
			expect(m.indices()[0]).toBe(frame);
		}
	});
	it("finishes only after all three elements expire", () => {
		const done = geometryFinished(options);
		expect(done({ seconds: 2.5 })).toBe(false);
		expect(done({ seconds: 2.6 })).toBe(true);
		expect(geometryFinished({ ...options, values: [0] })({ seconds: 4 })).toBe(
			false
		);
	});
});
