// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	heartbeatControls,
	isHeartbeat,
	heartbeatClock,
} from "../qcut-independent-effect/seek-heartbeat.js";
import {
	roundLattice,
	turbulenceUniforms,
} from "../qcut-independent-effect/seek-turbulence.js";
import { esFragment } from "../qcut-independent-effect/seek-graph.js";
import { SEEK_HEARTBEAT_PRESETS } from "../qcut-independent-effect/seek-heartbeat-presets.js";
describe("heartbeat and turbulent camera stages", () => {
	it("uses loaded controls until a slider event and keeps the exact speed pivot", () => {
		expect(isHeartbeat(SEEK_HEARTBEAT_PRESETS[0].kind)).toBe(true);
		expect(isHeartbeat("guided-sharpen")).toBe(false);
		expect(heartbeatControls({ values: [] })).toEqual({
			rate: 1 / 3,
			power: 1,
			background: 1,
			light: 1,
			shape: 1,
			x: 1,
		});
		const sample = (level: number) =>
			heartbeatControls({ values: [level, level, level, level, level, level] });
		expect(sample(0)).toEqual({
			rate: 0.165,
			power: 0,
			background: 0,
			light: 0,
			shape: 0,
			x: 0,
		});
		expect(sample(0.33).rate).toBe(1 / 3);
		expect(sample(0.4).x).toBe(1);
		expect(sample(0.41).x).toBeCloseTo(2.255);
		expect(sample(1)).toMatchObject({
			rate: expect.closeTo(0.66, 14),
			power: 5 / 3,
			background: 2,
			light: 5 / 3,
			shape: 10 / 7,
			x: 5.5,
		});
	});
	it("rejects incomplete animations", () => {
		expect(() =>
			heartbeatClock({
				values: [],
				animation: Buffer.from("local ae_attribute={}"),
			})
		).toThrow();
	});
	it("preserves exposure while matching the single-rounding noise field", () => {
		const source = "34.532+evol0*n2 + other + 34.532 + evol1 * n2";
		const expected = "fma(evol0,n2,34.532) + other + fma(evol1,n2,34.532)";
		expect(roundLattice({ source })).toBe(expected);
		expect(roundLattice({ source: expected })).toBe(expected);
		expect(turbulenceUniforms({ scale: 10, tile: 3 })).toMatchObject({
			u_Scale: [10, 10],
			u_Cycle: 100,
			motion_tile_type: 3,
		});
	});
	it.each([
		"uv0",
		"texCoordinate",
	])("binds the ES 3.0 varying %s to the quad", (name) => {
		const bytes = Buffer.from(
			[
				"#version 300 es",
				"precision highp float;",
				"layout(location = 0) out vec4 FragColor;",
				"in highp vec2 " + name + ";",
				"uniform float amount;",
			].join("\n")
		);
		const source = esFragment({ bytes, replace: { amount: "qClock.x" } });
		expect(source.match(/#version/g)).toHaveLength(1);
		expect(source).toContain("#define " + name + " vUv");
		expect(source).toContain("#define FragColor pixel");
		expect(source).toContain("#define amount (qClock.x)");
	});
});
