// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	imagingGraph,
	isImaging,
	type ImagingKind,
} from "../qcut-independent-effect/seek-imaging.js";
import { SEEK_IMAGING_PRESETS } from "../qcut-independent-effect/seek-imaging-presets.js";

const track = "{{{0,0,1,1},{0,21},{{0},{10}}}}";
const flash = Buffer.from(`local ae_attribute={
ADBE_Gaussian_Blur_2_0001_0_0=${track},
ADBE_Gaussian_Blur_2_0001_2_3=${track},
ADBE_Exposure2_0003_0_1=${track},
ADBE_Displacement_Map_0005_1_2=${track},
ADBE_Position_2_4={{{0,0,1,1},{0,21},{{100,540},{100,810}}}},
ADBE_Scale_2_5={{{0,0,1,1},{0,21},{{100},{150}}}}
}`);

const ripple = Buffer.from(`local ae_attribute={
ADBE_Gaussian_Blur_2_0001_0_0=${track},
S_DistortRGB_0050_0_1=${track},
ADBE_Turbulent_Displace_0002_0_0=${track},
ADBE_Scale_0_0=${track},
ADBE_Scale_0_1=${track},
CC_Lens_0002_0_0=${track},
ADBE_Optics_Compensation_0001_0_1=${track},
water_Size=${track}
}`);
const swirl = Buffer.from(`local ae_attribute={
ADBE_Position_0_0={{{0,0,1,1},{0,89},{{500,500},{530,600}}}},
ADBE_Rotate_Z_0_1=${track},
ADBE_Geometry2_0004_0_0=${track},
ADBE_Geometry2_0008_0_1=${track},
ADBE_Optics_Compensation_0001_0_2=${track},
ADBE_Scale_0_4=${track},
ADBE_Position_0_3=${track},
ADBE_Scale_0_5=${track},
ADBE_Opacity_0_2=${track},
BCC3Spiral_Blur_0806_0_1=${track}
}`);
const vector = "{{{0,0,1,1},{0,91},{{100,110},{130,140}}}}";
const spirit = Buffer.from(`local ae_attribute={
ADBE_Position_4_2=${vector},
ADBE_Position_0_0=${vector},
ADBE_Scale_0_0=${vector},
ADBE_Opacity_0_1=${track},
["ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0"]=${track},
["ADBE_IE_5a1ff1b7caffac514aaba44-0001_2_1"]=${track},
["ADBE_IE_92959d1fb849aa97f8ff858-0001_0_0"]=${track},
["ADBE_IE_92959d1fb849aa97f8ff858-0004_0_1"]=${track}
}`);
const pivot = "{{{0,0,1,1},{0,21},{{0,0},{1080,1920}}}}";
const corner = Buffer.from(`local ae_attribute={
ADBE_IE_c252dda59e6a41e66335bc0_0002_0_0=${pivot},
ADBE_IE_c252dda59e6a41e66335bc0_0003_0_1=${pivot},
ADBE_Geometry2_0002_0_2=${pivot},
ADBE_Geometry2_0003_0_3=${track},
ADBE_Geometry2_0007_0_4=${track},
ADBE_Optics_Compensation_0001_0_5=${track},
ADBE_Optics_Compensation_0001_0_6=${track},
ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_7=${track},
ADBE_IE_f27e10b94d011bf31c57ec1_0002_0_8=${track},
ADBE_Scale_0_9=${track}
}`);
const animations = {
	"corner-zoom": corner,
	"water-ripple": ripple,
	"water-swirl": swirl,
	"spirit-echo": spirit,
	"vertical-flash": flash,
	"guided-sharpen": undefined,
};
function graph({
	kind,
	values = [],
	width = 1920,
	height = 1080,
	animation,
	missing = false,
}: {
	kind: ImagingKind;
	values?: number[];
	width?: number;
	height?: number;
	animation?: Buffer;
	missing?: boolean;
}) {
	const preset = SEEK_IMAGING_PRESETS.find((p) => p.kind === kind);
	if (!preset) throw new Error("Missing preset");
	const shaders = [preset.fragment, ...preset.stages].map(() =>
		Buffer.from("uniform float u_Strength; varying vec2 texCoord;")
	);
	return imagingGraph({
		kind,
		width,
		height,
		values,
		animation,
		shaders: missing ? [] : shaders,
	});
}

