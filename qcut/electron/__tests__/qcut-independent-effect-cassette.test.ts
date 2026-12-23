// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cassetteTarget,
	cassetteSettings,
	cassetteBorder,
	isCassette,
} from "../qcut-independent-effect/seek-cassette.js";
import { SEEK_CASSETTE_PRESETS } from "../qcut-independent-effect/seek-cassette-presets.js";
import { fragment } from "../qcut-independent-effect/seek-graph.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

describe("DV passes", () => {
	it.each([
		[1000, 500, 440, 220],
		[1001, 500, 484, 242],
		[1920, 1080, 929, 522],
		[1080, 1920, 522, 929],
		[2048, 1, 991, 1],
		[96, 128, 330, 440],
	])("scales the blur target for %s × %s", (width, height, w, h) => {
		for (const kind of ["cassette-classic", "cassette-dual"] as const) {
			expect(cassetteTarget({ kind, width, height })).toEqual({
				width: w,
				height: h,
			});
		}
	});
	it("retains the variable lens sampling grid when the target changes", () => {
		const opts = {
			width: 720,
			height: 1280,
			kind: "cassette-variable",
		} as const;
		// The floating-point scale lands just below 348 before truncation.
		expect(cassetteTarget(opts)).toEqual({ width: 347, height: 619 });
		expect(cassetteTarget({ ...opts, intensity: 0 })).toEqual({
			width: 720,
			height: 1280,
		});
		expect(cassetteTarget({ ...opts, intensity: 0.5 })).toEqual({
			width: 534,
			height: 949,
		});
		expect(cassetteTarget({ ...opts, kind: "cassette-glitch" })).toEqual({
			width: 720,
			height: 1280,
		});
	});
	it.each([
		NaN,
		-0.01,
		1.1,
		Infinity,
	])("rejects an invalid scale %s", (intensity) => {
		expect(() =>
			cassetteTarget({
				kind: "cassette-variable",
				width: 100,
				height: 123,
				intensity,
			})
		).toThrow(RangeError);
	});
	it.each([
		[0.34, 1520, 28],
		[0.72, 320, 1],
		[0.37, 2000, 27],
		[0.1, 2000, 4],
		[0.333, 3200, 7],
		[0.56, 1040, 1],
	])("holds DV overlay boundaries at speed %s on frame %s", (rate, frame, expected) => {
		const { speed } = cassetteSettings({
			kind: "cassette-classic",
			values: [0, rate],
		});
		expect(
			streamIndex({ seconds: frame / 24, fps: 30, frames: 30, speed })
		).toBe(expected);
	});
	it("does not apply absent sliders as explicit package defaults", () => {
		const plain = cassetteSettings({ kind: "cassette-classic", values: [] });
		expect(plain).toMatchObject({
			radius: 0,
			speed: 1,
			sharpness: 2.5,
			filter: 1,
		});
		expect(
			cassetteSettings({ kind: "cassette-classic", values: [0.2, 0.5, 0, 0] })
		).toMatchObject({ radius: 1, speed: 1.25, sharpness: 0, filter: 0 });
		expect(
			cassetteSettings({ kind: "cassette-glitch", values: [0, 0, 0, 0, 0] })
		).toMatchObject({ horizontal: -1, speed: 0.5, intensity: 0, blur: 0 });
		expect(
			cassetteSettings({ kind: "cassette-variable", values: [1, 0] })
		).toMatchObject({ speed: 2, intensity: 0, blur: 0, sharpness: 1.5 });
	});
	it("addresses all seven border textures after the color lookup table", () => {
		const ratios = [1, 3 / 4, 4 / 3, 9 / 16, 16 / 9, 19 / 9, 9 / 19];
		for (const [i, r] of ratios.entries())
			expect(cassetteBorder({ width: r * 144, height: 144 })).toBe(-2 - i);
	});
	it.each(
		SEEK_CASSETTE_PRESETS
	)("seeks the correct number of overlays in $name", ({ kind, streams }) => {
		expect(isCassette(kind)).toBe(true);
		expect(streams.length).toBe(kind === "cassette-dual" ? 2 : 1);
		for (const { fps, strips } of streams) {
			const { frames } = strips[0];
			expect(
				streamIndex({ seconds: frames / fps, fps, frames, speed: 1 })
			).toBe(0);
			expect(streamIndex({ seconds: 0, fps, frames, speed: 1 })).toBe(0);
		}
	});
	it("replaces a live declaration even when a comment mentions the old clock", () => {
		const src = fragment({
			bytes: Buffer.from(`// uniform float timer;
 /* uniform highp float timer;
   uniform float timer; */ uniform mediump float timer;
 void main(){gl_FragColor=vec4(timer);}`),
			replace: { timer: "qClock.x" },
		});
		expect(src.match(/#define timer/g)).toHaveLength(1);
		expect(src).not.toContain("uniform float timer");
		expect(src).toContain("gl_FragColor=vec4(timer)");
	});
});
