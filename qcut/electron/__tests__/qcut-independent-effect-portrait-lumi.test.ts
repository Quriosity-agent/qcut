// @vitest-environment node
import { describe, expect, it } from "vitest";
import { updatePortraitMask } from "../qcut-independent-effect/portrait-cutout.js";
import { portraitLumiGraph } from "../qcut-independent-effect/portrait-lumi.js";
import { PORTRAIT_LUMI } from "../qcut-independent-effect/portrait-lumi-presets.js";

const [calligraphy, spotlight, curtains, fire, wishes, roses, grunge] =
	PORTRAIT_LUMI;
const cropIds = [
	441, 439, 415, 75, 222, 218, 102, 290, 279, 283, 319, 220, 214, 130,
];
const layout = cropIds
	.map(
		(id) => `['LumiAnimSeqLoadAndCrop_${id}-effect0']={
 specify_1_1=true,position_1_1=Amaz.Vector2f(.5,.5),pivot_1_1=Amaz.Vector2f(.5,.5),
 cropType_1_1=1,edgeType_1_1=0,opacity_1_1=1,scale_1_1=1,rotation_1_1=0,
 specify_16_9=true,position_16_9=Amaz.Vector2f(.5,.875),pivot_16_9=Amaz.Vector2f(.25,.75),
 cropType_16_9=1,edgeType_16_9=0,opacity_16_9=1,scale_16_9=1,rotation_16_9=0
}`
	)
	.join(",");
