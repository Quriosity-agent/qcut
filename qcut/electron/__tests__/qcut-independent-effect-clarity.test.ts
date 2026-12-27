// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	clarityControls,
	clarityGraph,
	clarityStep,
} from "../qcut-independent-effect/portrait-clarity.js";
import { PORTRAIT_CLARITY } from "../qcut-independent-effect/portrait-clarity-presets.js";
import { usesCameraSkin } from "../qcut-independent-effect/camera-skin.js";

const size = { width: 480, height: 640 };
const values = [0.25, 0.7, 0.8, 0.3, 0.7, 0.5, 1 / 3];
const shaders = Array.from({ length: 9 }, (_, index) =>
	Buffer.from(
		index === 7
			? "uniform sampler2D u_blurMidTexture; void main(){gl_FragColor=texture2D(u_blurMidTexture,vec2(0.5));}"
			: "void main(){}"
	)
);

describe("skin-aware clarity", () => {
	it("preserves fractional denoise and sharpen parameters and empty timeline defaults", () => {
		const settings = clarityControls({ values });
		expect(settings.edge).toBeCloseTo(2.25);
		expect(settings.taps).toBeCloseTo(8.16);
		expect(settings.amount).toBeCloseTo(0.12);
		expect(settings.glow).toBeCloseTo(0.35);
		expect(settings.threshold).toBeCloseTo(0.81075);
		expect(settings.spread).toBeCloseTo(Math.sqrt(0.1));
		expect(clarityControls({ values: [] })).toMatchObject({
			filter: 1,
			glow: 0.7,
			radius: 199,
			taps: 10.2,
			edge: 7.5,
			threshold: 0.75,
		});
		expect(clarityControls({ values: [0, 0, 0, 0, 0, 0, 0] })).toMatchObject({
			filter: 0,
			edge: 0,
			taps: 0,
			glow: 0,
			radius: 0,
			amount: 0,
			threshold: 0.375,
			spread: 0,
		});
	});
	it("limits the downsample factor on intermediate glow levels", () => {
		const levels = Array.from({ length: 8 }, (_, level) =>
			clarityStep({ level, radius: 199 })
		);
		expect(levels.map(({ u_DownSample }) => u_DownSample)).toEqual([
			1, 1, 1.5546875, 3.109375, 6.21875, 12.4375, 24.875, 49.75,
		]);
		expect(levels.map(({ u_Strength }) => u_Strength)).toEqual([
			1.5546875, 3.109375, 4, 4, 4, 4, 4, 4,
		]);
		expect(clarityStep({ level: 2, radius: 398 }).u_DownSample).toBe(2);
		expect(clarityStep({ level: 3, radius: 398 }).u_DownSample).toBe(4);
		expect(clarityStep({ level: 7, radius: 0 })).toEqual({
			u_DownSample: 1,
			u_Strength: 0,
		});
	});
	it("uses a separate grade on each side of sharpening and skin coverage at the final pass", () => {
		expect(usesCameraSkin(PORTRAIT_CLARITY[0])).toBe(true);
		const { passes } = clarityGraph({ ...size, values, shaders });
		expect(passes[0]).toMatchObject({ width: 240, height: 320 });
		expect(passes[6]).toMatchObject({ width: 240, height: 320 });
		expect(passes[7]).toMatchObject({ width: 120, height: 160 });
		expect(passes[17].inputs).toMatchObject({
			u_InputTex: 0,
			u_GlowBlurTex1: 3,
			u_GlowBlurTex8: 17,
		});
		expect(passes[18].inputs.inputImageTexture2).toBe(-2);
		expect(passes[19].uniforms.u_sigmaX).toBeCloseTo(0.0018);
		expect(passes[20].uniforms.u_sigmaY).toBeCloseTo(0.00135);
		expect(passes[21].uniforms.u_sampleX).toBeCloseTo(8.16);
		expect(passes[23].inputs.inputImageTexture2).toBe(-3);
		expect(passes[24].inputs).toMatchObject({
			ganTexture: -1,
			filterBgTexture: -4,
			filterSkinTexture: -5,
		});
		expect(() => clarityGraph({ ...size, values, shaders: [] })).toThrow(
			/Incomplete/
		);
	});
});
