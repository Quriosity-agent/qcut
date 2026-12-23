// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	lumiClock,
	adaptLumiFragment,
} from "../qcut-independent-effect/lumi-material.js";
import {
	sceneClock,
	type SceneClock,
} from "../qcut-independent-effect/scene-clock.js";
import { sceneMaterial } from "../qcut-independent-effect/scene-material.js";
import { PLANE_REVISIONS } from "../qcut-independent-effect/scene-presets.js";

describe("single-plane effects", () => {
	it("seeks the loop without accumulating time across frames", () => {
		for (const revision of PLANE_REVISIONS) {
			const clock = revision[5];
			for (const [speed, seconds] of [
				[0, 6],
				[0.5, 3],
				[1, 1.5],
			] as const) {
				const at = (time: number) => lumiClock({ clock, speed, seconds: time });
				const initial = at(0);
				const expected = at(seconds * 0.43);
				expect(expected).not.toEqual(initial);
				expect(at(seconds)).toEqual(initial);
				expect(at(seconds * 0.43)).toEqual(expected);
				expect(() => at(-1)).toThrow();
			}
		}
	});
	it("keeps the authored 10 ms seek window on each tween", () => {
		const at = (ms: number, clock: SceneClock = "pulse") =>
			sceneClock({ clock, phase: ms / 3000 });
		expect(at(209).intensity).toBe(0);
		expect(at(211).intensity).toBeCloseTo(0.055);
		expect(at(400).intensity).toBe(1);
		expect(at(406).intensity).toBe(1);
		expect(at(500).intensity).toBeCloseTo(0.5);
		expect(at(900).intensity).toBe(0);
		expect(at(1500, "radial").intensity).toBeCloseTo(1);
		expect(at(1500, "grid").progress).toBeCloseTo(0.6);
		expect(at(1500, "trails").progress).toBeCloseTo(1.75);
		expect(at(1500, "oscillation").intensity).toBeCloseTo(0.68);
	});
	it("parses literal vector values without evaluating package scripts", () => {
		const text =
			"u_grid:{value:new THREE.Vector2(8,8)},noise:{value:.18},bad:{value:foo()},fragmentShader:`varying vec2 vUv;uniform float u_time;void main(){gl_FragColor=vec4(u_time);}`";
		const plane = sceneMaterial({ text, clock: "grid" });
		expect(plane.uniforms).toEqual({ u_grid: [8, 8], noise: 0.18 });
		expect(adaptLumiFragment({ text: plane.text })).toContain(
			"vec4((progress))"
		);
		for (const invalid of [
			text + text,
			text.replace("u_time", "other"),
			text.replace("u_time", "${call()}"),
			"fragmentShader:x()",
		]) {
			expect(() => sceneMaterial({ text: invalid, clock: "grid" })).toThrow();
		}
	});
});
