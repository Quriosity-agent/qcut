// @vitest-environment node
import { describe, expect, it } from "vitest";
import { chantClock } from "../qcut-independent-effect/portrait-chant.js";
import {
	contourStamps,
	spriteStream,
} from "../qcut-independent-effect/contour-sprites.js";
import {
	inkPositions,
	premultiplyInk,
} from "../qcut-independent-effect/portrait-ink.js";
import {
	chaseFade,
	chasePositions,
	strokeGraph,
} from "../qcut-independent-effect/portrait-stroke.js";
import { PORTRAIT_STROKES } from "../qcut-independent-effect/portrait-stroke-presets.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const ring = {
	points: Array.from({ length: 201 }, (_, i) => [i, 20]).flat(),
	minX: 0,
	maxX: 200,
	minY: 20,
	maxY: 20,
};
const grid = { maskWidth: 256, maskHeight: 128 };

describe("portrait outline sprites", () => {
	it("uses the scene offset and a strict reveal boundary at the lowest speed", () => {
		const base = { number: 0, speed: 0 };
		expect(chantClock({ ...base, seconds: 9.8 }).count).toBe(0);
		expect(chantClock({ ...base, seconds: 9.800001 }).count).toBe(1);
		expect(chantClock({ number: 1, speed: 1, seconds: 90 }).count).toBe(51);
		expect(chantClock({ number: 0.5, speed: 0.33, seconds: 1 }).count).toBe(6);
	});
	it("does not advance a nearly integral sample after a minute of playback", () => {
		const { positionAt } = chantClock({
			seconds: 1624 / 24,
			number: 0.5,
			speed: 0.33,
		});
		expect(Math.floor(positionAt({ length: 636, index: 11 })) % 636).toBe(433);
		expect(Math.floor(positionAt({ length: 636, index: 24 })) % 636).toBe(115);
	});
	it("keeps the ink stride division ahead of the three-quarter scale", () => {
		const slots = new Float32Array(75 * 4);
		inkPositions({
			...grid,
			slots,
			ratio: 0.75,
			contour: { ...ring, points: ring.points.slice(0, 62) },
		});
		expect(slots[10 * 4]).toBe(24 / 128 - 1);
	});
	it("walks the contour backwards with a wrapped forward tangent", () => {
		const slots = new Float32Array(8);
		const count = contourStamps({
			...grid,
			ratio: 0.75,
			slots,
			contour: ring,
			count: 2,
			positionAt: ({ length, index }) => length * (1.5 - index * 0.25),
			divisor: 50,
		});
		expect(count).toBe(2);
		expect(slots[0]).toBeCloseTo(50 / 128 - 1);
		expect(slots[4]).toBe(-1);
		expect(slots[6]).toBeCloseTo(0.2 + (4 / 256) * 0.75 * 0.2);
	});
	it("shares exact floating-point coordinates with the frame worker", () => {
		const stream = spriteStream({ capacity: 257, vertexBody: "" });
		expect(stream.texture).toEqual({ width: 1024, height: 2, stream: true });
		expect(stream.geometry.instances).toBe(257);
		stream.slots[1026] = -0.12345;
		expect(stream.bytes.readFloatLE(1026 * 4)).toBe(Math.fround(-0.12345));
		expect(stream.bytes.length).toBe(8192);
	});
	it.each([
		0,
		-1,
		1.1,
		65537,
		Number.NaN,
	])("rejects invalid capacity %s", (capacity) => {
		expect(() => spriteStream({ capacity, vertexBody: "" })).toThrow(
			RangeError
		);
	});
	it("wraps a seven-sample moving window around the authored origin", () => {
		const slots = new Float32Array(800);
		const options = {
			...grid,
			slots,
			speed: 40,
			range: 0.8,
			intensity: 0.8,
			contour: ring,
		};
		expect(chasePositions({ ...options, seconds: 0 })).toBe(160);
		expect(slots[0]).toBe(159.5 / 128 - 1);
		expect(slots[1]).toBe(1 - 20.5 / 64);
		expect(slots[2]).toBeCloseTo(0.8 / 70);
		expect(slots[4 * 69 + 2]).toBeCloseTo(0.8);
		expect(slots[4 * 159 + 2]).toBe(0);
		const reference = slots.slice();
		chasePositions({ ...options, seconds: 5 });
		expect(slots).toEqual(reference);
		expect(
			chasePositions({ ...options, seconds: 1, slots: slots.subarray(0, 12) })
		).toBe(3);
	});
	it("fades according to the effective project duration after preroll", () => {
		expect(chaseFade({ seconds: 0, duration: 4 })).toEqual([0, 0]);
		expect(chaseFade({ seconds: 0.375, duration: 4 })).toEqual([0.75, 0.5]);
		expect(chaseFade({ seconds: 3.75, duration: 4 })).toEqual([0.5, 0.5]);
		expect(chaseFade({ seconds: 4, duration: 4 })).toEqual([0, 0]);
		expect(chaseFade({ seconds: 3.75, duration: 120 })).toEqual([1, 1]);
		expect(chaseFade({ seconds: 1.95, duration: 2 })).toEqual([1, 1]);
	});
	it("places the 75 atlas cells using a forward tangent and drops a missing subject", () => {
		const slots = new Float32Array(300);
		const options = { ...grid, slots, ratio: 2 };
		expect(inkPositions({ ...options, contour: ring })).toBe(75);
		expect(slots[0]).toBe(140 / 128 - 1);
		expect(slots[1]).toBe(1 - 20 / 64);
		expect(slots[2]).toBeCloseTo(0.2 + (5 / 256) * 0.4);
		expect(inkPositions(options)).toBe(0);
		expect(
			inkPositions({ ...options, contour: { ...ring, points: [4, 7] } })
		).toBe(0);
		expect(() =>
			inkPositions({ ...options, contour: ring, slots: new Float32Array(299) })
		).toThrow(RangeError);
	});
	it("premultiplies only the animation frames before texture filtering", () => {
		const pixels = Array.from({ length: 5 }, () =>
			Buffer.from([243, 21, 131, 127, 60, 60, 60, 0, 255, 91, 45, 255])
		);
		premultiplyInk({ pixels });
		expect(pixels.slice(0, 3).map((frame) => frame[0])).toEqual([
			243, 243, 243,
		]);
		for (const rgba of pixels.slice(3))
			expect([...rgba]).toEqual([
				121, 10, 65, 127, 0, 0, 0, 0, 255, 91, 45, 255,
			]);
	});
	it.each(
		PORTRAIT_STROKES
	)("streams $name without carrying glyphs across tracking loss", (profile) => {
		const options = {
			profile,
			width: 480,
			height: 640,
			maskWidth: 128,
			maskHeight: 176,
			values: [],
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
		};
		expect(matteOptions({ profile }).short).toBe(profile.short);
		const graph = strokeGraph(options);
		const index = graph.passes.findIndex(
			(pass) => pass.depthClear === "particles"
		);
		expect(graph.passes[index].inputs.positions).toBe(-2);
		const bytes = new Uint8Array(128 * 176);
		const frame = { seconds: 0.5, duration: 4, time: 0.125, bytes };
		const count = () => graph.timing(frame).readFloatLE(index * 32);
		graph.update(frame);
		expect(count()).toBe(0);
		bytes.fill(255, 128 * 24, 128 * 152);
		graph.update(frame);
		expect(count()).toBeGreaterThan(0);
		const timing = graph.timing(frame);
		bytes.fill(0);
		graph.update(frame);
		expect(count()).toBe(0);
		bytes.fill(255, 128 * 24, 128 * 152);
		graph.update(frame);
		expect(graph.timing(frame)).toEqual(timing);
	});
});
