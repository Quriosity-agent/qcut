import { describe, expect, it } from "vitest";
import {
	extendPhoneScreen,
	faceCrop,
	multiCameraCurve,
	multiCameraLuma,
	multiCameraTime,
} from "../qcut-independent-effect/face-multicam-tracks.js";
import { MULTICAM } from "../qcut-independent-effect/face-multicam-preset.js";

describe("multi-camera composition", () => {
	it("separates image and video plate indices and switches dimensions without gaps", () => {
		expect(multiCameraTime({ seconds: 0, duration: 2 })).toMatchObject({
			frame: 0,
			png: 0,
		});
		expect(multiCameraTime({ seconds: 0.5, duration: 2.5 })).toMatchObject({
			frame: 16,
			png: 15,
			strips: [15, 15, 11, 3, 15, 0],
		});
		for (const duration of [2, 4, 6, 142]) {
			for (let n = 0; n < 80; n++) {
				const stamp = multiCameraTime({
					seconds: (duration * n) / 80,
					duration,
				});
				expect(stamp.frame).toBeLessThan(90);
				for (const [i, index] of stamp.strips.entries()) {
					expect(index).toBeGreaterThanOrEqual(0);
					expect(index).toBeLessThan(MULTICAM.streams[i].strips[0].frames);
				}
			}
		}
	});
	it("locks each screen to its own face bounds", () => {
		const point = { ratio: 0.75, x: 0.466, y: 0.692 };
		expect(faceCrop({ ...point, id: 0 })).toEqual([0.466, 0.6]);
		expect(faceCrop({ ...point, id: 1 })).toEqual([0.466, 0.692]);
		expect(faceCrop({ ...point, id: 3 })).toEqual([0.466, 0.65]);
		expect(faceCrop({ ...point, ratio: 0.45, id: 0 })[0]).toBe(0.5);
	});
	it("extends the capture edge in screen units and permits empty startup frames", () => {
		const blank = Array<number>(8).fill(0);
		expect(
			extendPhoneScreen({ corners: blank, width: 2, height: 1 }).corners
		).toEqual(blank);
		const corners = [0, 1, 1, 1, 1, 0, 0, 0];
		const out = extendPhoneScreen({ corners, width: 2, height: 2 });
		expect(out.ratio).toBeCloseTo(2 / 2.02, 8);
		expect(out.corners).toEqual([0, 1.01, 1, 1.01, 1, 0, 0, 0]);
	});
	it("preserves the exposure curve endpoints and lookup precision", () => {
		expect(multiCameraLuma({ value: 0 })).toBe(0);
		expect(multiCameraLuma({ value: 0.26 })).toBe(0.77);
		expect(multiCameraLuma({ value: 1 })).toBe(1);
		const curve = multiCameraCurve();
		expect(curve.byteLength).toBe(4096);
		const value = curve[1024] / 255 + curve[1025] / 65025;
		expect(value).toBeCloseTo(multiCameraLuma({ value: 256.5 / 1024 }), 4);
	});
});
