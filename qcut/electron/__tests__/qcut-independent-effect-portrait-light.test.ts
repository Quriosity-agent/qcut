import { describe, expect, it } from "vitest";
import { portraitLightGraph } from "../qcut-independent-effect/portrait-light.js";
import { PORTRAIT_LIGHTS } from "../qcut-independent-effect/portrait-light-presets.js";

const profile = PORTRAIT_LIGHTS[0];
const inputs = {
	profile,
	width: 1080,
	height: 1920,
	values: [],
	shaders: profile.shaders.map(() =>
		Buffer.from(
			"varying vec2 v_ScreenSize; varying vec2 particleUV; void main(){ gl_FragColor=vec4(1.); }"
		)
	),
};
describe("portrait light", () => {
	it("keeps the contour for the vertical pass and restores the source after glow", () => {
		const { passes, indices } = portraitLightGraph(inputs);
		expect(passes).toHaveLength(6);
		for (const pass of passes.slice(0, 4))
			expect(pass).toMatchObject({ width: 162, height: 288 });
		expect(passes[0]).toMatchObject({
			inputs: { maskTex: -1 },
			uniforms: { range: 1.2 },
		});
		expect(passes[2].inputs).toEqual({
			inputImageTexture: 2,
			inputImageTexture1: 1,
		});
		expect(passes[4]).toMatchObject({
			inputs: {
				inputImageTexture: 4,
				inputImageTexture2: 3,
				inputImageTexture1: 0,
				_MainTex: -2,
			},
			uniforms: { malpha: 1 },
		});
		expect(passes[4].source).toContain("vUv.yx");
		expect(passes[5].inputs).toEqual({ u_InputTex: 0, u_OutputTex: 5 });
		expect(
			[0, 0.124, 0.125, 9.87, 9.875].map(
				(seconds) => indices({ seconds }).streams[0]
			)
		).toEqual([0, 0, 1, 78, 0]);
	});
	it("binds softness and opacity separately on landscape frames", () => {
		const { passes } = portraitLightGraph({
			...inputs,
			width: 1920,
			height: 1080,
			values: [1, 0],
		});
		expect(passes[0].uniforms.range).toBe(4.8);
		expect(passes[4].uniforms.malpha).toBe(0);
		expect(passes[4].source).not.toContain("vUv.yx");
		expect(passes[4].source).toContain("vec2(1920.,1080.)");
	});
	it("rejects invalid controls, geometry and incomplete programs", () => {
		for (const overrides of [
			{ width: 0 },
			{ height: 0.3 },
			{ shaders: [] },
			{ values: [-1] },
			{ values: [Number.NaN] },
			{ values: [0, 1.1] },
		])
			expect(() => portraitLightGraph({ ...inputs, ...overrides })).toThrow(
				RangeError
			);
	});
});
