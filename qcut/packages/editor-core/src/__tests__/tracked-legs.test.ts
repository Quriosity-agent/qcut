import { describe, expect, it } from "vitest";
import { normalizeTrackedLegs, trackedLegFrameAt } from "../tracked-legs.js";
import {
	hasMediaPortraitAdjustments,
	normalizeMediaPortraitAdjustments,
} from "../portrait-adjustments.js";

const left = {
	hip: { x: 0.3, y: 0.7, radius: 0.06 },
	knee: { x: 0.27, y: 0.86, radius: 0.04 },
	ankle: { x: 0.33, y: 1.05, radius: 0.02 },
	confidence: 1,
};
const frames = [
	{ time: 2, left },
	{ time: 2.04 },
	{ time: 2.08, right: left },
	{ time: 2.12, left },
];
const trackedLegs = { frames, slim: 0, lengthen: 50 };
const adjustments = {
	engine: "independent" as const,
	enabled: true,
	values: {},
	trackedLegs,
};
describe("tracked leg timeline", () => {
	it("preserves both tracks when reset, but bypasses disabled and zero strengths", () => {
		const reset = {
			...adjustments,
			trackedLegs: { ...trackedLegs, lengthen: 0 },
		};
		expect(
			normalizeMediaPortraitAdjustments({
				adjustments: JSON.parse(JSON.stringify(reset)),
			})
		).toEqual(reset);
		expect(hasMediaPortraitAdjustments({ adjustments: reset })).toBe(false);
		expect(
			hasMediaPortraitAdjustments({
				adjustments: { ...adjustments, enabled: false },
			})
		).toBe(false);
		expect(
			hasMediaPortraitAdjustments({
				adjustments: { ...adjustments, engine: "native" },
			})
		).toBe(false);
		expect(hasMediaPortraitAdjustments({ adjustments })).toBe(true);
	});
	it("samples by source PTS after nonsequential seeks and drops a lost leg", () => {
		const at = (time: number) => trackedLegFrameAt({ frames, time });
		expect(at(2.16)).toBeUndefined();
		expect(at(2.1599995)).toBeUndefined();
		expect(at(2.08)).toEqual(frames[2]);
		expect(at(2.0799995)).toBe(frames[2]);
		expect(at(2.079)).toBeUndefined();
		expect(at(2.001)).toEqual(frames[0]);
		expect(at(2.12)).toEqual(frames[3]);
		expect(at(1.9)).toBeUndefined();
		expect(
			trackedLegFrameAt({
				frames: [
					{ time: 0, left },
					{ time: 2, left },
				],
				time: 1,
			})
		).toBeUndefined();
	});
	it.each([
		0.0000005,
		0.000001,
		Number.MIN_VALUE,
	])("retains each exact sample for a %s second frame interval", (interval) => {
		const dense = [
			{ time: 0, left },
			{ time: interval, right: left },
		];
		expect(
			normalizeTrackedLegs({ trackedLegs: { ...trackedLegs, frames: dense } })
		).toBeDefined();
		expect(trackedLegFrameAt({ frames: dense, time: 0 })).toBe(dense[0]);
		expect(trackedLegFrameAt({ frames: dense, time: interval })).toBe(dense[1]);
		expect(
			trackedLegFrameAt({ frames: dense, time: 2 * interval })
		).toBeUndefined();
	});
	it.each([
		{ frames: [] },
		{ frames: [{ time: 0 }] },
		{ slim: -2 },
		{ lengthen: NaN },
		{ lengthen: 101 },
		{ frames: [frames[0], frames[0]] },
		{ frames: [...frames].reverse() },
		{ frames: [{ time: 0, left: { ...left, ankle: left.knee } }] },
		{ frames: [{ time: 0, left: { ...left, confidence: Infinity } }] },
		{
			frames: [
				{ time: 0, left: { ...left, ankle: { ...left.ankle, radius: 0 } } },
			],
		},
	])("rejects malformed imports %#", (patch) => {
		expect(
			normalizeTrackedLegs({ trackedLegs: { ...trackedLegs, ...patch } })
		).toBeUndefined();
	});
});
