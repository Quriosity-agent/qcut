import { describe, expect, it } from "vitest";
import { PORTRAIT_SCANS } from "../qcut-independent-effect/portrait-scan-presets.js";
import { scanMotion } from "../qcut-independent-effect/portrait-scan.js";
import { torsoTracker } from "../qcut-independent-effect/body-torso.js";

function sample({ x = 0.5, score = 1 }: { x?: number; score?: number } = {}) {
	return {
		points: Array.from({ length: 18 }, () => ({
			x,
			y: 0.5,
			valid: true,
			score,
		})),
		rect: { x: 0, y: 0, width: 0.5, height: 1 },
	};
}

describe("portrait scan", () => {
	it("uses the previous center and the latest torso bounds with the native first tick singularity", () => {
		const track = torsoTracker();
		expect(track({ pose: sample() }).center).toEqual({ x: 0, y: 0 });
		expect(track({ pose: sample({ x: 0.625 }) }).center).toBeUndefined();
		const next = track({ pose: sample({ x: 0.25 }) });
		expect(next.center).toEqual({ x: 0.25, y: 0 });
		expect(next.torso?.scale).toBe(0.75);
		expect(track({ pose: sample({ score: 0.4 }) }).torso).toBeUndefined();
		expect(track({ pose: null }).torso).toBeUndefined();
		expect(track({ pose: sample() }).center?.x).toBe(-0.5);
	});
	it("uses a square sprite, keeps the beam independent and clips the third repeat", () => {
		const m = scanMotion({
			profile: PORTRAIT_SCANS[0],
			aspect: 2,
			frameRate: 4,
		});
		m.update({ seconds: 0, pose: sample() });
		expect(m.transform()).toEqual([0.5, 0.3125, 1.5, 0.75]);
		expect(m.trace()).toEqual([180]);
		m.update({ seconds: 0.25, pose: sample() });
		expect(m.transform()).toEqual([0, 0, 0, 0]);
		expect(m.trace()[0]).toBeCloseTo(240);
		m.update({ seconds: 1, pose: null });
		expect(m.trace()).toEqual([270]);
		expect(m.flash()).toEqual([0]);
		m.update({ seconds: 1.5, pose: sample() });
		expect(m.transform()).toEqual([0, 0, 0, 0]);
		expect(m.flash()).toEqual([1]);
		m.update({ seconds: 3, pose: sample() });
		expect(m.indices()).toEqual([7]);
		expect(m.transform()[2]).toBe(1.5);
	});
});
