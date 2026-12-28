import { describe, expect, it } from "vitest";
import {
	motionEchoClock,
	motionEchoGraph,
} from "../qcut-independent-effect/motion-echo.js";
import { motionLayout } from "../qcut-independent-effect/motion-stream.js";
describe("motion echo capture", () => {
	it("uses the native half-sized direction plane for both orientations", () => {
		expect(motionLayout({ width: 1080, height: 1920 })).toEqual({
			source: { width: 360, height: 640 },
			texture: { width: 180, height: 320, stream: true },
		});
		expect(motionLayout({ width: 1920, height: 1080 }).texture).toMatchObject({
			width: 320,
			height: 180,
		});
		expect(motionLayout({ width: 181, height: 243 }).texture).toMatchObject({
			width: 90,
			height: 121,
		});
		expect(() => motionLayout({ width: 0, height: 1 })).toThrow();
	});
	it("resets the shutter and feedback together on seeks and duration changes", () => {
		const step = motionEchoClock({ values: [] });
		const at = (seconds: number, duration = 4) => step({ seconds, duration });
		expect(at(0.07)).toMatchObject({
			refresh: true,
			reset: false,
			blend: 0,
			change: 0,
		});
		expect(at(0.1)).toMatchObject({
			refresh: false,
			reset: false,
			blend: 0.76,
			change: 2,
		});
		expect(at(0.135).refresh).toBe(true);
		expect(at(3.8).intensity).toBeCloseTo(0.1);
		expect(at(0.07)).toMatchObject({
			refresh: true,
			reset: true,
			blend: 0,
			change: 0,
		});
		expect(at(0.1, 5).reset).toBe(true);
	});
	it("updates the rolling blend while holding the last shutter exposure", () => {
		const { graph, history } = motionEchoGraph({
			width: 1080,
			height: 1920,
			values: [0, 0, 0, 0],
			shaders: [
				Buffer.from("flowValue.y = -flowValue.y;"),
				Buffer.alloc(0),
				Buffer.alloc(0),
			],
		});
		expect(graph.passes[0].source).toContain("dot(flowValue.rg");
		expect(graph.passes[0].uniforms.u_Steps).toBe(0);
		expect(history.map(({ source }) => source)).toEqual([3, 4]);
		expect(graph.passes[2]).toMatchObject({ width: 720, height: 1280 });
		expect(graph.passes[3]).toMatchObject({
			width: 540,
			height: 960,
			history: { previous: { cache: 1, age: 1 } },
		});
		const tick = motionEchoClock({ values: [0, 0, 0, 0] });
		tick({ seconds: 0, duration: 4 });
		expect(tick({ seconds: 0.1, duration: 4 })).toMatchObject({
			blend: 0,
			intensity: 0,
			refresh: true,
		});
	});
});
