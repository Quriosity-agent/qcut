// @vitest-environment node
import { expect, it } from "vitest";
import { ideaTiming, isFocus } from "../qcut-independent-effect/seek-focus.js";

it("uses the lens parameter at the first two authored samples", () => {
	expect(isFocus("idea-focus")).toBe(true);
	expect(isFocus("")).toBe(false);
	expect(ideaTiming({ seconds: 0, values: [] })).toEqual([
		0,
		expect.closeTo(0.04, 8),
		expect.closeTo(1 / 32768, 9),
	]);
	expect(ideaTiming({ seconds: 1 / 12, values: [] })[2]).toBeCloseTo(
		0.485565186,
		8
	);
});

it("resolves each slider independently of sticker tracking and prior seeks", () => {
	const values = [0.72, 0.34, 0.64, 0.42];
	const start = ideaTiming({ seconds: 1 / 24, values });
	expect(start).toEqual([
		expect.closeTo(0.66, 7),
		expect.closeTo(0.042, 8),
		expect.closeTo(0.418792725, 8),
	]);
	expect(ideaTiming({ seconds: 99, values })[0]).toBeCloseTo(1, 8);
	expect(
		ideaTiming({ seconds: 1 / 24, values: [0.72, 0.34, 0, 0.42] })
	).toEqual(start);
});

it("holds the open lens until the offset fade and holds its final value beyond one period", () => {
	const sample = ({ seconds }: { seconds: number }) =>
		ideaTiming({ seconds, values: [] });
	expect(sample({ seconds: 0.5 })[2]).toBeCloseTo(1 - 1 / 32768, 8);
	expect(sample({ seconds: 0.8 })[0]).toBeCloseTo(0.5, 8);
	expect(sample({ seconds: 3 })).toEqual(sample({ seconds: 15 }));
	expect(sample({ seconds: 3 })[2]).toBeCloseTo(1 / 32768, 8);
});
