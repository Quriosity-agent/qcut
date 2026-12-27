// @vitest-environment node
import { describe, expect, it } from "vitest";
import { animationCurve } from "../qcut-independent-effect/animation-curves.js";
import {
	cameraClock,
	cameraFade,
	cameraTracks,
} from "../qcut-independent-effect/camera-flash-motion.js";
import { cameraBlur } from "../qcut-independent-effect/camera-blur.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	isCameraFlash,
	shakeTint,
} from "../qcut-independent-effect/seek-camera-flash.js";
import { SEEK_CAMERA_FLASH } from "../qcut-independent-effect/seek-camera-flash-presets.js";

const size = { width: 1080, height: 1920 };
const frame = { seconds: 2.65, duration: 3, time: 0.5 };
describe("sampled camera flash", () => {
	it("preserves the final probed interval of spatial tracks only when requested", () => {
		const track = {
			spatial: true,
			k: [
				[0, 0, 0],
				[1, 30, 15],
			],
			s: [
				{
					o: [0.33, 0.99],
					i: [0.67, 2.01],
					p: [
						[0, 1, 2, 3],
						[0, 10, 20, 30],
						[0, 5, 10, 15],
					],
				},
			],
		};
		const reference = animationCurve({ track, iterations: 17 });
		const camera = animationCurve({ track, iterations: 17, lastProbe: true });
		expect(reference({ seconds: 0.9 })[0]).toBeCloseTo(27, 3);
		expect(camera({ seconds: 0.9 })).toEqual([20, 10]);
		expect(camera({ seconds: 1 })).toEqual([30, 15]);
		expect(camera({ seconds: 0.5 })[0]).toBeCloseTo(15, 3);
		expect(camera({ seconds: 0 })).toEqual([0, 0]);
	});
	it("fades over the final 300ms after the minimum material window", () => {
		const fade = ({
			duration,
			seconds,
		}: {
			duration: number;
			seconds: number;
		}) => cameraFade({ duration, seconds, tail: 0.3 });
		expect(fade({ duration: 2, seconds: 1.99 })).toBe(1);
		expect(fade({ duration: 2.75, seconds: 2.65 })).toBeCloseTo(0.5);
		expect(fade({ duration: 4, seconds: 89 / 24 })).toBeCloseTo(35 / 36);
		expect(fade({ duration: 4, seconds: 95 / 24 })).toBeCloseTo(5 / 36);
		expect(fade({ duration: 4, seconds: 4.2 })).toBe(0);
	});
	it("resamples on duration edits and backwards seeks", () => {
		const clock = cameraClock({
			evaluate: ({ seconds, duration }) => ({ seconds, duration }),
		});
		expect(clock(frame)).toBe(clock({ ...frame }));
		expect(clock({ ...frame, duration: 6 })).toEqual({
			seconds: 2.65,
			duration: 6,
		});
		expect(clock({ ...frame, seconds: 0 }).seconds).toBe(0);
		expect(() => clock({ ...frame, seconds: -1 })).toThrow(RangeError);
		expect(() => clock({ ...frame, duration: Number.NaN })).toThrow(RangeError);
	});
	it("reproduces the red and warm color keys including their nonstandard saturation", () => {
		expect(shakeTint({ red: 1, green: 0, blue: 0, shift: 1 })).toEqual([
			1, 0, 0,
		]);
		const colors = shakeTint({ red: 1, green: 0.79, blue: 0.38, shift: 0 });
		for (const [i, expected] of [0.8822, 0.752, 0.4978].entries())
			expect(colors[i]).toBeCloseTo(expected, 6);
		expect(shakeTint({ red: 1, green: 0, blue: 0, shift: 0.5 })).toEqual([
			0, 1, 1,
		]);
	});
	it("routes camera materials without intercepting the existing vertical flash blur", () => {
		for (const item of SEEK_CAMERA_FLASH)
			expect(isCameraFlash(item.kind)).toBe(true);
		expect(isCameraFlash("vertical-flash")).toBe(false);
	});
	it("rejects incomplete assets and invalid controls before drawing", () => {
		expect(() => cameraTracks({ ...size, values: [] })).toThrow(
			"Missing camera animation"
		);
		expect(() =>
			cameraTracks({
				...size,
				animation: Buffer.alloc(0),
				values: [Number.NaN],
			})
		).toThrow(RangeError);
		expect(() =>
			cameraBlur({
				...size,
				graph: layerGraph(size),
				input: 0,
				bytes: Buffer.from("void main(){}"),
				steps: [1],
				offset: () => [0, 0],
			})
		).toThrow("Unexpected camera blur kernel");
	});
});