const script = Buffer.from(`local ae_attribute={${layout}}
local ae_keyframes={
['LumiChromaticAberration_133-effect0#offsetX#number']={{{.1,.1,.9,.9},{0,3},{{.14},{-.14}}}},
['LumiChromaticAberration_133-effect0#offsetY#number']={{{.1,.1,.9,.9},{0,3},{{-.05},{.05}}}},
['LumiLayer_40-trs-blend#position#vector']={{{.1,.1,.9,.9},{0,3},{{540,540,0},{570,510,0}}}},
['LumiExposure_127-effect0#exposure#number']={{{.1,.1,.9,.9},{0,3},{{-4.5},{0}}}}
}`);
function graph({
	profile,
	values = [],
	width = 640,
	height = 640,
	animation = script,
}: {
	profile: (typeof PORTRAIT_LUMI)[number];
	values?: number[];
	width?: number;
	height?: number;
	animation?: Buffer;
}) {
	return portraitLumiGraph({
		profile,
		values,
		width,
		height,
		script: animation,
		frameRate: 4,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 v_uv;void main(){}")
		),
	});
}
describe("Lumi portrait layer playback", () => {
	it("seeks three aligned videos through the authored intro and short repeat", () => {
		const g = graph({ profile: calligraphy });
		expect(g.indices({ seconds: 0 }).clips).toEqual([89, 89, 89]);
		expect(g.indices({ seconds: 3 }).clips).toEqual([0, 0, 0]);
		expect(g.indices({ seconds: 6 }).clips).toEqual([90, 90, 90]);
		expect(g.indices({ seconds: 9 }).clips).toEqual([89, 89, 89]);
		expect(g.indices({ seconds: 3.5 }).clips).toEqual([15, 15, 15]);
		expect(
			g.passes
				.filter((p) => "u_seqTexture" in p.inputs)
				.map((p) => p.inputs.u_seqTexture)
		).toEqual([-3, -4, -2]);
	});
	it("re-primes when a 39-frame video wraps within the three-second composition", () => {
		const g = graph({ profile: spotlight, values: [1] });
		expect(g.indices({ seconds: 0.25 }).clips).toEqual([14]);
		expect(g.indices({ seconds: 1.5 }).clips).toEqual([0]);
		expect(g.indices({ seconds: 1.75 }).clips).toEqual([15]);
	});
	it("holds the final curtain keys until the clip ends", () => {
		const g = graph({ profile: curtains });
		expect(g.indices({ seconds: 0 }).clips).toEqual([0, 0]);
		expect(g.indices({ seconds: 0.75 }).clips).toEqual([22, 22]);
		expect(g.indices({ seconds: 2.5 }).clips).toEqual([74, 74]);
		expect(g.indices({ seconds: 3 }).clips).toEqual([88, 88]);
		expect(g.indices({ seconds: 12 }).clips).toEqual([88, 88]);
		expect(g.passes[0].inputs.u_mask).toBe(-1);
	});
	it("uses the authored aspect and single-frame startup crop for the fire", () => {
		const g = graph({
			profile: fire,
			width: 1920,
			height: 1080,
			values: [1, 0, 0, 0, 0.25],
		});
		expect(g.passes[1].uniforms.u_threshold).toBeCloseTo(0.199);
		expect(g.passes[2].uniforms.u_position).toEqual([0, 0.375]);
		expect(g.timing({ time: 0, seconds: 0, duration: 9 }).readFloatLE(0)).toBe(
			0
		);
		expect(
			g.timing({ time: 0.25, seconds: 0.25, duration: 9 }).readFloatLE(0)
		).toBe(0.25);
		expect(g.indices({ seconds: 0.25 }).streams).toEqual([8]);
		const square = graph({ profile: fire, values: [1, 0, 1, 0.75] });
		expect(square.passes[2].uniforms.u_position).toEqual([-0.5, 0.5]);
		expect(square.passes[2].uniforms.u_scale).toEqual([1.5, 1.5]);
	});
	it("clocks four independent strips and restores the subject in between", () => {
		const g = graph({ profile: wishes, width: 1920, height: 1080 });
		expect(g.indices({ seconds: 0.5 }).streams).toEqual([8, 8, 3, 3]);
		expect(g.indices({ seconds: 1 }).streams).toEqual([16, 16, 0, 0]);
		expect(g.passes[1].uniforms.u_pivot).toEqual([-0.25, 0.25]);
		expect(g.passes[5].inputs).toMatchObject({ background: 5, foreground: 1 });
	});
	it("uses the opening tile aspect while scaling both full-size rose layers", () => {
		const g = graph({ profile: roses, values: [1, 1, 0.25] });
		expect(g.indices({ seconds: 0.25 }).streams).toEqual([15, 15, 15]);
		expect(g.indices({ seconds: 1.5 }).streams).toEqual([0, 0, 0]);
		const long = graph({ profile: roses });
		expect(long.indices({ seconds: 62 / 24 }).streams).toEqual([77, 77, 77]);
		expect(long.indices({ seconds: 1718 / 24 }).streams).toEqual([78, 78, 78]);
		expect(g.passes[1].uniforms).toMatchObject({
			u_seqTexSize: [1, 2],
			u_scale: [1, 1],
			u_opacity: 0.25,
		});
		expect(g.passes[3].uniforms.u_scale).toEqual([1.5, 1.5]);
		expect(g.passes[6].uniforms.u_scale).toEqual([1.5, 1.5]);
		expect(g.passes[5].inputs).toMatchObject({ background: 5, foreground: 1 });
		expect(graph({ profile: roses }).passes[3].uniforms.u_scale).toEqual([
			1, 1,
		]);
	});
	it("preserves lightweight masks on loss without carrying stale coverage into other programs", () => {
		const expanded = new Uint32Array(2);
		const draw = ({
			data,
			retainOnEmpty = true,
		}: {
			data: number[];
			retainOnEmpty?: boolean;
		}) =>
			updatePortraitMask({
				bytes: Uint8Array.from(data),
				expanded,
				retainOnEmpty,
			});
		draw({ data: [0, 0] });
		expect(Array.from(expanded)).toEqual([0, 0]);
		draw({ data: [12, 255] });
		draw({ data: [0, 0] });
		expect(Array.from(expanded)).toEqual([0x0c0c0c0c, 0xffffffff]);
		draw({ data: [0, 15] });
		expect(Array.from(expanded)).toEqual([0, 0x0f0f0f0f]);
		draw({ data: [0, 0], retainOnEmpty: false });
		expect(Array.from(expanded)).toEqual([0, 0]);
		expect(() => draw({ data: [0] })).toThrow(/length/);
	});
	it("reads legacy packed footage through posterized luminance and animated channel offsets", () => {
		const g = graph({
			profile: grunge,
			animation: Buffer.from(
				script
					.toString()
					.replace(
						"LumiAnimSeqLoadAndCrop_130",
						"LumiAnimSeqLoadAndCropDeprecated_130"
					)
			),
		});
		expect(g.passes[0].uniforms.u_outputType).toBe(0);
		expect(g.passes[1].uniforms.u_edgeType).toBe(1);
		expect(g.passes[3].uniforms.u_num).toBe(2);
		expect(g.passes[4].inputs).toMatchObject({
			foreground: 0,
			background: 3,
			maskImage: 4,
		});
		expect(g.passes[5].inputs).toMatchObject({ u_inputTexture: 5 });
		expect(g.indices({ seconds: 0.5 }).clips).toEqual([11]);
		expect(g.indices({ seconds: 3 }).clips).toEqual([0]);
	});
	it("rejects malformed layouts, controls, and nonfinite timestamps", () => {
		expect(() =>
			graph({ profile: wishes, animation: Buffer.alloc(0) })
		).toThrow();
		expect(() => graph({ profile: fire, values: [1.1] })).toThrow(RangeError);
		expect(() =>
			graph({ profile: curtains }).indices({ seconds: Number.NaN })
		).toThrow(RangeError);
	});
});
