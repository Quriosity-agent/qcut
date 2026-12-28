import { describe, expect, it } from "vitest";
import {
	doodleClock,
	doodleColors,
	doodleVisible,
} from "../qcut-independent-effect/doodle-clock.js";
import { DRAWINGS } from "../qcut-independent-effect/doodle-drawings.js";
import { doodleLayers } from "../qcut-independent-effect/doodle-layers.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { SEQUENCES } from "../qcut-independent-effect/doodle-sequences.js";
import {
	doodlePoints,
	unpackDoodle,
} from "../qcut-independent-effect/doodle-stream.js";

describe("portrait doodle timing", () => {
	it("refreshes only until entry and defers the seed event one sample", () => {
		const at = doodleClock({ values: [] });
		expect(at({ seconds: 0 })).toMatchObject({
			phase: 0,
			seed: 0,
			refresh: true,
			style: 1,
		});
		expect(at({ seconds: 1 })).toMatchObject({ seed: 0, refresh: true });
		expect(at({ seconds: 1.25 })).toMatchObject({ seed: 40, refresh: false });
		const held = at({ seconds: 1.5 });
		expect(held.refresh).toBe(false);
		expect(held.stamp[0]).toBeCloseTo(1.10817, 4);
		expect(held.stamp[1]).toBeCloseTo(1.02727, 4);
		expect(at({ seconds: 1.5 })).toEqual(held);
		expect(at({ seconds: 2.5 })).toMatchObject({
			piece: 1,
			style: 0,
			seed: 40,
			refresh: true,
		});
		expect(at({ seconds: 4 })).toMatchObject({
			piece: 1,
			seed: 40,
			refresh: false,
		});
		expect(at({ seconds: 5 })).toMatchObject({
			piece: 2,
			style: 2,
			seed: 72,
			refresh: true,
		});
		expect(at({ seconds: 1.5 })).toMatchObject({
			piece: 0,
			seed: 0,
			refresh: true,
		});
	});

	it("advances the four drawing frames with the host preroll and float rounding", () => {
		const at = doodleClock({ values: [] });
		const frames = Array.from(
			{ length: 22 },
			(_, i) => at({ seconds: i / 4 }).frame
		);
		expect(frames).toEqual([
			0, 1, 3, 1, 3, 1, 3, 1, 3, 0, 2, 0, 2, 0, 2, 0, 1, 3, 1, 3, 1, 3,
		]);
	});

	it.each([
		[0.133333, 0, 1],
		[2.399999, 1, 2],
		[2.8, 0, 1],
		[16, 3, 0],
		[52.000002, 1, 2],
		[104.000005, 3, 0],
		[130.93334, 1, 2],
	])("respects the microsecond boundary after %s seconds", (seconds, current, next) => {
		const at = doodleClock({ values: [] });
		expect(at({ seconds }).frame).toBe(current);
		expect(at({ seconds: seconds + 1e-6 }).frame).toBe(next);
	});

	it("leaves the final quad of each nonempty mesh unindexed", () => {
		const visible = (slot: number) =>
			doodleVisible({ slot, count: 19, density: 1 });
		expect([14, 15, 16, 17, 18].filter(visible)).toEqual([14, 16, 17]);
		expect(doodleVisible({ slot: 0, count: 1, density: 1 })).toBe(false);
	});

	it("samples only the package density order and chooses contrasting edge colors", () => {
		const slots = Array.from({ length: 10 }, (_, i) => i);
		expect(
			slots.filter((slot) => doodleVisible({ slot, count: 10, density: 0.5 }))
		).toEqual([0, 1, 5, 7, 8]);
		expect(
			slots.some((slot) => doodleVisible({ slot, count: 10, density: 0 }))
		).toBe(false);
		expect(doodleColors({ piece: 0, brightness: 210 })[0]).toBe(0.9882);
		expect(doodleColors({ piece: 0, brightness: 211 })[0]).toBe(0.5765);
		expect(doodleColors({ piece: 1, brightness: 211 })[0]).toBe(0.9529);
	});
	it("rejects invalid controls and respects optional defaults", () => {
		for (const value of [NaN, -1, 1.1, Infinity]) {
			expect(() => doodleClock({ values: [undefined, value] })).toThrow(
				/controls/
			);
		}
		const at = doodleClock({ values: [undefined, 0, 1, 1, 1] });
		expect(at({ seconds: 1.1 })).toMatchObject({
			density: 0,
			filter: 1,
			distance: 20,
			piece: 1,
		});
	});
});

