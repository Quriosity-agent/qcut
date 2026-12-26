import { describe, expect, it } from "vitest";
import {
	freezeGraph,
	freezeSchedule,
} from "../qcut-independent-effect/portrait-freeze.js";
import { PORTRAIT_FREEZES } from "../qcut-independent-effect/portrait-freeze-presets.js";

describe("freeze-frame portrait history", () => {
	it.each([
		{ range: 0, interval: 6 },
		{ range: 0.6, interval: 14 },
		{ range: 1, interval: 20 },
	])("grabs the backdrop for two ticks then stacks a cutout every $interval frames", ({
		range,
		interval,
	}) => {
		const update = freezeSchedule({ range });
		const shots: number[] = [];
		for (let i = 0; i < 96; i++) {
			const stamp = { seconds: i / 24 };
			const next = update({ ...stamp, change: i === 0 ? 0 : 2 });
			expect(next.grab).toBe(i < 2);
			if (next.capture) shots.push(i);
			expect(update({ ...stamp, change: 1 })).toEqual(next);
		}
		expect(shots).toEqual(
			Array.from(
				{ length: Math.ceil(94 / interval) },
				(_, i) => 2 + i * interval
			)
		);
		expect(update({ seconds: 1, change: 0 })).toEqual({
			grab: true,
			capture: false,
		});
		expect(update({ seconds: 1 + 1 / 24, change: 2 }).grab).toBe(true);
		expect(update({ seconds: 1 + 2 / 24, change: 2 }).capture).toBe(true);
	});
	it("continues clearing through the preroll at high frame rates", () => {
		const update = freezeSchedule({ range: 0.6 });
		const grab = Array.from(
			{ length: 6 },
			(_, i) => update({ seconds: i / 120, change: i === 0 ? 0 : 2 }).grab
		);
		expect(grab).toEqual([true, true, true, true, false, false]);
		expect(() => freezeSchedule({ range: NaN })).toThrow();
	});
	it("retains a fixed portrait surface separately from the background and offsets in short-side units", () => {
		const graph = freezeGraph({
			profile: PORTRAIT_FREEZES[0],
			width: 480,
			height: 640,
			shaders: [
				Buffer.from("void main () { gl_FragColor = vec4(0.); }"),
				Buffer.from(
					"varying vec2 v_uv1; void main () { gl_FragColor = vec4(0.); }"
				),
			],
			values: [],
			script: Buffer.from(
				"local AE={frameRate=2,layer0={frameCount=2,position={{x=540,y=960},{x=552,y=976}}}}"
			),
		});
		expect(graph.history).toEqual([
			{ source: 0, depth: 1, stride: 1, indexed: true },
			{ source: 1, depth: 1, stride: 1 },
		]);
		expect(graph.passes[0]).toMatchObject({
			width: 720,
			height: 1280,
			inputs: { u_mask: -1 },
		});
		expect(graph.passes[1].uniforms).toEqual({ u_intensity2: 0.1 });
		const at = ({ i }: { i: number }) =>
			graph.historyTiming({
				seconds: i / 4,
				duration: 3,
				change: i === 0 ? 0 : 2,
			});
		expect(at({ i: 0 }).readFloatLE(40)).toBe(1);
		expect(at({ i: 1 }).readFloatLE(40)).toBe(1);
		const first = at({ i: 2 });
		expect(first.readFloatLE(0)).toBe(1);
		expect(first.readFloatLE(4)).toBe(0);
		expect(first.readFloatLE(32)).toBeCloseTo(0.02, 6);
		expect(first.readFloatLE(36)).toBeCloseTo(-0.02, 6);
		expect(first.readFloatLE(40)).toBe(0);
		expect(at({ i: 3 }).readFloatLE(0)).toBe(0);
	});
});
