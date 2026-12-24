// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	faultControls,
	faultMapInputs,
	isPortal,
	portalTiming,
} from "../qcut-independent-effect/layer-portal.js";
import { LAYER_PORTAL_PRESETS } from "../qcut-independent-effect/layer-portal-presets.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";

describe("Lumi video composites", () => {
	const [record, fault] = LAYER_PORTAL_PRESETS;
	it("keeps the record video on its container timeline across jumps", () => {
		const { clips, timing } = portalTiming({ ...record, speed: 0.72 });
		expect(clips[0]).toBe(record.clips[0]);
		expect(timing.duration).toBe(3);
		expect(clips[1].fps).toBeCloseTo(29.92021, 4);
		expect(record.clips[1].fps).toBe(30);
		const clock = layerVideoClock({ clip: clips[1], frameRate: 24, timing });
		const order = [0, 18, 19, 20, 57, 58, 60, 18, 0];
		expect(order.map((frame) => clock({ seconds: frame / 24 }).index)).toEqual([
			0, 34, 36, 38, 21, 23, 27, 34, 0,
		]);
	});
	it("keeps the distortion key span distinct from the repeat window", () => {
		const { clips, timing } = portalTiming(fault);
		expect(clips[0]).toMatchObject({ keyDuration: 2, frames: 60 });
		expect(timing).toMatchObject({
			duration: 1.96666666666667,
			loopStart: 0.33333333333333,
		});
		const clock = layerVideoClock({ clip: clips[0], frameRate: 24, timing });
		expect(clock({ seconds: 82 }).index).toBe(58);
		expect(clock({ seconds: 106.5 }).index).toBe(58);
		expect(clock({ seconds: 0 }).index).toBe(0);
		expect(faultControls({ values: [] })).toEqual({
			amount: 1,
			offset: 0.02,
			opacity: 1,
			grainLevel: 0.1,
		});
		expect(faultControls({ values: [0, 0, 0, 0, 0] })).toEqual({
			amount: -1,
			offset: -0.1,
			opacity: 0,
			grainLevel: 0,
		});
		expect(faultControls({ values: [1, 1, 1, 1, 1] })).toEqual({
			amount: 4,
			offset: 0.1,
			opacity: 1,
			grainLevel: 0.4,
		});
	});
	it("binds the neutral vertical map separately from the moving displacement clip", () => {
		expect(fault.textures.map(({ name }) => name)).toEqual([
			"grid.png",
			"mask.png",
		]);
		expect(faultMapInputs(fault)).toEqual({ vertical: -2, video: -3 });
		expect(faultMapInputs({ textures: [...fault.textures].reverse() })).toEqual(
			{ vertical: -1, video: -3 }
		);
		expect(faultMapInputs({ textures: [fault.textures[0]] })).toEqual({
			vertical: 0,
			video: -2,
		});
	});
	it("rejects missing clips and unrelated profiles", () => {
		expect(isPortal("record-vortex")).toBe(true);
		expect(isPortal("double-rays")).toBe(false);
		expect(() =>
			portalTiming({ kind: record.kind, clips: record.clips.slice(0, 1) })
		).toThrow(/matte/);
		expect(() => portalTiming({ kind: fault.kind })).toThrow(/displacement/);
	});
});
