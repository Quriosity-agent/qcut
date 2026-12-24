// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	borderOpacity,
	isGreeting,
	vinylSettings,
} from "../qcut-independent-effect/layer-greeting.js";
import { LAYER_GREETING_PRESETS } from "../qcut-independent-effect/layer-greeting-presets.js";
import {
	layerCycle,
	layerSequenceIndex,
} from "../qcut-independent-effect/layer-session.js";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import {
	rayControls,
	isStarlight,
} from "../qcut-independent-effect/layer-starlight.js";

describe("Lumi sequence timing", () => {
	it("retains the full sequence key span after twenty-two guarded composition loops", () => {
		const cycle = layerCycle({ kind: "spring-bubbles" });
		const indices = [1630, 1558, 1702, 1630, 0].map((frame) => {
			const elapsed = Math.round((frame / 24) * 1e6) / 1e6;
			const time = compositionTime({ elapsed, cycle, speed: 1 });
			return layerSequenceIndex({ time, cycle, fps: 30, frames: 90 });
		});
		expect(indices).toEqual([57, 57, 58, 57, 0]);
	});
	it("hides the full overlay between the authored out point and the next cycle", () => {
		const cycle = 3.003003003003;
		const opacities = [54, 55, 56, 110, 165, 166].map((index) =>
			borderOpacity({
				time: compositionTime({
					elapsed: (Math.round((index / 24) * 1e6) / 1e6) * 1.31,
					cycle,
					speed: 1.31,
				}),
			})
		);
		expect(opacities).toEqual([1, 0, 1, 0, 0, 1]);
		expect(borderOpacity({ time: 3 })).toBe(0);
		expect(layerCycle({ kind: "fortune-border" })).toBe(3);
	});
	it("holds the tail of the short star animation", () => {
		const cycle = layerCycle({ kind: "opening-stars" });
		expect(
			layerSequenceIndex({ time: 2.999, cycle, fps: 25, frames: 73 })
		).toBe(72);
	});
	it("pins all five layout packages separately from glow sequences", () => {
		expect(LAYER_GREETING_PRESETS.map((p) => isGreeting(p.kind))).toEqual(
			Array(5).fill(true)
		);
		expect(isGreeting("opening-stars")).toBe(false);
		expect(isStarlight("double-rays")).toBe(true);
		expect(isStarlight("hand-lens")).toBe(false);
	});
});
describe("record player and light controls", () => {
	it.each([
		["5.8", 2, 4],
		["9_16", 1, 4],
		["3_4", 1, 4],
		["1_1", 0, 3],
		["16_9", 0, 3],
	] as const)("pairs notes and title in %s", (name, icon, title) => {
		expect(vinylSettings({ name, values: [] })).toMatchObject({
			icon,
			title,
			light: 5,
			opacity: 0.42,
		});
	});
	it("clamps screen opacity and handles hidden and off-screen source plates", () => {
		expect(
			vinylSettings({ name: "16_9", values: [1, 1, 0, 0, 0] })
		).toMatchObject({ opacity: 1, pose: { scale: 0 } });
		const low = vinylSettings({ name: "3_4", values: [1, 0, 1, 1, 1] });
		expect(low.opacity).toBe(0);
		expect(low.pose.x).toBeGreaterThan(1);
		expect(low.pose.y).toBeLessThan(0);
	});
	it("distinguishes missing ray controls from explicit zeros", () => {
		expect(rayControls({ values: [] })).toEqual({
			opacity: 1,
			radius: 110,
			exposure: 1.27,
		});
		expect(rayControls({ values: [1, 0, 0, 0] })).toEqual({
			opacity: 0,
			radius: 22,
			exposure: 0,
		});
	});
});
