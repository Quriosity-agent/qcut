// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	faceCardGraph,
	faceCardTracker,
} from "../qcut-independent-effect/face-card.js";
import { FACE_CARDS } from "../qcut-independent-effect/face-card-presets.js";

function detection({ x = 240, y = 160 } = {}) {
	const points = Array.from({ length: 106 }, () => ({ x: 0, y: 0 }));
	points[43] = { x, y };
	points[16] = { x: 240, y: 320 };
	return { points };
}

const settings = { width: 480, height: 640, values: [] };
describe("landmark-anchored animated cards", () => {
	it("holds four previous bridge samples across loss while sizing from the current chin", () => {
		const track = faceCardTracker({ ...settings, anchor: "bridge" });
		const first = track({ sample: detection() });
		expect(first.y).toBe(0.75);
		expect(first.scale).toBeCloseTo(0.75 / 1.75);
		expect(track({ sample: null })).toEqual({ scale: 0 });
		const second = track({ sample: detection({ y: 64 }) });
		expect(second.y).toBeCloseTo(0.75 * 0.76 + 0.9 * 0.24);
		expect(second.scale).toBeCloseTo(1.2 / 1.75);
		for (const y of [112, 120, 128]) track({ sample: detection({ y }) });
		const next = track({ sample: detection({ y: 80 }) });
		expect(next.y).toBeCloseTo(
			1 - (80 * 0.24 + (64 + 112 + 120 + 128) * 0.19) / 640
		);
		expect(next.angle).toBeCloseTo(0);
	});
	it("sizes relative to nose and chin in normalized coordinates and flips the vertical slider", () => {
		const track = faceCardTracker({
			...settings,
			values: [1, 0.25, 0.28, 0.2],
		});
		const pose = track({ sample: detection() });
		expect(pose.x).toBe(0.5);
		expect(pose.y).toBe(0.875);
		expect(pose.scale).toBeCloseTo(1 / 1.75);
		expect(pose.pivotX).toBe(0.28);
		expect(pose.pivotY).toBeCloseTo(0.8);
		expect(pose.angle).toBeCloseTo(0);
	});
	it("keeps raw direction history through loss and follows position without lag", () => {
		const track = faceCardTracker(settings);
		expect(track({ sample: null })).toEqual({ scale: 0 });
		const original = track({ sample: detection() });
		expect(original.scale).toBeCloseTo(2 / 1.75);
		expect(track({ sample: { points: [] } })).toEqual({ scale: 0 });
		const tilted = detection({ x: 360, y: 320 });
		const next = track({ sample: tilted });
		expect(next.x).toBe(0.875);
		expect(next.y).toBe(0.5);
		expect(next.angle).toBeCloseTo((Math.atan2(0.1, 0.9) * 180) / Math.PI);
		expect(track({ sample: tilted }).angle).toBeCloseTo(90);
		expect(track({ sample: detection() }).angle).toBeCloseTo(
			(Math.atan2(0.9, 0.1) * 180) / Math.PI
		);
	});
	it("wraps two thirty-frame tracks and binds each to a distinct plane", () => {
		const profile = FACE_CARDS[0];
		const script = Buffer.from(
			"local ae_attribute={" +
				profile.layerIds
					.map(
						(id) =>
							"['LumiAnimSeqLoadAndCrop_" +
							id +
							"-effect0']={specify_16_9=true,position_16_9=Amaz.Vector2f(.5,.5),pivot_16_9=Amaz.Vector2f(.5,.5),cropType_16_9=2,edgeType_16_9=3,opacity_16_9=1,scale_16_9=1,rotation_16_9=0}"
					)
					.join(",") +
				"}"
		);
		const g = faceCardGraph({
			...settings,
			script,
			profile,
			values: [1],
			readFace: () => detection(),
		});
		expect(g.passes.map((p) => p.inputs.layer)).toEqual([-1, 1, -2, 3]);
		g.update({ seconds: 0.25 });
		expect(g.indices()).toEqual([15, 15]);
		g.update({ seconds: 0.5 });
		expect(g.indices()).toEqual([0, 0]);
		g.update({ seconds: 1.5 });
		expect(g.indices()).toEqual([0, 0]);
		expect(() => g.update({ seconds: Number.NaN })).toThrow(RangeError);
	});
	it("rejects invalid data before advancing a track", () => {
		expect(() => faceCardTracker({ ...settings, width: 0 })).toThrow(
			RangeError
		);
		expect(() => faceCardTracker({ ...settings, values: [1.1] })).toThrow(
			RangeError
		);
		const track = faceCardTracker(settings);
		expect(() => track({ sample: detection({ x: Number.NaN }) })).toThrow(
			RangeError
		);
		expect(track({ sample: detection() }).angle).toBeCloseTo(0);
	});
});
