// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readAnimationLiteral } from "../qcut-independent-effect/animation-literal.js";
import { sourceOverStage } from "../qcut-independent-effect/source-composite.js";
import {
	sampledAxis,
	relativeKeys,
} from "../qcut-independent-effect/seek-sampled-tracks.js";
import {
	isRipple,
	smearClock,
	smearFrame,
} from "../qcut-independent-effect/seek-ripple.js";
import { SEEK_RIPPLE_PRESETS } from "../qcut-independent-effect/seek-ripple-presets.js";

describe("indexed motion keys", () => {
	it("accepts one-based dense keys only when explicitly requested", () => {
		const sample = { text: "local V={ [1]=4,[2]=9 }", name: "V" };
		expect(() => readAnimationLiteral(sample)).toThrow();
		expect(readAnimationLiteral({ ...sample, indexedLists: true })).toEqual([
			4, 9,
		]);
	});
	it.each([
		"[0]=3",
		"[1]=8,[1]=8",
		"[1]=4,[3]=6",
		"2,[2]=4",
		"[1]=2,4",
		"[1]=2,k=4",
		"k=1,[1]=2",
		"[1]=f()",
	])("rejects malformed indices %s", (input) => {
		expect(() =>
			readAnimationLiteral({
				name: "K",
				text: "local K={" + input + "}",
				indexedLists: true,
			})
		).toThrow();
	});
	it("holds endpoints and solves relative handles at the native 10-step tolerance", () => {
		const key = [[0.3, 0], [0.3, 0], 0, 0];
		const track = relativeKeys({
			samples: [key, [[0.3, 0], [0.3, 0], 10, 100]],
		});
		expect(track({ frame: -5 })).toBe(0);
		expect(track({ frame: 5 })).toBeCloseTo(50.073242, 5);
		expect(track({ frame: 10 })).toBe(100);
		expect(() => relativeKeys({ samples: [key, key] })).toThrow();
		expect(() => relativeKeys({ samples: [] })).toThrow();
	});
	it("allows one-frame extrapolation only between distinct light samples", () => {
		const samples = [1, 4, 10];
		expect(sampledAxis({ samples })({ frame: 1.5 })).toBe(7);
		const shifted = sampledAxis({ samples, lag: 1 });
		expect(shifted({ frame: 1.5 })).toBe(1);
		expect(shifted({ frame: 1 })).toBe(4);
		expect(shifted({ frame: -1 })).toBe(1);
		expect(shifted({ frame: 12 })).toBe(10);
	});
});
describe("ripple smear", () => {
	it("accelerates the distortion mask past the fourth sample and keeps the authored seam", () => {
		expect(smearFrame({ seconds: 0.25, speed: 0.64 }).frame).toBeCloseTo(
			12.383333
		);
		expect(smearFrame({ seconds: 0.5, speed: 1 }).frame).toBeCloseTo(36);
		expect(smearFrame({ seconds: 0.5, speed: 1 }).mask).toBe(1);
		expect(smearFrame({ seconds: 3 }).frame).toBeCloseTo(102);
		expect(smearFrame({ seconds: 3.000001 }).frame).toBeLessThan(0.0001);
	});
	it("separates camera, displacement and lighting controls through reseeks", () => {
		const keys = "{[1]={{0,0},{0,0},0,2}}";
		const animation =
			Buffer.from(`local Transform={layer0={position={x={.4,.6},y={.5,.7}},scale={x={1,2},y={1,2}}}}
local Effect={["0/Universe_Distort_RGB_Separation-0001"]=${keys},["0/ADBE Motion Blur-0002"]=${keys},["0/ADBE Displacement Map-0003"]=${keys}}`);
		const lighting = Buffer.from("local ANIM={x={.5},y={.5},l={.5}}");
		const clock = smearClock({
			animation,
			lighting,
			values: [0, 1, 1, 0.25, 1],
		});
		const start = clock({ seconds: 0 });
		expect(start.pose).toEqual([0.4, 0.5, 1, 1, 0.4, 0.5, 1, 1]);
		expect(start).toMatchObject({
			smear: 0,
			wave: 0.002,
			fringe: 4,
			light: 1.75,
		});
		expect(clock({ seconds: 1 }).spread).toBe(0);
		expect(clock({ seconds: 0 })).toEqual(start);
		expect(() => smearClock({ lighting, values: [] })).toThrow();
	});
	it("retains the illuminated base while the six blur passes are idle", () => {
		const profile = SEEK_RIPPLE_PRESETS[0];
		expect(isRipple(profile.kind)).toBe(true);
		expect(profile.streams[0].strips[0].frames).toBe(35);
		const stage = sourceOverStage({ layer: 18, idleLayer: 12 });
		expect(stage.inputs).toEqual({ original: 0, rendered: 18, idle: 12 });
		expect(stage.source).toContain("qClock.x==0.?texture(idle,vUv)");
	});
});
