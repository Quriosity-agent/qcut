// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	flashMotionGraph,
	isFlashMotion,
	tremorClock,
	tremorStrip,
} from "../qcut-independent-effect/seek-flash-motion.js";
import { SEEK_FLASH_MOTION_PRESETS } from "../qcut-independent-effect/seek-flash-motion-presets.js";
const animation = Buffer.from(`local ae_attribute={
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_1"]={{{0,0,1,1},{0,63},{{0},{4}}}},
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0014_0_2"]={{{0,0,1,1},{0,63},{{0},{1}}}},
["ADBE_Position_0_1"]={{{0,0,1,1},{0,63},{{0,640},{0,740}}}},
["ADBE_IE_f27e10b94d011bf31c57ec1-0002_0_1"]={{{0,0,1,1},{0,63},{{5},{5}}}},
["ADBE_IE_f27e10b94d011bf31c57ec1-0003_0_2"]={{{0,0,1,1},{0,63},{{30},{30}}}}
}`);
const at = { time: 0, seconds: 1.05, duration: 24 };
describe("flash tremor", () => {
	it("uses two independently pinned nonempty strips with transparent gaps on both sides", () => {
		expect(tremorStrip({ seconds: 0 }).page).toBe(0);
		expect(tremorStrip({ seconds: 0.5 })).toEqual({ page: 1, images: [11, 0] });
		expect(tremorStrip({ seconds: 1 }).page).toBe(0);
		expect(tremorStrip({ seconds: 1.5 })).toEqual({ page: 2, images: [0, 8] });
		expect(tremorStrip({ seconds: 2 }).page).toBe(0);
		expect(tremorStrip({ seconds: 2.5 })).toEqual({ page: 1, images: [6, 0] });
		expect(tremorStrip({ seconds: 1.25, speed: 1 })).toEqual(
			tremorStrip({ seconds: 2.5 })
		);
		expect(() => tremorStrip({ seconds: Number.NaN })).toThrow();
	});
	it("animates the light ahead of displacement while speed zero holds both", () => {
		const normal = tremorClock({ animation });
		const state = normal(at);
		expect(state.brightness).toBeCloseTo(2.1, 3);
		expect(state.mask).toBeCloseTo(0.525, 3);
		expect(state.shift).toBeCloseTo(50, 2);
		expect(state.blur).toBe(1);
		const still = tremorClock({ animation, speed: 0 });
		expect(still(at)).toEqual(still({ ...at, seconds: 9 }));
		expect(still(at).shift).toBeCloseTo(13.5, 2);
		expect(tremorStrip({ seconds: 1.5, speed: 0 }).page).toBe(0);
	});
	it("retains the separate scene defaults for LUT and glow until adjusted", () => {
		const profile = SEEK_FLASH_MOTION_PRESETS[0];
		expect(isFlashMotion(profile.kind)).toBe(true);
		expect(isFlashMotion("rotation-rebound")).toBe(false);
		const base = {
			animation,
			width: 1280,
			height: 720,
			stages: [profile.fragment, ...profile.stages].map(() =>
				Buffer.from("void main(){}")
			),
		};
		const initial = flashMotionGraph({ ...base, values: [] });
		const revised = flashMotionGraph({
			...base,
			values: [0.72, 0.34, 0.64, 0.42, 0.48],
		});
		expect(initial.passes[0].uniforms.colIns).toBe(1);
		expect(initial.passes[8].uniforms.colIns).toBe(0);
		expect(initial.passes[3].uniforms.threshold).toBe(0.5);
		expect(revised.passes[0].uniforms.colIns).toBeCloseTo(6.4);
		expect(revised.passes[8].uniforms.colIns).toBeCloseTo(7.2);
		expect(revised.passes[8].uniforms.brightnessIns).toBeCloseTo(1.13);
		expect(revised.passes[3].uniforms.threshold).toBeCloseTo(0.66);
		expect(revised.passes[9].inputs.secondPage).toBe(-4);
		expect(revised.timing(at).readFloatLE(9 * 32)).toBe(2);
	});
});
