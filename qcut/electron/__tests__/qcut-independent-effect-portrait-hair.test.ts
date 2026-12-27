// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyPortraitAlpha } from "../qcut-independent-effect/portrait-alpha.js";
import {
	hairLayout,
	orientHairLut,
	portraitHairGraph,
} from "../qcut-independent-effect/portrait-hair.js";
import { PORTRAIT_HAIR } from "../qcut-independent-effect/portrait-hair-presets.js";
import {
	matteOptions,
	requiresBodyCamera,
	usesPortraitLandmarks,
} from "../qcut-independent-effect/vision-capture.js";

const [profile] = PORTRAIT_HAIR;
const canvas = { width: 480, height: 640 };
const strip = { width: 8, height: 4 };
const script = Buffer.from(`local ae_attribute={
 ['LumiAnimSeqFace_31-effect0']={
 pivot=Amaz.Vector2f(0.5,0.25),position=Amaz.Vector2f(0.625,0.5),scale=4,entityRotateType=1,maxFaceNum=1,
 },
 ['LumiSkinFilter_36-effect0']={skinFilterIntensity=0.75},
 ['LumiSurfaceBlur_36-effect2']={radius=1, blurIntensity=10},
}`);
const blank = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
const frame = { time: 0, seconds: 0, duration: 3 };
const options = {
	...canvas,
	profile,
	values: [],
	script,
	shaders: [blank, blank, blank],
};
describe("roll-following portrait hair", () => {
	it("selects the full face camera and both portrait and skin streams", () => {
		expect(profile.requiresSkin).toBe(true);
		expect(profile.requiresMatte).toBe(true);
		expect(matteOptions({ profile })).toMatchObject({
			backend: "portrait-effect",
			short: 360,
		});
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(usesPortraitLandmarks({ profile })).toBe(false);
	});
	it("scales about the texture pivot, including the two size multipliers", () => {
		const layout = hairLayout({ script, strip, values: [] });
		expect(layout.placement).toEqual({
			space: "roll",
			scale: [4, 4],
			offset: [1, 0.75, 1],
		});
		expect(layout.skin).toBe(0.75);
		expect(layout.intensity).toBeCloseTo(10 / 255);
		const control = hairLayout({ script, strip, values: [2 / 7, 0.5, 0.5] });
		expect(control).toEqual(layout);
		const low = hairLayout({ script, strip, values: [0, 0, 0] });
		expect(low.placement.scale[0]).toBeCloseTo(2.56);
		expect(low.placement.offset[0]).toBe(-4);
		const high = hairLayout({ script, strip, values: [1, 1, 1] });
		expect(high.placement.scale).toEqual([9, 9]);
		expect(high.placement.offset).toEqual([6, -2, 1]);
	});
	it("prepares rows of the color lookup independently from the transparent artwork", () => {
		const table = Buffer.alloc(512 * 512 * 4);
		const hair = Buffer.from([
			210, 40, 90, 0, 255, 127, 63, 255, 150, 80, 16, 128,
		]);
		table.fill(37, 0, 512 * 4);
		table.fill(61, table.length - 512 * 4);
		applyPortraitAlpha({ profile, pixels: [table, hair] });
		expect(table[0]).toBe(61);
		expect(table.at(-1)).toBe(37);
		expect(hair).toEqual(
			Buffer.from([0, 0, 0, 0, 255, 127, 63, 255, 75, 40, 8, 128])
		);
		expect(() =>
			orientHairLut({ pixels: Buffer.alloc(4), image: strip })
		).toThrow(RangeError);
	});
	it("retains skin grading when losing face tracking but clears the sticker projection", () => {
		let visible = true;
		const graph = portraitHairGraph({
			...options,
			readFace: () =>
				visible
					? { points: [], camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -40] }
					: null,
		});
		expect(graph.passes[0].inputs).toMatchObject({
			u_maskTex: -2,
			u_skinLut: -3,
		});
		expect(graph.passes[1].inputs).toMatchObject({ u_mask: -1, u_albedo: 1 });
		expect(graph.passes[2].inputs).toEqual({ u_inputTexture: 2 });
		expect(graph.passes.at(-1)?.inputs).toMatchObject({ art: -4 });
		expect(graph.passes.at(-1)?.source).toContain(
			"roundEven(plate*plate.a*255.)"
		);
		const tail = () => graph.timing(frame).subarray(-36);
		graph.update();
		const present = tail();
		expect(present).not.toEqual(Buffer.alloc(36));
		visible = false;
		graph.update();
		expect(tail()).toEqual(Buffer.alloc(36));
		visible = true;
		graph.update();
		expect(tail()).toEqual(present);
	});
	it("rejects incomplete assets, invalid geometry and adjustments", () => {
		expect(() =>
			portraitHairGraph({ ...options, readFace: () => null, shaders: [] })
		).toThrow("inputs");
		expect(() => portraitHairGraph(options)).toThrow("inputs");
		for (const value of [-1, NaN, Infinity, 1.01])
			expect(() => hairLayout({ script, strip, values: [value] })).toThrow(
				RangeError
			);
		expect(() =>
			hairLayout({ script, strip: { ...strip, width: NaN }, values: [] })
		).toThrow(RangeError);
		expect(() =>
			hairLayout({
				script: Buffer.from(script.toString().replace("scale=4", "scale=0")),
				strip,
				values: [],
			})
		).toThrow(RangeError);
		expect(() =>
			hairLayout({
				script: Buffer.from("local ae_attribute={}"),
				strip,
				values: [],
			})
		).toThrow();
	});
});
