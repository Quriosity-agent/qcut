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
	it("holds both turnaround frames of the lightning sequence", () => {
		const m = scanMotion({
			profile: PORTRAIT_SCANS[0],
			aspect: 1,
			frameRate: 24,
		});
		const got = [12, 13, 14, 16, 18, 26, 27, 28, 84, 85, 88].map((frame) => {
			const seconds = frame / 24;
			m.update({ seconds, pose: sample() });
			return m.indices()[0];
		});
		expect(got).toEqual([16, 16, 15, 12, 10, 0, 1, 2, 16, 16, 12]);
		const slow = scanMotion({
			profile: PORTRAIT_SCANS[0],
			aspect: 1,
			frameRate: 60,
		});
		for (const frame of [0, 66, 68]) {
			slow.update({ seconds: frame / 60, pose: sample() });
			expect(slow.indices()).toEqual([0]);
		}
	});
	it("swaps only on visible forward crossings and preserves the prepared order over a wrap", () => {
		const m = scanMotion({
			profile: PORTRAIT_SCANS[0],
			aspect: 1,
			frameRate: 24,
		});
		const frames = [240, 509, 511, 534, 576, 589, 591, 600, 604, 648, 666];
		const got: number[] = [];
		const visible = new Set(frames);
		for (let frame = 0; frame <= 666; frame++) {
			const pose = visible.has(frame) ? sample() : null;
			m.update({ seconds: frame / 24, pose });
			if (pose) got.push(m.indices()[0]);
		}
		expect(got).toEqual([14, 7, 10, 4, 1, 0, 3, 14, 2, 1, 10]);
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
