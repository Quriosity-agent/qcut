// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	ccdGraph,
	ccdStamp,
	ccdPlacement,
} from "../qcut-independent-effect/seek-ccd.js";
import { SEEK_CCD_PRESETS } from "../qcut-independent-effect/seek-ccd-presets.js";
const [profile] = SEEK_CCD_PRESETS;
function graph({
	values = [],
	count = profile.stages.length,
}: {
	values?: number[];
	count?: number;
} = {}) {
	const fragment = Buffer.from("void main(){}");
	const stamp = Buffer.from(
		"varying vec2 uv0;varying vec2 uv1;void main(void) { }"
	);
	return ccdGraph({
		width: 1920,
		height: 1080,
		values,
		data: {
			fragment,
			stages: profile.stages
				.slice(0, count)
				.map((_, i) => (i < 8 ? fragment : stamp)),
			textures: [],
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
		},
	});
}
describe("CCD", () => {
	it("uses the local calendar with the atlas's letter offsets and zero-based twelve-hour clock", () => {
		expect(ccdStamp({ now: new Date(2026, 11, 25, 0, 5) })).toEqual([
			0, 5, 10, 22, 25, 2026, 13, 14, 12,
		]);
		expect(ccdStamp({ now: new Date(2027, 0, 1, 12, 59) })).toEqual([
			0, 59, 25, 22, 1, 2027, 19, 10, 23,
		]);
		expect(ccdStamp({ now: new Date(2028, 1, 29, 23, 37) })).toEqual([
			11, 37, 25, 22, 29, 2028, 15, 14, 11,
		]);
	});
	it("projects the nearest two quads and moves both in camera space", () => {
		const ratio = 16 / 9;
		const [time, date] = ccdPlacement({ ratio });
		expect(time[0]).toBeCloseTo(-0.730708933, 6);
		expect(date[1]).toBeCloseTo(-0.822724152, 6);
		const [offset, calendar] = ccdPlacement({
			ratio,
			horizontal: 0.42,
			vertical: 0.48,
		});
		expect(offset[0]).toBeCloseTo(-0.356585956, 6);
		expect(calendar[1]).toBeCloseTo(-0.0329089642, 6);
		expect(offset[2]).toBe(time[2]);
		expect(ccdPlacement({ ratio: 0.56 })[0][1]).toBeCloseTo(-0.771974993, 6);
		expect(ccdPlacement({ ratio: 1.34 })[1][1]).toBeCloseTo(-0.84870491, 6);
	});
	it("retains per-axis startup blur until the intensity is set", () => {
		const { passes } = graph();
		expect(passes[0].uniforms.blurSize).toBe(3.9);
		expect(passes[1].uniforms.blurSize).toBe(3.3);
		expect(passes[4].uniforms).toMatchObject({
			radius: 3,
			T: 24,
			inputWidth: 720,
			inputHeight: 1280,
		});
		expect(passes[5].uniforms.u_Alpha).toBe(2.9);
		expect(passes[6].uniforms.uniAlpha).toBe(1);
	});
	it("keeps zero, full and mixed controls distinct", () => {
		const zero = graph({ values: [0, 0, 0, 0, 0] }).passes;
		expect(zero[0].uniforms.blurSize).toBe(0);
		expect(zero[4].uniforms).toMatchObject({ radius: 0.001, T: 0.001 });
		expect(zero[7].uniforms.uniAlpha).toBe(0);
		expect(zero[10].uniforms.unialpha).toBe(0);
		const full = graph({ values: [1, 1, 1, 1, 1] }).passes;
		expect(full[3].uniforms).toMatchObject({ blurStep1: 2.1, sharpness: 2.4 });
		expect(full[4].uniforms.radius).toBeCloseTo(8);
		expect(full[6].uniforms.uniAlpha).toBe(1.5);
		const mixed = graph({ values: [0.72, 0.34, 0.64, 0.42, 0.48] }).passes;
		expect(mixed[4].uniforms.radius).toBeCloseTo(5.76028);
		expect(mixed[4].uniforms.T).toBeCloseTo(18.00028);
		expect(mixed[6].uniforms.uniAlpha).toBeCloseTo(0.51);
		expect(mixed[10].uniforms.unialpha).toBe(0.64);
	});
	it("uses one alphabet atlas after the corner labels and composites over the original", () => {
		const { passes, timing } = graph();
		expect(profile.textures[6]).toMatchObject({
			name: "alphabet.png",
			width: 1000,
			height: 400,
		});
		expect(passes[9].inputs).toEqual({
			inputImageTexture: 9,
			blendTexture: -7,
		});
		expect(passes[10].inputs).toEqual({
			inputImageTexture: 10,
			blendTexture: -7,
		});
		expect(passes[11].inputs).toEqual({ original: 0, rendered: 11 });
		expect(passes[9].source).toContain("bounds.zw");
		expect(timing({ time: 0, seconds: 0, duration: 1 })).toHaveLength(12 * 32);
		expect(() => graph({ count: 9 })).toThrow(/Invalid CCD/);
	});
});
