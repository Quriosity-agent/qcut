// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createFollowMotion } from "../qcut-independent-effect/follow-motion.js";
import { retimeMotion } from "../qcut-independent-effect/follow-retime.js";
import { FOLLOW_PROFILES } from "../qcut-independent-effect/follow-presets.js";

const animation = Buffer.from(
	"local ae_keyframes={" +
		'["AE_Transform_28-trs#p0_scale#vector"]={{{0,0,1,1},{0,5},{{100,100},{120,120}}}},' +
		'["S_Glow_50-effect0#brightness#number"]={{{0,0,1,1},{0,5},{{-1},{1}}}},' +
		'["Exposure_Root_74-effect0#exposure#number"]={{{0,0,1,1},{0,5},{{0.5},{-0.5}}}}}'
);
const frame = { time: 0, seconds: 0, duration: 15 };
const profile = FOLLOW_PROFILES.find(({ layout }) => layout === "retime");
function camera({
	values = [],
	aspect = 0.75,
}: {
	values?: number[];
	aspect?: number;
} = {}) {
	return retimeMotion({ animation, aspect, values });
}

describe("retimed follow camera", () => {
	it("pins both controllers and keeps the per-frame detector", () => {
		if (profile?.layout !== "retime")
			throw new Error("Missing retimed camera.");
		expect(profile.requiresMatte).toBe(false);
		expect(profile.choreography.segments[0]).toBe("AmazingFeature1");
		expect(profile.animation.segments[0]).toBe("AmazingFeature");
		const pins = [
			profile.choreography,
			profile.animation,
			...profile.controllers,
			...profile.shaders,
		];
		expect(new Set(pins.map((p) => p.segments.join("/"))).size).toBe(
			pins.length
		);
		for (const pin of pins) {
			expect(pin.size).toBeGreaterThan(0);
			expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it("scales the offset child in canvas coordinates", () => {
		const at = camera();
		const a = at.view(frame);
		expect(a.scale).toBeCloseTo(1, 5);
		expect(a.dx).toBeCloseTo(-0.002311, 5);
		expect(a.dy).toBeCloseTo(0.000641, 5);
		expect(camera({ aspect: 9 / 16 }).view(frame).dx).toBeLessThan(a.dx);
		const b = at.view({ ...frame, seconds: 2.5 });
		expect(b.scale).toBeCloseTo(1.1, 3);
		expect(b.dx).toBeGreaterThan(a.dx);
		expect(b.dy).toBeLessThan(a.dy);
	});
	it("distinguishes absent controls, zero strength and full gain", () => {
		const start = camera(),
			silent = camera({ values: [0, 0, 0, 0, 0, 0, 0] }),
			max = camera({ values: [1, 1, 1, 1, 1, 1, 1] });
		expect(start.brightness(frame)).toBeCloseTo(-1);
		expect(max.brightness(frame)).toBeCloseTo(-2);
		expect(start.exposure(frame)).toBeCloseTo(0.5);
		expect(silent.exposure(frame)).toBeCloseTo(0);
		expect(silent.brightness(frame)).toBeCloseTo(0);
		expect(silent.threshold).toBe(1);
		expect(start.threshold).toBeCloseTo(0.3);
		expect(max.threshold).toBe(0);
		expect(silent.view({ ...frame, seconds: 2.5 }).scale).toBe(1);
		expect(max.view({ ...frame, seconds: 1.25 }).scale).toBeCloseTo(1.12, 3);
		expect(max.view({ ...frame, seconds: 2.4999998 })).toEqual(max.view(frame));
	});
	it("applies the crop controller before the five-second pulse and releases at the clip end", () => {
		const step = createFollowMotion({
			layout: "retime",
			aspect: 0.75,
			values: [0.5, 0, 1, 1, 1, 0.7, 0.33],
			tracks: {
				size: { peak: 125, at: () => 100 },
				tilt: undefined,
				push: undefined,
			},
		});
		const faces = [{ x: 0.18, y: 0.15, width: 0.25, height: 0.4, roll: 0 }];
		const poses = Array.from({ length: 97 }, (_, i) =>
			step({ faces, seconds: i / 24, duration: 4 })
		);
		expect(poses[1].zoom).toBeCloseTo(0.995, 3);
		expect(poses[64].zoom).toBeLessThan(0.9);
		expect(poses[96].zoom).toBeCloseTo(1);
		expect(poses[96].angle).toBeCloseTo(0);
	});
	it("holds the idle clock for the final clamped turn even if it rounds to the target", () => {
		const phases: number[] = [];
		const tilt = {
			peak: 1,
			at: ({ progress }: { progress: number }) => {
				phases.push(progress);
				return ((progress === 0 ? 0.04 : 0.0425) * 360) / Math.PI;
			},
		};
		const step = createFollowMotion({
			layout: "retime",
			aspect: 9 / 16,
			values: [0.5, 0],
			tracks: { size: { peak: 125, at: () => 125 }, tilt, push: undefined },
		});
		const faces = [{ x: 0.4, y: 0.25, width: 0.2, height: 0.25, roll: 0 }];
		const poses = Array.from({ length: 160 }, (_, i) =>
			step({ seconds: i / 24, duration: 20, faces: i < 80 ? faces : [] })
		);
		const reached = poses.findIndex(({ angle }) => angle === 0.04);
		expect(reached).toBeGreaterThan(80);
		expect(phases[reached + 1]).toBe(phases[reached]);
		expect(phases[reached + 2]).toBeGreaterThan(phases[reached + 1]);
		expect(phases[reached + 3]).toBe(phases[reached + 2]);
	});
	it("rejects missing parent tracks", () => {
		expect(() =>
			retimeMotion({
				animation: Buffer.from("local ae_keyframes={}"),
				values: [],
				aspect: 1,
			})
		).toThrow();
	});
});
