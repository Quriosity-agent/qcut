// @vitest-environment node
import { SEEK_BLUE_FLASH_PRESETS } from "../qcut-independent-effect/seek-lighting-animated-presets.js";
import { describe, expect, it } from "vitest";
import {
	blueFlashGraph,
	isBlueFlash,
} from "../qcut-independent-effect/seek-lighting-flash.js";

const animation = Buffer.from(`local ae_attribute={
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0"]={{{0,0,1,1},{0,90},{{1},{3}}}},
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0003_0_1"]={{{0,0,1,1},{0,90},{{0},{1}}}},
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0005_0_2"]={{{0,0,1,1},{0,90},{{10},{10}}}},
["ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_3"]={{{0,0,1,1},{0,90},{{2},{2}}}},
["ADBE_IE_5a1ff1b7caffac514aaba44-0002_0_4"]={{{0,0,1,1},{0,90},{{3},{3}}}}
}`);
const shaders = Array.from({ length: 6 }, () =>
	Buffer.from(
		"uniform vec3 ColorRadius;uniform vec3 ColorSigma;varying vec2 uv0; void main(){texture2D(inputTexture, uv1);}"
	)
);
const inputs = { width: 1080, height: 1920, animation, shaders, values: [] };
describe("Seek blue flash glow", () => {
	it("routes the pinned material and its animation", () => {
		const [profile] = SEEK_BLUE_FLASH_PRESETS;
		expect(isBlueFlash(profile.kind)).toBe(true);
		expect(isBlueFlash("vertical-flash")).toBe(false);
		for (const pin of [
			profile.animation,
			profile.fragment,
			...profile.stages,
			...profile.textures,
		]) {
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(pin.size).toBeGreaterThan(0);
		}
	});
	it("uses a shared 360-pixel mask and separate packed channel blurs", () => {
		const { passes } = blueFlashGraph(inputs);
		expect(passes).toHaveLength(7);
		expect(passes.slice(0, 5).map((p) => p.inputs.inputTexture)).toEqual([
			0, 1, 2, 1, 4,
		]);
		for (const pass of passes.slice(0, 5))
			expect(pass).toMatchObject({ width: 360, height: 640 });
		for (const pass of passes.slice(1, 5))
			expect(pass.source).toContain("mod(uv1");
		expect(passes[1].uniforms.MaxRadius).toBe(30);
		expect(passes[4].uniforms.MaxRadius).toBe(30.1);
		expect(passes[5].inputs).toMatchObject({
			blurTexture1: 3,
			blurTexture2: 5,
			inputTexture: 0,
		});
		expect(passes[6].inputs).toEqual({ original: 0, rendered: 6 });
	});
	it("computes distinct horizontal and vertical color radii and Gaussian denominators", () => {
		const { clock, passes } = blueFlashGraph({
			...inputs,
			width: 100,
			height: 55,
		});
		expect(passes[0]).toMatchObject({ width: 100, height: 55 });
		const data = clock({ seconds: 1.5 });
		expect(data).toHaveLength(16);
		expect(data[0]).toBeCloseTo(2.6, 3);
		expect(data[1]).toBeCloseTo(0.5, 3);
		expect(data.slice(2, 4)).toEqual([2, 3]);
		for (const [axis, scale] of [1.17, 1.12].entries()) {
			for (const [channel, factor] of [1.01, 1.2, 1.41].entries()) {
				const index = 4 + axis * 6 + channel;
				const radius = 10 * scale * factor;
				expect(data[index]).toBeCloseTo(radius, 4);
				expect(data[index + 3]).toBeCloseTo(2 * (radius / 2.4) ** 2, 4);
			}
		}
	});
	it("freezes on zero speed, loops on speed changes and preserves the gain threshold", () => {
		const frozen = blueFlashGraph({ ...inputs, values: [0, 0, 0, 0] }).clock;
		const first = frozen({ seconds: 0 });
		expect(first).toEqual(frozen({ seconds: 1234.2 }));
		expect(first.every(Number.isFinite)).toBe(true);
		expect(first.slice(2)).toEqual(Array(14).fill(0));
		const fast = blueFlashGraph({
			...inputs,
			values: [0.4, 1, 0.5, 0.25],
		}).clock;
		expect(fast({ seconds: 1.5 })).toEqual(fast({ seconds: 0 }));
		const mid = fast({ seconds: 0.75 });
		expect(mid[0]).toBeCloseTo(1.6, 3);
		expect(mid.slice(2, 4)).toEqual([1, 1.5]);
	});
	it("fails on missing keys, missing passes and out-of-range controls", () => {
		expect(() => blueFlashGraph({ ...inputs, animation: null })).toThrow(
			/animation/
		);
		expect(() => blueFlashGraph({ ...inputs, shaders: [] })).toThrow(/stages/);
		expect(() => blueFlashGraph({ ...inputs, values: [1.1] })).toThrow(
			RangeError
		);
	});
});
