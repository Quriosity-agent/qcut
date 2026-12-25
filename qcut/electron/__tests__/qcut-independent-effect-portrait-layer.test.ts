// @vitest-environment node
import { describe, expect, it } from "vitest";
import { portraitLayerGraph } from "../qcut-independent-effect/portrait-layer.js";
import { PORTRAIT_LAYERS } from "../qcut-independent-effect/portrait-layer-presets.js";

const [flash, gold, toon, spin, lateral, rock] = PORTRAIT_LAYERS;
function graph({
	profile,
	values = [],
	width = 480,
	height = 640,
}: {
	profile: (typeof PORTRAIT_LAYERS)[number];
	values?: number[];
	width?: number;
	height?: number;
}) {
	return portraitLayerGraph({
		profile,
		width,
		height,
		values,
		shaders: profile.shaders.map((_, i) =>
			Buffer.from(
				`varying vec2 sucaiUV; uniform int blendMode; void main(){float tag=${i}.0;}`
			)
		),
	});
}
describe("layered portrait effects", () => {
	it("seeks the foreground and background at their separately authored rates", () => {
		const g = graph({ profile: gold });
		expect(g.indices({ seconds: 0.5 })).toEqual([8, 8, 16, 16]);
		expect(g.indices({ seconds: 1.5 })).toEqual([26, 26, 49, 49]);
		expect(g.indices({ seconds: 0 })).toEqual([0, 0, 0, 0]);
		expect(g.passes.map((p) => p.inputs._MainTex)).toEqual([-5, -6, -7, -8]);
	});
	it("modulates gold flakes independently from the flash layer", () => {
		const g = graph({ profile: gold, values: [0, 0.4, 0.6, 0.75] });
		expect(g.passes[0].uniforms).toMatchObject({
			luminance: Math.fround(0.6),
			alphaFactor: 1,
		});
		expect(g.passes[2].uniforms).toMatchObject({ op: 0, filterHow: 0.75 });
		expect(g.passes[3].uniforms.op).toBe(0);
	});
	it("pins flash blend mode and both offsets, including at speed zero", () => {
		const g = graph({ profile: flash, values: [0, 1, 0.5] });
		expect(g.indices({ seconds: 1 })).toEqual([8, 8]);
		expect(g.passes[0].source).toContain("#define blendMode 17");
		for (const pass of g.passes) expect(pass.uniforms.offset).toBeCloseTo(0.05);
	});
	it("orders the two surface and two Gaussian axes before toon outlines", () => {
		const g = graph({ profile: toon });
		expect(g.passes.map((p) => p.source.match(/tag=(\d+)/)?.[1])).toEqual([
			"2",
			"0",
			"3",
			"4",
			"5",
			"1",
		]);
		expect(g.passes[5].inputs).toMatchObject({
			mattingTex: -1,
			inputImageTexture: 5,
			oriImgTex: 0,
		});
	});
	it("moves the matte and resets the wrapped phase on seeks", () => {
		const g = graph({ profile: lateral });
		const read = ({ seconds }: { seconds: number }) =>
			g.timing({ seconds, duration: 5, time: seconds }).readFloatLE(3 * 32);
		expect(read({ seconds: 0.25 })).toBeCloseTo(0.3125);
		expect(read({ seconds: 2 })).toBeCloseTo(0.5);
		expect(read({ seconds: 0 })).toBe(0);
		expect(g.passes[1].uniforms).toMatchObject({ GlowRange: 4 });
	});
	it("scales the sharpening surface to the long edge and clocks all three oscillators", () => {
		const g = graph({ profile: rock });
		expect(g.passes[0]).toMatchObject({ width: 720, height: 960 });
		const packet = g.timing({ seconds: 0.25, time: 0.25, duration: 2 });
		expect(packet.readFloatLE(64)).toBeCloseTo(0.275 / 6000, 7);
		expect(packet.readFloatLE(96)).toBeCloseTo(0.06875);
		expect(packet.readFloatLE(128)).toBeCloseTo(0.1375);
	});
	it("retains the person in the rotation pass and rejects malformed controls", () => {
		const g = graph({ profile: spin });
		expect(g.passes[0].inputs.bgMaskTexture).toBe(-1);
		expect(g.passes[0].uniforms._Angle).toBeCloseTo(-1.256);
		expect(() => graph({ profile: spin, values: [-1] })).toThrow();
		expect(() => graph({ profile: spin, width: 0 })).toThrow();
	});
});
