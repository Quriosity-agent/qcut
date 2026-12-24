// @vitest-environment node
import { describe, it, expect } from "vitest";
import { trackValue } from "../qcut-independent-effect/layer-keys.js";
import {
	vibrationClock,
	vibrationRate,
} from "../qcut-independent-effect/layer-vibration-clock.js";
import { shutterPoses } from "../qcut-independent-effect/layer-vibration-shutter.js";
import { isVibration } from "../qcut-independent-effect/layer-vibration.js";

const channels = [
	["ADBE_Position_0_0", "540,960", "600,920"],
	["ADBE_Scale_0_1", "100,100", "105,110"],
	["ADBE_Rotate_Z_0_2", "0", "45"],
	["ADBE_IE_92959d1fb849aa97f8ff858-0001_0_0", "1", "2"],
	["ADBE_IE_2528058df9f12b8e1d3123e-0002_0_1", "50", "53"],
	["ADBE_IE_2528058df9f12b8e1d3123e-0003_0_2", "50", "46"],
	["ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0", "1", "2"],
	["ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0", "1", "2"],
];
const animation = Buffer.from(
	"local ae_attribute={" +
		channels
			.map(
				([name, a, b]) =>
					`["${name}"]={{{0,0,1,1},{0,90.000092},{{${a}},{${b}}}}}`
			)
			.join(",") +
		"}"
);
function frame({
	seconds,
	duration = 111.5,
}: {
	seconds: number;
	duration?: number;
}) {
	return { seconds, time: seconds % 3, duration };
}
describe("vibration material", () => {
	it("selects only the registered package family", () => {
		expect(isVibration("shake-glow")).toBe(true);
		expect(isVibration("shake")).toBe(false);
	});
	it("rejects missing tracks before the first frame", () => {
		expect(() =>
			vibrationClock({
				animation: Buffer.from("local ae_attribute={}"),
				values: [],
			})
		).toThrow();
	});
	it("retains the older ten subdivisions while supporting the fine export", () => {
		const key = {
			start: 0,
			end: 1,
			from: 0,
			to: 1,
			curve: [1 / 3, 1 / 3, 2 / 3, 2 / 3] as const,
		};
		expect(trackValue({ keys: [key], time: 0 })).toBeCloseTo(1 / 2048, 10);
		expect(trackValue({ keys: [key], time: 0, subdivisions: 14 })).toBeCloseTo(
			1 / 32768,
			10
		);
	});
	it("distinguishes an omitted slider from the explicit one-third detent", () => {
		expect(vibrationRate({})).toBe(0.33);
		expect(vibrationRate({ speed: 0.33 })).toBe(1 / 3);
		expect(vibrationRate({ speed: 0 })).toBe(0.165);
		expect(vibrationRate({ speed: 1 })).toBeCloseTo(0.66);
	});
	it("wraps at the same microsecond during a late seek in either direction", () => {
		const clock = vibrationClock({ animation, values: [] });
		const pose = (i: number) =>
			clock.cameraFrame(frame({ seconds: i / 24 }))[0];
		expect(pose(1599)).toBeGreaterThan(44);
		expect(pose(1600)).toBeLessThan(0.01);
		expect(pose(800)).toBeGreaterThan(44);
		expect(pose(1600)).toBeCloseTo(pose(0), 4);
	});
	it("holds the camera and fades over the last 300ms, respecting the minimum span", () => {
		const clock = vibrationClock({ animation, values: [] });
		const start = frame({ seconds: 2.7, duration: 1 });
		const half = frame({ seconds: 2.85, duration: 3 });
		expect(clock.cameraFrame(start)[3]).toBeCloseTo(2);
		expect(clock.cameraFrame(half)[3]).toBeCloseTo(1);
		expect(clock.brightness(half)).toBeCloseTo(clock.brightness(start) * 0.5);
		expect(clock.exposure(half)[0]).toBeCloseTo(clock.exposure(start)[0] * 0.5);
		expect(clock.warp(frame({ seconds: 3, duration: 3 }))).toEqual([0]);
	});
	it("disables geometry, warp and fringe independently", () => {
		const clock = vibrationClock({
			animation,
			values: [0.33, 0, 0.6, 0.5, 0.6, 0],
		});
		const f = frame({ seconds: 1 });
		expect(clock.offsets(f).every((v) => v === 0)).toBe(true);
		expect(clock.fringe(f).every((v) => v === 0)).toBe(true);
		expect(clock.warp(f)).toEqual([0]);
		expect(clock.brightness(f)).toBeGreaterThan(1);
	});
	it("packs a curved 32-tap shutter with a portrait rotation around the center", () => {
		const clock = {
			cameraFrame: () => [90, 1, 1, 2, 90, 1, 1],
			offsets: () => Array.from({ length: 34 }, (_, i) => i / 100),
		};
		const poses = shutterPoses({ clock, width: 1080, height: 1920 })(
			frame({ seconds: 0 })
		);
		expect(poses).toHaveLength(192);
		expect(poses[0]).toBe(0);
		expect(poses[3]).toBeCloseTo(9 / 16);
		expect(poses[4]).toBeCloseTo(-16 / 9);
		expect(poses[186]).toBeCloseTo(0.16);
		expect(poses[187]).toBeCloseTo(0.17);
	});
});
