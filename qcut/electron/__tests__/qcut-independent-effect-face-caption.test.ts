import { describe, expect, it } from "vitest";
import { FACE_CAPTIONS } from "../qcut-independent-effect/face-caption-presets.js";
import {
	captionFrames,
	captionPlanes,
	hasCaptionLayers,
} from "../qcut-independent-effect/face-caption-motion.js";
import type { FaceCaptionProfile } from "../qcut-independent-effect/face-caption.js";

const [comic, praise, devil, flags] = FACE_CAPTIONS;
function points() {
	const landmarks = Array.from({ length: 106 }, () => ({ x: 240, y: 320 }));
	landmarks[1].x -= 84.16;
	landmarks[31].x += 84.16;
	landmarks[12].x -= 60;
	landmarks[20].x += 60;
	return landmarks;
}
const canvas = { width: 480, height: 640 };
function atCenter({ plane, x, y }: { plane: number[]; x: number; y: number }) {
	for (const i of [0, 3]) {
		const local =
			(plane[i] * x * canvas.height) / canvas.width +
			plane[i + 1] * y +
			plane[i + 2];
		expect(local).toBeCloseTo(0, 6);
	}
}
function frames({
	profile,
	seconds,
}: {
	profile: FaceCaptionProfile;
	seconds: number;
}) {
	return captionFrames({ profile, seconds });
}
describe("face caption layers", () => {
	it.each(
		FACE_CAPTIONS
	)("keeps $name on the authored strips after a seek", (profile) => {
		expect(hasCaptionLayers({ profile })).toBe(true);
		for (const seconds of [0, 1 / 24, 0.5, 1.6, 2.7, 4, 274.25, 0.4, 0]) {
			const indices = frames({ profile, seconds });
			expect(indices).toHaveLength(profile.streams.length);
			for (const [index, frame] of indices.entries()) {
				expect(Number.isSafeInteger(frame)).toBe(true);
				expect(frame).toBeGreaterThanOrEqual(0);
				expect(frame).toBeLessThan(profile.streams[index].strips[0].frames);
				if (seconds === 0) expect(frame).toBe(0);
			}
		}
	});
	it("preserves the intro and separate background loop across a microsecond boundary", () => {
		expect(frames({ profile: devil, seconds: 0.5 })).toEqual([4, 4, 4, 4]);
		expect(frames({ profile: devil, seconds: 0.500001 })).toEqual([5, 5, 5, 5]);
		expect(frames({ profile: devil, seconds: 1.71 })).toEqual([8, 17, 17, 17]);
		expect(frames({ profile: devil, seconds: 3.01 })).toEqual([12, 5, 5, 5]);
		expect(frames({ profile: praise, seconds: 1.59 })).toEqual([22, 22, 22]);
		expect(frames({ profile: praise, seconds: 1.61 })).toEqual([7, 7, 7]);
		for (const [frame, fps, expected] of [
			[64, 24, 48],
			[76, 24, 63],
			[96, 24, 55],
			[100, 25, 55],
			[111, 30, 78],
		]) {
			expect(frames({ profile: flags, seconds: frame / fps })).toEqual([
				expected,
				expected,
			]);
		}
	});
	it("interpolates between chin landmarks for either direction and lifts for pitch", () => {
		for (const yaw of [-0.25, 0, 0.25]) {
			const plane = captionPlanes({
				...canvas,
				profile: comic,
				sample: { points: points(), yaw, pitch: Math.PI / 6 },
				values: [],
			});
			atCenter({ plane, x: -0.36 + (yaw * 240) / 640, y: 1.2 * 0.45 });
		}
	});
	it("follows the larger of face width and chin height and applies the size slider only to the artwork", () => {
		const sample = { points: points() };
		sample.points[46].y -= (168.32 * 2 * 14) / 26;
		const options = { ...canvas, profile: comic, sample };
		const small = captionPlanes({ ...options, values: [0] });
		const large = captionPlanes({ ...options, values: [1] });
		expect(small[0] / large[0]).toBeCloseTo(3, 6);
		for (const plane of [small, large]) atCenter({ plane, x: -0.72, y: 0.24 });
	});
	it("keeps invalid captures out of the projection and rejects incomplete materials", () => {
		const options = { ...canvas, profile: comic, values: [] };
		expect(hasCaptionLayers({ profile: { ...comic, streams: [] } })).toBe(
			false
		);
		expect(() => captionPlanes({ ...options, sample: { points: [] } })).toThrow(
			/geometry/
		);
		expect(
			captionPlanes({
				...options,
				sample: { points: Array(106).fill({ x: 0, y: 0 }) },
			})
		).toEqual([0, 0, 0, 0, 0, 0]);
	});
});