describe("independent Seek imaging graphs", () => {
	it.each(
		SEEK_IMAGING_PRESETS
	)("wires pinned $name inputs in dependency order", ({ kind, textures }) => {
		expect(isImaging(kind)).toBe(true);
		const { passes } = graph({ kind, animation: animations[kind] });
		for (const [index, pass] of passes.entries()) {
			for (const slot of Object.values(pass.inputs)) {
				expect(Number.isInteger(slot)).toBe(true);
				expect(slot).toBeLessThanOrEqual(index);
				expect(slot).toBeGreaterThanOrEqual(-textures.length);
			}
		}
		expect(passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: passes.length - 1,
		});
	});
	it("pins opposite corners, compensates twice and applies a separable blur before stretching", () => {
		const { clock, passes } = graph({
			kind: "corner-zoom",
			animation: corner,
			values: [0, 0, 0, 0.25, 0.75],
		});
		expect(passes).toHaveLength(7);
		expect(passes[2]).toMatchObject({
			inputs: { u_Albedo: 2 },
			uniforms: { optical_center: [0.25, 0.25] },
		});
		expect(passes.slice(3, 5).map((p) => p.uniforms.u_Angle)).toEqual([0, 90]);
		const first = clock({ seconds: 0, duration: 2 });
		expect(first[0]).toBeCloseTo(0.8);
		expect(first[1]).toBeCloseTo(0.2);
		expect(first.slice(6, 10)).toEqual([
			expect.closeTo(1),
			expect.closeTo(1),
			0,
			0,
		]);
		expect(clock({ seconds: 1.4, duration: 2 })).toEqual(
			clock({ seconds: 1.4, duration: 2.8 })
		);
		expect(clock({ seconds: 1.4, duration: 6 })).not.toEqual(
			clock({ seconds: 1.4, duration: 2 })
		);
		expect(() => graph({ kind: "corner-zoom" })).toThrow();
	});
	it("reconstructs the two averaged coefficients at full size before sharpening", () => {
		const { passes } = graph({
			kind: "guided-sharpen",
			width: 1081,
			height: 1921,
			values: [1, 0.5, 0.25, 0.5, 0],
		});
		expect(passes).toHaveLength(19);
		for (const stage of passes.slice(1, 13))
			expect(stage).toMatchObject({ width: 540, height: 960 });
		for (const stage of passes.slice(13)) expect(stage.width).toBeUndefined();
		expect(passes[4].uniforms.Exponent).toBe(2);
		expect(passes[6].inputs).toEqual({ u_mean: 4, u_corr: 6 });
		expect(passes[7].uniforms.Epsilon).toBeCloseTo(0.01);
		expect(passes[15]).toMatchObject({
			inputs: { u_a: 14, u_b: 15, u_inputTexture: 0, u_yuv: 1 },
			uniforms: { Alpha: 5 },
		});
		expect(passes[17]).toMatchObject({
			inputs: { u_lut: -1, u_albedo: 17, u_inputTexture: 16 },
			uniforms: { SharpenIntensity: 2.5, Threshold: 0.1, LutIntensity: 0 },
		});
	});
	it("keeps the reduced targets nonempty on thin frames", () => {
		const { passes } = graph({ kind: "guided-sharpen", width: 1, height: 1 });
		expect(passes[1]).toMatchObject({ width: 1, height: 1 });
		expect(passes[7].uniforms.Epsilon).toBeCloseTo(0.0004, 6);
	});
	it("uses the second position component and clamps the flash at the last key", () => {
		const { passes, clock } = graph({
			kind: "vertical-flash",
			animation: flash,
			values: [0.5, 0.5, 1],
		});
		expect(passes).toHaveLength(5);
		expect(passes[0].uniforms.u_Angle).toBe(90);
		expect(passes[2].uniforms.u_Angle).toBe(0);
		expect(clock({ duration: 2, seconds: 1 })).toEqual([
			1.5, -0.25, 8.75, 10, 10, 5,
		]);
		expect(clock({ duration: 2, seconds: 5 })).toEqual(
			clock({ duration: 2, seconds: 1 })
		);
		expect(clock({ duration: 2, seconds: 0.5 })[2]).toBeCloseTo(4.375);
	});
	it("feeds the packed half-sized maps to separate distortion and blur chains", () => {
		const { passes } = graph({ kind: "water-ripple", animation: ripple });
		expect(passes).toHaveLength(17);
		expect(passes[7].inputs).toEqual({
			inputImageTexture: 1,
			blurImageTexture: 7,
		});
		expect(passes[8].inputs).toEqual({
			inputImageTexture: 8,
			blurImageTexture: 3,
		});
		expect(passes[12]).toMatchObject({ width: 960, height: 540 });
		expect(passes[15].inputs).toEqual({
			inputImageTexture: 12,
			blurImageTexture: 15,
			sdfInput: 13,
			filterTex: -1,
		});
	});
	it("uses the three-second floor, supports reverse playback and clamps at the end", () => {
		const { clock } = graph({ kind: "water-ripple", animation: ripple });
		const reverse = graph({
			kind: "water-ripple",
			animation: ripple,
			values: [1, 1, 1],
		});
		const midpoint = clock({ seconds: 1.5, duration: 2 });
		expect(midpoint).toHaveLength(12);
		expect(midpoint[6]).toBeCloseTo(35);
		expect(midpoint).toEqual(reverse.clock({ seconds: 1.5, duration: 6 }));
		expect(clock({ seconds: 0, duration: 2 })).toEqual(
			reverse.clock({ seconds: 4, duration: 6 })
		);
	});
	it("runs both swirl samplers from the same turbulent map and restores the full-size LUT pass", () => {
		const { passes, clock } = graph({
			kind: "water-swirl",
			animation: swirl,
			values: [0, 1, 1, 0, 1, 0],
		});
		expect(passes).toHaveLength(15);
		expect(passes[7]).toMatchObject({
			width: 960,
			height: 540,
			inputs: { filterTex: -4, twitchTex: 7 },
		});
		expect(passes[8].inputs).toEqual({
			inputImageTexture: 1,
			opticalTex: 8,
			twitchTex: 8,
		});
		expect(passes[12].uniforms).toMatchObject({
			adjust_size: 0.5,
			adjust_glitch: 0,
			adjust_distor: 2,
		});
		expect(passes[13]).toMatchObject({
			inputs: { myfilter: -3, mixResultTex: 9, inputImageTexture: 13 },
			uniforms: { filterHow: 0, adjust_blur: 1.5 },
		});
		expect(passes[13].width).toBeUndefined();
		expect(clock({ seconds: 0, duration: 4 })[3]).toBeCloseTo(0.3);
		expect(clock({ seconds: 1, duration: 4 })[3]).toBeCloseTo(0.65);
		expect(clock({ seconds: 2, duration: 4 })).toEqual(
			clock({ seconds: 3, duration: 4 })
		);
	});
	it("loops both echo transforms before fading the displacement and exposure", () => {
		const { passes, clock } = graph({ kind: "spirit-echo", animation: spirit });
		expect(passes).toHaveLength(5);
		expect(passes[0].uniforms).toMatchObject({
			vIntensity: 0.694,
			CurrScale: [1, 1],
		});
		expect(passes[1].uniforms).toMatchObject({
			vIntensity: 0.558,
			CurrOffset: [0, 0],
		});
		expect(passes[3].inputs).toEqual({ inputImageTexture: 3 });
		const start = clock({ seconds: 0, duration: 4 });
		expect(start).toEqual(clock({ seconds: 1, duration: 4 }));
		expect(start[0]).not.toBe(start[2]);
		expect(start[4]).not.toBe(start[6]);
		expect(clock({ seconds: 4, duration: 4 }).slice(8)).toEqual([0, 0, -1, 0]);
	});
	it("rejects invalid dimensions, controls, stages and executable tracks", () => {
		const kind = "vertical-flash";
		expect(isImaging("other")).toBe(false);
		expect(() => graph({ kind, width: 0 })).toThrow(RangeError);
		expect(() => graph({ kind, values: [Number.NaN] })).toThrow(RangeError);
		expect(() => graph({ kind, missing: true })).toThrow(/stages/);
		expect(() => graph({ kind })).toThrow(/animation/);
		expect(() =>
			graph({ kind, animation: Buffer.from("local ae_attribute={k=print(1)}") })
		).toThrow(/literal/);
	});
});
