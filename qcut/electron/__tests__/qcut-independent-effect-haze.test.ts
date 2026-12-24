// @vitest-environment node
import { layerCycle } from "../qcut-independent-effect/layer-session.js";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import { describe, expect, it } from "vitest";
import { hazePose, isHaze } from "../qcut-independent-effect/layer-haze.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { softGlow } from "../qcut-independent-effect/layer-soft-glow.js";
import { warpField } from "../qcut-independent-effect/layer-warp-field.js";
const size = { width: 320, height: 180 };
const key = Buffer.from(
	"uniform float u_thresholdLow;uniform float u_exposure;uniform float u_Evolution;void main(){}"
);
describe("color afterimages", () => {
	it("accumulates the manager's ten microsecond trim on every loop", () => {
		const cycle = layerCycle({ kind: "color-afterimages" });
		expect(compositionTime({ elapsed: 90, cycle, speed: 1 })).toBeCloseTo(
			0.0003,
			9
		);
	});
	it("rotates child offsets in the parent camera space", () => {
		expect(isHaze("color-afterimages")).toBe(true);
		expect(isHaze("haze")).toBe(false);
		const { x, y } = hazePose({
			x: 0.1,
			y: -0.25,
			angle: 90,
			aspect: 16 / 9,
			dx: 60,
			dy: 80,
		});
		expect(x).toBeCloseTo(0.1 + (0.1 * 9) / 16, 6);
		expect(y).toBeCloseTo(-0.25 - (0.1 * 16) / 9, 6);
	});
	it("runs the glow taps only when the blend can sample them", () => {
		const graph = layerGraph(size);
		softGlow({
			...size,
			graph,
			layer: 0,
			materials: [key, key, key, key],
			quality: 0.5,
			amount: 92,
			threshold: (f) => 1 - 0.25 * f.time,
			exposure: (f) => f.time,
			thresholdType: 1,
			smooth: 0.47,
			grayscale: 0.45,
		});
		const [high, , horizontal, vertical, blend] = graph.passes;
		expect(high.uniforms).toMatchObject({
			u_thresholdType: 1,
			u_thresholdSmooth: 0.47,
			u_grayScale: 0.45,
		});
		expect(horizontal.uniforms.u_sampleX).toBeCloseTo(36.96);
		expect(horizontal.width).toBe(160);
		const slot = high.enabledSlot;
		expect(slot).toBeDefined();
		expect(vertical.enabledSlot).toBe(slot);
		expect(blend.enabledSlot).toBeUndefined();
		const buffer = (time: number) =>
			graph.timing({ time, duration: 3, seconds: time });
		expect(buffer(0).readFloatLE(Number(slot) * 32)).toBe(0);
		const timing = buffer(1);
		expect(timing.readFloatLE(Number(slot) * 32)).toBe(1);
		expect(timing.readFloatLE(high.clockSlot * 32)).toBe(0.75);
		for (const stage of [vertical, blend])
			expect(timing.readFloatLE(stage.clockSlot * 32)).toBe(1);
	});
	it("disables a dormant noise field without losing the evolution phase", () => {
		const graph = layerGraph(size);
		warpField({
			...size,
			graph,
			layer: 0,
			stages: [key, key],
			scale: () => 5.94,
			strength: (f) => 0.1 * f.time,
			evolution: (f) => f.time / 2,
			tile: 0,
			fix: 1,
		});
		const [noise, distortion] = graph.passes;
		expect(distortion.uniforms).toMatchObject({
			u_fix_type: 1,
			motion_tile_type: 0,
		});
		expect(noise.source).toContain("qClock.y");
		expect(noise.enabledSlot).toBeDefined();
		for (const time of [0, 2, 0]) {
			const clock = graph.timing({ seconds: time, time, duration: 3 });
			expect(clock.readFloatLE(Number(noise.enabledSlot) * 32)).toBe(
				Number(time !== 0)
			);
			expect(clock.readFloatLE(4)).toBe(time / 2);
			expect(clock.readFloatLE(distortion.clockSlot * 32 + 4)).toBeCloseTo(
				0.1 * time
			);
		}
	});
});
