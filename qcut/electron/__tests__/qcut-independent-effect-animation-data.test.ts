// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	numbers,
	readAnimationLiteral,
	table,
} from "../qcut-independent-effect/animation-literal.js";
import {
	animationCurve,
	readCurveSet,
} from "../qcut-independent-effect/animation-curves.js";
import { shakeTime } from "../qcut-independent-effect/seek-bounce.js";

describe("pinned animation constants", () => {
	it("reads named scalar and vector data without running the surrounding script", () => {
		const values = table(
			readAnimationLiteral({
				text: `local other = {9}
			local M = { -- positions
				x = {0, .3, 5e-1}, ['y'] = {-0.1, 1.0}, n = 2, hold=false
			}
			unrelated()`,
				name: "M",
			})
		);
		expect(numbers(values.x)).toEqual([0, 0.3, 0.5]);
		expect(values.y).toEqual([-0.1, 1]);
		expect(values.hold).toBe(false);
	});
	it("reads RGBA constants alongside keyframe vectors", () => {
		const values = table(
			readAnimationLiteral({
				text: "local M = { tint=Amaz.Color(.1, .5, 1e-3, 1), size=Amaz.Vector2f(2, 3) }",
				name: "M",
			})
		);
		expect(numbers(values.tint)).toEqual([0.1, 0.5, 0.001, 1]);
		expect(numbers(values.size)).toEqual([2, 3]);
	});
	it.each([
		"{x=Amaz.Color(1, 2, 3)}",
		"{x=Amaz.Color(1, 2, 3, 4, 5)}",
		"{x=Amaz.Color(1, 2, 3, 1e999)}",
		"{x=Amaz.Color(1, 2, 3, value())}",
		"{x=Amaz.Colorize(1, 2, 3, 4)}",
		"{}",
		"{x=2,x=3}",
		"{value=other()}",
		"{x=1+2}",
		"{x=1e999}",
		"{1, x=3}",
		"{x=2,4}",
		"{2,3",
		"{[false]=2}",
		"{".repeat(28) + "}".repeat(28),
	])("rejects invalid named tables %s", (data) => {
		expect(() =>
			table(readAnimationLiteral({ text: "local M = " + data, name: "M" }))
		).toThrow();
	});
	it("accepts the exact key, rejects metacharacters and ignores inherited names", () => {
		const text = 'local Magic = { ["__proto__"] = {x=1} }';
		expect(() => readAnimationLiteral({ text, name: "M" })).toThrow();
		expect(() => readAnimationLiteral({ text, name: "M.*" })).toThrow();
		const values = table(readAnimationLiteral({ text, name: "Magic" }));
		expect(values.x).toBeUndefined();
		expect(Object.getPrototypeOf(values)).toBeNull();
	});
});

describe("authored AE motion paths", () => {
	it("keeps holds, absolute handles, axis values and clamped endpoints separate", () => {
		const [sample] = readCurveSet({
			name: "AE",
			text: `local AE = {
			["Scale"]={k={{1,10,20},{2,30,40},{3,50,20}},
			s={{hold=true},{o={{2,30},{2,40}},i={{3,50},{3,20}}}}}
		}`,
			tracks: ["Scale"],
		});
		expect(sample({ seconds: 0 })).toEqual([10, 20]);
		expect(sample({ seconds: 1.9 })).toEqual([10, 20]);
		expect(sample({ seconds: 2.5 })[0]).toBeCloseTo(40.05859, 4);
		expect(sample({ seconds: 2.5 })[1]).toBeCloseTo(29.94141, 4);
		expect(sample({ seconds: 4 })).toEqual([50, 20]);
	});
	it("uses arc length to traverse non-uniform position samples", () => {
		const motion = animationCurve({
			track: {
				k: [
					[0, 0, 10],
					[1, 50, 60],
				],
				spatial: true,
				s: [
					{
						o: [0, 0],
						i: [1, 10],
						p: [
							[0, 1, 10],
							[0, 32, 50],
							[10, 15, 60],
						],
					},
				],
			},
		});
		const [x, y] = motion({ seconds: 0.5 });
		expect(x).toBeCloseTo(40.05859, 4);
		expect(y).toBeCloseTo(35.14648, 4);
	});
	it("rejects broken dimensions, keys, handles, and unordered lengths before drawing", () => {
		const k = [
			[0, 0],
			[2, 10],
		];
		expect(() => animationCurve({ track: { k, s: [] } })).toThrow();
		expect(() =>
			animationCurve({
				track: {
					k: [
						[0, 0],
						[0, 1],
					],
					s: [{ hold: true }],
				},
			})
		).toThrow();
		expect(() =>
			animationCurve({ track: { k, s: [{ o: [[1, 3]], i: [[1]] }] } })
		).toThrow();
		expect(() =>
			animationCurve({
				track: {
					k,
					s: [
						{
							o: [0, 0],
							i: [1, 10],
							p: [
								[0, 3, 1],
								[1, 2, 3],
							],
						},
					],
					spatial: true,
				},
			})
		).toThrow();
	});
	it("reconstructs the previous valid shake point without carrying state across seeks", () => {
		const at = (frame: number) =>
			shakeTime({
				seconds: frame / 24,
				speed: 0.72,
				frameRate: 24,
				segments: 136,
			});
		expect(at(60)).toBe(at(59));
		expect(at(61)).toBeCloseTo(61 / 24, 5);
		expect(at(60)).toBe(at(59));
	});
});
