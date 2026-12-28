import { describe, expect, it } from "vitest";
import {
	breakoutMotion,
	breakoutSize,
	breakoutSubject,
	breakoutTransform,
} from "../qcut-independent-effect/body-breakout-motion.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
const frame = { width: 180, height: 240 };
const mask: SkinMaskFrame = {
	width: 8,
	height: 12,
	orientation: "top-left",
	bytes: new Uint8Array(96),
	subjectBounds: { left: 1, right: 6, top: 2, bottom: 12 },
};
const pose: BodyPose = {
	rect: { x: 0, y: 0, width: 1, height: 1 },
	points: Array.from({ length: 18 }, () => ({
		x: 0.5,
		y: 0.5,
		valid: true,
		score: 1,
	})),
};

describe("breakout composition", () => {
	it("fits a centered 4:3 stage in portrait and half the output dimensions in landscape", () => {
		expect(breakoutSize(frame)).toEqual({ w: 180, h: 135 });
		expect(breakoutSize({ width: 1920, height: 1080 })).toEqual({
			w: 960,
			h: 540,
		});
	});
	it("uses the authored box without skeleton data and keeps window and foreground UVs distinct", () => {
		const subject = breakoutSubject({ ...frame, pose: null, mask });
		const t = breakoutTransform({ ...frame, subject, progress: 0, pan: 0 });
		expect(t.foreground[0]).toBeCloseTo(1.06666672, 6);
		expect(t.foreground[3]).toBeCloseTo(-0.03333336, 6);
		expect(t.window[1]).toBeCloseTo(0.6, 6);
		expect(t.window[3]).toBeCloseTo(0.2, 6);
		expect(t.back[1]).toBeCloseTo(1.77777779, 6);
	});
	it("distinguishes knee and ankle clipping only at the bottom edge", () => {
		const clipped = {
			...pose,
			points: pose.points.map((p, i) => ({ ...p, valid: i !== 13 })),
		};
		expect(breakoutSubject({ ...frame, pose: clipped, mask })).toMatchObject({
			anchor: 0,
			fit: 1,
		});
		const cropped = {
			...pose,
			points: pose.points.map((p, i) => ({ ...p, score: i === 9 ? 0 : 1 })),
		};
		expect(breakoutSubject({ ...frame, pose: cropped, mask })).toMatchObject({
			anchor: 0.4,
			fit: 0.75,
		});
		const clear = {
			...mask,
			subjectBounds: { left: 2, right: 4, top: 1, bottom: 8 },
		};
		expect(
			breakoutSubject({ ...frame, pose: clipped, mask: clear })
		).toMatchObject({ anchor: 0.4, fit: 1 });
	});
	it("captures matching image and mask snapshots and clears them on a backwards seek", () => {
		const script = Buffer.from(
			"local AE={TimeScale={k={{0,1.7}},s={}},Scale={k={{0,78}},s={}},Translate={k={{0,1125}},s={}}}"
		);
		const step = breakoutMotion({ ...frame, script });
		const input = Buffer.alloc(4, 7);
		const localMask = { ...mask, bytes: new Uint8Array(96).fill(2) };
		step({ seconds: 1.7, input, pose: null, mask: localMask });
		input.fill(19);
		localMask.bytes.fill(10);
		const hit = step({ seconds: 1.8, input, pose: null, mask: localMask });
		expect(hit.held?.pixels[0]).toBe(7);
		expect(hit.held?.mask.bytes[0]).toBe(2);
		expect(
			step({ seconds: 1.75, input, pose: null, mask: localMask }).hit
		).toBe(false);
	});
});
