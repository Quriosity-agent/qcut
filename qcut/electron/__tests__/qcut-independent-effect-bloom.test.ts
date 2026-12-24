// @vitest-environment node
import { expect, it } from "vitest";
import { channelWeights } from "../qcut-independent-effect/layer-kinetic-glow.js";
import { softLensGraph } from "../qcut-independent-effect/seek-bloom.js";

const materials = Array.from({ length: 8 }, () =>
	Buffer.from("void main(){gl_FragColor=vec4(0.);}")
);
it("keeps the two glow radii, color lookups and packed pairs separate", () => {
	const { passes } = softLensGraph({
		width: 320,
		height: 180,
		values: [0.72, 0.34, 0.64, 0.42, 0.48],
		materials,
	});
	expect(passes).toHaveLength(18);
	expect(passes[2]).toMatchObject({
		width: 360,
		height: 202,
		uniforms: { threshold: 0.49 },
	});
	expect(passes[7].inputs).toMatchObject({
		inputTexture: 2,
		GlowColorPattern: -5,
		blurTexture1: 5,
		blurTexture2: 7,
	});
	expect(passes[9]).toMatchObject({
		width: 360,
		height: 202,
		uniforms: { threshold: 0.34 },
	});
	expect(passes[14].inputs).toMatchObject({
		inputTexture: 9,
		GlowColorPattern: -6,
		blurTexture1: 12,
		blurTexture2: 14,
	});
	expect(passes[14].uniforms.GlowColor).toBe(0.42);
	expect(passes[0].uniforms.u_intensity).toBe(1);
	expect(passes[15].uniforms.u_intensity).toBe(0.48);
	expect(passes[10].uniforms.ColorRadius).toEqual(
		[59.4432, 55.296, 0.9216].map(Math.fround)
	);
});
it("preserves the vertical extent and the static halo with all sliders at zero", () => {
	const g = softLensGraph({
		width: 1080,
		height: 1920,
		values: [0, 0, 0, 0, 0],
		materials,
	});
	expect(g.passes[4].height).toBe(640);
	expect(g.passes[4].uniforms.ColorRadius).toEqual(
		[111.6, 133.92, 156.24].map(Math.fround)
	);
	expect(g.passes[10].uniforms.ColorRadius).toEqual([0, 0, 0]);
	const clock = g.timing({ seconds: 9, time: 0, duration: 10 });
	expect(clock.readFloatLE(7 * 32)).toBeCloseTo(0.4);
	expect(clock.readFloatLE(14 * 32)).toBe(0);
});
it("rounds the RGB sigmas independently at the float division", () => {
	const { radii, sigma } = channelWeights({ radius: 111.6 });
	expect(sigma.map(Math.fround)).toEqual(
		[4324.49951, 6227.27881, 8476.01953].map(Math.fround)
	);
	expect(radii).toHaveLength(3);
});
