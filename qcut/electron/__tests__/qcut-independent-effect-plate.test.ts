// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	createPlateClock,
	compositePlate,
} from "../qcut-independent-effect/plate.js";

const profile = { kind: "dandelion", fps: 30, frames: 90 };
function timeline({
	value,
	frames = 96,
}: {
	value?: number;
	frames?: number;
} = {}) {
	const clock = createPlateClock({ profile, value });
	return Array.from(
		{ length: frames },
		(_, index) => clock({ seconds: index / 24 }).index
	);
}
describe("video texture time remap", () => {
	it("matches half-frame ties on either side of the first wrap", () => {
		const indices = timeline();
		expect(indices.slice(0, 16)).toEqual([
			0, 0, 1, 3, 4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 18,
		]);
		expect(indices.slice(71, 76)).toEqual([88, 0, 1, 2, 4]);
	});
	it("wraps at three seconds for a serialized catalog default", () => {
		expect(timeline({ value: 0.33333333333333 })).toEqual(timeline());
	});
	it("keeps the priming delay on a nonzero seek for a clamped plate", () => {
		const halo = createPlateClock({
			profile: { kind: "firework-halo", frames: 75, fps: 25 },
			value: 0.75,
		});
		const frames = Array.from(
			{ length: 46 },
			(_, index) => halo({ seconds: index / 24 }).index
		);
		expect(frames.slice(-2)).toEqual([73, 1]);
		expect(timeline({ value: 0.75, frames: 46 }).slice(-2)).toEqual([88, 0]);
	});
	it("primes looping footage when the output skips the final source frame", () => {
		const clock = createPlateClock({
			profile: { kind: "firework-halo", frames: 75, fps: 25 },
			value: 0.72,
		});
		const result = Array.from(
			{ length: 93 },
			(_, index) => clock({ seconds: index / 12 }).index
		);
		expect(result.slice(22, 24)).toEqual([71, 1]);
		expect(result.slice(91)).toEqual([0, 3]);
	});
	it("applies single precision to the exposed slider before speed conversion", () => {
		const clock = createPlateClock({
			profile: { kind: "firework-halo", frames: 75, fps: 25 },
			value: 0.6,
		});
		const result = Array.from(
			{ length: 91 },
			(_, index) => clock({ seconds: index / 12 }).index
		);
		expect(result[77]).toBe(0);
		expect(result[90]).toBe(38);
	});
	it("holds the last available source frame on short smoke plates", () => {
		const clock = createPlateClock({
			profile: { ...profile, kind: "smoke-burst", frames: 69 },
		});
		expect(clock({ seconds: 2.95 }).index).toBe(67);
	});
	it("uses asymmetric dust fades", () => {
		const clock = createPlateClock({
			profile: { ...profile, kind: "floating-dust" },
		});
		expect(clock({ seconds: 0 }).opacity).toBe(0);
		expect(clock({ seconds: 1 / 6 }).opacity).toBeCloseTo(0.5, 2);
		expect(clock({ seconds: 2.75 }).opacity).toBe(1);
		expect(clock({ seconds: 3 - 1 / 12 }).opacity).toBeCloseTo(0.5, 2);
	});
});
describe("plate blending", () => {
	const input = Uint8Array.of(30, 60, 90, 77, 100, 120, 140, 160);
	const plate = Uint8Array.of(88, 80, 90, 0, 200, 10, 2, 128);
	it("skips zero-alpha colored texels and clamps premultiplied channels", () => {
		expect([
			...compositePlate({ input, plate, packed: true, opacity: 1 }),
		]).toEqual([30, 60, 90, 77, 250, 70, 72, 160]);
		expect(input[4]).toBe(100);
	});
	it("screens over the original while preserving source alpha", () => {
		const white = new Uint8Array(8).fill(255);
		expect([
			...compositePlate({ input, plate: white, packed: false, opacity: 1 }),
		]).toEqual([255, 255, 255, 77, 255, 255, 255, 160]);
		expect(compositePlate({ input, plate, packed: false, opacity: 0 })).toEqual(
			input
		);
		expect(() =>
			compositePlate({
				input,
				plate: plate.slice(0, 4),
				packed: true,
				opacity: 1,
			})
		).toThrow(/dimensions/);
	});
});
