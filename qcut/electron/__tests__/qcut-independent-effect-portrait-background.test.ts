// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PORTRAIT_BACKGROUNDS } from "../qcut-independent-effect/portrait-background-presets.js";
import { portraitLumiGraph } from "../qcut-independent-effect/portrait-lumi.js";

const profile = PORTRAIT_BACKGROUNDS[0];
const formats = [
	["1_1", 180, 180, 0],
	["9_16", 90, 160, 1],
	["16_9", 160, 90, 0],
	["5.8", 90, 195, 1],
	["2_1", 180, 90, 2],
	["2.35_1", 282, 120, 2],
	["3_4", 120, 160, 0],
	["4_3", 160, 120, 0],
	["1.85_1", 185, 100, 0],
] as const;

const layout = formats
	.map(
		([name]) => `
 ['specify_${name}']=true,['position_${name}']=Amaz.Vector2f(.5,.5),
 ['pivot_${name}']=Amaz.Vector2f(.5,.5),['cropType_${name}']=1,
 ['edgeType_${name}']=0,['opacity_${name}']=1,['scale_${name}']=1,
 ['rotation_${name}']=0`
	)
	.join(",");

const script =
	Buffer.from(`local ae_attribute={['LumiAnimSeqLoadAndCrop_1915-effect0']={${layout}}}
local ae_keyframes={
['LumiAnimSeqLoadAndCrop_1915-effect0#seqTime#number']={{{.166666667,.166666667,.833333333,.833333333},{0,3},{{0},{3}},{6417},{1}}},
['LumiLayer_1915-trs-blend#opacity#number']={{{.166666667,.166666667,.833333333,.833333333},{0,.4},{{0},{100}}}}
}`);

function graph({
	width,
	height,
	rate = profile.defaultValue,
	frameRate = 4,
}: {
	width: number;
	height: number;
	rate?: number;
	frameRate?: number;
}) {
	return portraitLumiGraph({
		profile,
		width,
		height,
		values: [rate, 0.5, 0.5],
		script,
		frameRate,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 v_uv;void main(){}")
		),
	});
}

describe("aspect-dependent portrait backgrounds", () => {
	it.each(formats)("loads one video for %s", (_name, width, height, slot) => {
		const g = graph({ width, height });
		expect("activeClips" in g && g.activeClips).toEqual([profile.clips[slot]]);
		expect(g.indices({ seconds: 0 })).toEqual({ clips: [0], streams: [] });
		expect(g.passes.some((p) => Object.values(p.inputs).includes(-2))).toBe(
			true
		);
		expect(
			g.passes.some((p) => Object.values(p.inputs).some((n) => n < -2))
		).toBe(false);
	});
	it("primes the full-length plate once even across direct seeks", () => {
		const g = graph({ width: 160, height: 90 });
		const frames = [13, 1, 12, 14, 15, 23, 25, 26, 27, 37, 0];
		expect(frames.map((i) => g.indices({ seconds: i / 4 }).clips[0])).toEqual([
			6, 5, 73, 12, 19, 69, 6, 12, 19, 6, 0,
		]);
	});
	it.each([
		[90, 160],
		[282, 120],
	])("holds and restarts shorter clips at %ix%i", (width, height) => {
		const g = graph({ width, height });
		expect(
			[1, 9, 10, 11, 12, 13, 21, 22, 23, 25].map(
				(i) => g.indices({ seconds: i / 4 }).clips[0]
			)
		).toEqual([7, 67, 73, 73, 73, 7, 67, 73, 73, 7]);
	});
	it("applies speed before evaluating the loop and the decoder offset", () => {
		const g = graph({ width: 160, height: 90, rate: 1, frameRate: 8 });
		expect(
			[1, 13, 25].map((i) => g.indices({ seconds: i / 8 }).clips[0])
		).toEqual([5, 6, 6]);
	});
});