describe("portrait doodle worker", () => {
	it("reads normalized corners and aliases the contour texture without copying", () => {
		const packet = Buffer.alloc(17568);
		const corners = [0.25, 0, 0.75, 0, 0.75, 1, 0.25, 1];
		const values = [1, 5, 2, 210, 0.75, -0.25, 0, 0, 119, ...corners];
		for (const [i, value] of values.entries())
			packet.writeFloatLE(value, i * 4);
		packet.writeUInt16BE(32768, 296 * 4);
		const result = unpackDoodle({ packet });
		expect(result).toMatchObject({
			items: [{ id: 119, corners }],
			first: 5,
			second: 2,
			brightness: 210,
			top: 0.75,
			bottom: -0.25,
		});
		expect(result.points.length).toBe(doodlePoints * 4);
		expect(result.points.readUInt16BE()).toBe(32768);
		expect(result.points.buffer).toBe(packet.buffer);
	});
	it("rejects truncated packets, invalid coordinates and out-of-range slots", () => {
		expect(() => unpackDoodle({ packet: Buffer.alloc(17567) })).toThrow(
			/packet/
		);
		for (const [index, value] of [
			[0, 33],
			[1, -1],
			[2, 4096],
			[3, NaN],
			[8, 120],
			[8, 0.25],
			[9, Infinity],
		]) {
			const packet = Buffer.alloc(17568);
			packet.writeFloatLE(1, 0);
			packet.writeFloatLE(1, 4);
			packet.writeFloatLE(value, 4 * index);
			expect(() => unpackDoodle({ packet })).toThrow(/doodle/);
		}
	});
	it("covers all 120 layout indices with pinned material descriptors", () => {
		expect(SEQUENCES.length).toBe(20 * 4);
		expect(DRAWINGS.length).toBe(100);
		for (const [file, size, hash] of [...SEQUENCES, ...DRAWINGS]) {
			expect(file).toMatch(/\.png$/);
			expect(size).toBeGreaterThan(1);
			expect(hash).toMatch(/^[a-f0-9]{64}$/);
		}
	});
});

describe("doodle brush projection", () => {
	it.each([
		{ width: 1080, height: 1920, maskWidth: 128, maskHeight: 224 },
		{ width: 640, height: 480, maskWidth: 176, maskHeight: 128 },
	])("restores seven-sample centers at $width × $height", (size) => {
		const graph = layerGraph(size);
		const update = doodleLayers({
			...size,
			graph,
			shaders: Array.from({ length: 4 }, () => Buffer.from("void main(){}")),
			slots: new Float32Array(32 * 12),
		});
		const { maskWidth, maskHeight } = size;
		const grid = [7 * maskWidth, 7 * maskHeight];
		expect(graph.passes[0].uniforms).toMatchObject({ contourGrid: grid });
		for (const steps of grid) {
			for (let i = 0; i <= steps; i++) {
				const packed = Math.round((65535 * i) / steps);
				if (Math.round((packed * steps) / 65535) !== i)
					throw new Error("Doodle coordinate failed to round-trip");
			}
		}
		const seconds = 3.5;
		update({
			time: doodleClock({ values: [] })({ seconds }),
			layout: {
				items: [],
				first: 538,
				second: 550,
				brightness: 0,
				top: 0.9,
				bottom: -1,
				points: Buffer.alloc(4 * doodlePoints),
			},
		});
		const timing = graph.timing({ seconds, time: seconds, duration: 8 });
		expect(timing.readFloatLE(0)).toBe(550);
		expect(timing.readFloatLE(24)).toBe(538);
		expect(timing.readFloatLE(28)).toBe(1088);
	});
});
