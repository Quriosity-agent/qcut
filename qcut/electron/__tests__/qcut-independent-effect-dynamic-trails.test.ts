// @vitest-environment node
import { describe, it, expect } from "vitest";
import { layerAnimation } from "../qcut-independent-effect/layer-animation.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { trailsClock } from "../qcut-independent-effect/layer-dynamic-trails.js";
import { trailsCamera } from "../qcut-independent-effect/layer-trails-camera.js";
import { LAYER_SEQUENCED_PRESETS } from "../qcut-independent-effect/layer-sequenced-presets.js";
import { isSequenced } from "../qcut-independent-effect/layer-sequenced.js";

function frame({
	seconds,
	duration = 120,
}: {
	seconds: number;
	duration?: number;
}) {
	return { seconds, duration, time: seconds };
}
describe("dynamic camera trails", () => {
	it("keeps both material sequences pinned independently", () => {
		const preset = LAYER_SEQUENCED_PRESETS.find(
			(p) => p.kind === "dynamic-trails"
		);
		expect(preset?.streams.map((s) => [s.fps, s.strips[0].frames])).toEqual([
			[25, 75],
			[90, 270],
		]);
		for (const s of preset?.streams ?? [])
			expect(s.strips[0].sha256).toMatch(/^[0-9a-f]{64}$/);
		expect(isSequenced("dynamic-trails")).toBe(true);
		expect(isSequenced("trails")).toBe(false);
	});
	it("samples unscaled strip time from the scaled loop", () => {
		const { images } = trailsClock({ speed: 0.72 });
		const take = (idx: number) => images(frame({ seconds: idx / 24 }));
		expect(take(0)).toEqual([0, 0]);
		expect(take(1)).toEqual([1, 3]);
		expect(take(8)).toEqual([8, 29]);
		expect(take(45)).toEqual([25, 90]);
		expect(take(46)).toEqual([0, 1]);
		expect(take(48)).toEqual([2, 9]);
		expect(take(60)).toEqual([15, 54]);
		expect(take(8)).toEqual([8, 29]);
	});
	it("stops at one second of footage and fades over the final half second of the clip", () => {
		const { images, at } = trailsClock({});
		expect(images(frame({ seconds: 2.39 }))).toEqual([25, 90]);
		expect(at(frame({ seconds: 2.75, duration: 1 })).release).toBe(0.5);
		expect(at(frame({ seconds: 2.75, duration: 4 })).release).toBe(1);
		expect(at(frame({ seconds: 4, duration: 4 })).release).toBe(0);
	});
	it("can ignore spatial handles while preserving temporal easing and the spatial default", () => {
		const animation = Buffer.from(
			'local ae_attribute={["p"]={{{.3,.3,.7,.7},{0,2},{{0,0,0},{100,0,0},{0,80,0},{100,80,0}},{6413},{0}}}}'
		);
		const read = layerAnimation({
			animation,
			trackTable: "ae_attribute",
			endpointsOnly: true,
			subdivisions: 14,
		});
		expect(read({ name: "p" })({ time: 1 })).toBeCloseTo(50, 2);
		expect(read({ name: "p", axis: 1 })({ time: 1 })).toBe(0);
		const spatial = layerAnimation({ animation, trackTable: "ae_attribute" });
		expect(spatial({ name: "p", axis: 1 })({ time: 1 })).toBeGreaterThan(50);
	});
	it("projects an offset middle anchor at both aspect ratios", () => {
		for (const [width, height] of [
			[1920, 1080],
			[1080, 1920],
		]) {
			const graph = layerGraph({ width, height });
			const read =
				({ name, axis = 0 }: { name: string; axis?: number }) =>
				() => {
					if (name === "ADBE_Position_6_6") return axis ? 1010 : 590;
					if (name.includes("Position") || name.includes("Rotate")) return 0;
					return 100;
				};
			const camera = trailsCamera({
				width,
				height,
				graph,
				read,
				intensity: 0,
				at: trailsClock({}).at,
				bytes: Buffer.from("void main(){}"),
			});
			camera({ index: 1 });
			camera({ index: 2 });
			const b = graph.timing(frame({ seconds: 0.5 }));
			expect(b.readFloatLE(16)).toBeCloseTo(0);
			expect(b.readFloatLE(20) / b.readFloatLE(0)).toBeCloseTo(-80 / 960);
			expect(b.readFloatLE(32 + 20)).toBeCloseTo(0);
		}
	});
});
