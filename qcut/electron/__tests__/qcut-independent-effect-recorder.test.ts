// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isRecorder,
	recorderClock,
	recorderSettings,
} from "../qcut-independent-effect/seek-recorder.js";
import { SEEK_RECORDER_PRESETS } from "../qcut-independent-effect/seek-recorder-presets.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

describe("recording overlay rendering", () => {
	it.each(SEEK_RECORDER_PRESETS)("registers pinned material for $name", ({
		kind,
		effectId,
		packageHash,
		stages,
		textures,
	}) => {
		expect(isRecorder(kind)).toBe(true);
		expect(stages).toHaveLength(7);
		expect(textures).toHaveLength(10);
		expect(independentEffectLibrary().effects).toContainEqual(
			expect.objectContaining({ effectId, packageHash })
		);
	});
	it("distinguishes missing intensity from an explicit full strength", () => {
		const options = { kind: "film-memory", width: 128, height: 96 } as const;
		expect(recorderSettings({ ...options, values: [] })).toMatchObject({
			initial: true,
			target: { width: 412, height: 550 },
			grid: { imageWidth: 720, imageHeight: 1280 },
		});
		expect(recorderSettings({ ...options, values: [0, 1] })).toMatchObject({
			initial: false,
			filter: 0,
			target: { width: 550, height: 412 },
			grid: { imageWidth: 550, imageHeight: 412 },
		});
		expect(recorderSettings({ ...options, values: [1, 0] }).target).toEqual({
			width: 1100,
			height: 825,
		});
	});
	it("retains slider precision when deriving integer render dimensions", () => {
		const { target } = recorderSettings({
			kind: "film-memory",
			width: 96,
			height: 128,
			values: [0.72, 0.34],
		});
		expect(target).toEqual({ width: 684, height: 913 });
	});
	it("seeks grain and the recording indicator independently of previous draws", () => {
		expect(recorderClock({ seconds: 0, initial: true })).toEqual([0, 1, 1.5]);
		expect(recorderClock({ seconds: 0, initial: false })).toEqual([0, 1, 3.5]);
		expect(recorderClock({ seconds: 0.5, initial: true })).toEqual([
			0.5 / 30,
			0,
			3.5,
		]);
		expect(recorderClock({ seconds: 30, initial: true })).toEqual([0, 1, 3.5]);
	});
	it.each(
		[
			[1, 1],
			[3, 4],
			[4, 3],
			[9, 16],
			[16, 9],
			[19, 9],
			[9, 19],
		].map(([width, height], i) => ({ width, height, i }))
	)("selects frame and indicator for $width by $height", ({
		width,
		height,
		i,
	}) => {
		const { overlay, position } = recorderSettings({
			kind: "japan-dv",
			width: width * 100,
			height: height * 100,
			values: [],
		});
		expect(overlay).toBe(-4 - i);
		expect(position[0]).toBeLessThan(0);
		expect(position[1]).toBeLessThan(0);
	});
	it("rejects impossible buffer geometry and non-finite intensities", () => {
		expect(isRecorder("dv-finder")).toBe(false);
		const options = { kind: "film-memory", width: 144, height: 256 } as const;
		expect(() =>
			recorderSettings({ ...options, width: 0, values: [] })
		).toThrow(RangeError);
		expect(() => recorderSettings({ ...options, values: [1, NaN] })).toThrow(
			RangeError
		);
	});
});
