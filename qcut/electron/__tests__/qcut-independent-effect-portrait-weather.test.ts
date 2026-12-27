// @vitest-environment node
import { describe, it, expect } from "vitest";
import { portraitLumiGraph } from "../qcut-independent-effect/portrait-lumi.js";
import { PORTRAIT_WEATHER } from "../qcut-independent-effect/portrait-weather-presets.js";
import { collageGraph } from "../qcut-independent-effect/portrait-collage.js";
import { PORTRAIT_COLLAGES } from "../qcut-independent-effect/portrait-collage-presets.js";
import { shakeOffsets } from "../qcut-independent-effect/layer-shake-blur.js";

const [lightning, clouds] = PORTRAIT_WEATHER;
const size = { width: 480, height: 640 };
const layout = [68, 69, 208, 212]
	.map(
		(id) => `['LumiAnimSeqLoadAndCrop_${id}-effect0']={
specify_1_1=true,position_1_1=Amaz.Vector2f(.5,.5),pivot_1_1=Amaz.Vector2f(.5,.5),
cropType_1_1=1,edgeType_1_1=0,opacity_1_1=1,scale_1_1=1,rotation_1_1=0}`
	)
	.join(",");
const script = Buffer.from(`local ae_attribute={${layout}}
local ae_keyframes={
['LumiSShake_83-effect1#ampRatio#number']={{{.166666667,.166666667,.833333333,.833333333},{1.466667,1.6},{{0},{.2}},{6417},{1}}},
['LumiLayer_83-trs-blend#opacity#number']={{{.1,.1,.9,.9},{0,3},{{100},{100}}}},
['LumiExposure_136-effect0#exposure#number']={{{.1,.1,.9,.9},{0,3},{{0},{1}}}},
['LumiSShake_33-effect4#ampRatio#number']={{{.1,.1,.9,.9},{0,3},{{.5},{.5}}}},
['LumiSShake_33-effect4#frqRatio#number']={{{.1,.1,.9,.9},{0,3},{{3},{3}}}},
['LumiAnimSeqLoadAndCrop_30-effect0#position_1_1#vector']={{{.1,.1,.9,.9},{0,3},{{.5,.5},{.75,.75}}}}
}`);
function material() {
	return Buffer.from("varying vec2 v_uv;void main(){}");
}
function weather({
	profile,
	values = [],
}: {
	profile: (typeof PORTRAIT_WEATHER)[number];
	values?: number[];
}) {
	return portraitLumiGraph({
		...size,
		profile,
		script,
		frameRate: 24,
		values,
		shaders: profile.shaders.map(material),
	});
}

describe("layered weather and spirit portraits", () => {
	it("seeks both plates using the first presentation of each loop", () => {
		const graph = weather({ profile: clouds });
		for (const [frame, expected] of [
			[96, 0],
			[0, 0],
			[24, 29],
			[120, 30],
			[240, 60],
			[726, 67],
			[822, 68],
			[3194, 32],
			[3290, 33],
			[24, 29],
		]) {
			expect(graph.indices({ seconds: frame / 24 }).clips).toEqual([
				expected,
				expected,
			]);
		}
		const fast = weather({ profile: clouds, values: [1] });
		expect(fast.indices({ seconds: 2 }).clips).toEqual([0, 0]);
		expect(fast.indices({ seconds: 2.5 }).clips).toEqual([30, 30]);
	});
	it("fades both cloud decks at the end of the clip, independently of the loop", () => {
		const graph = weather({ profile: clouds });
		const opacity = ({
			seconds,
			duration,
		}: {
			seconds: number;
			duration: number;
		}) => {
			const data = graph.timing({ seconds, duration, time: seconds });
			return [data.readFloatLE(5 * 32), data.readFloatLE(11 * 32)];
		};
		expect(opacity({ seconds: 3.875, duration: 8 })).toEqual([1, 1]);
		expect(opacity({ seconds: 3.875, duration: 4 })).toEqual([0.5, 0.5]);
		expect(opacity({ seconds: 1.9375, duration: 2 })).toEqual([0.5, 0.5]);
		expect(opacity({ seconds: 8, duration: 8 })).toEqual([0, 0]);
	});
	it("keeps missing color distinct from an explicit zero", () => {
		const unset = weather({ profile: clouds });
		const zero = weather({ profile: clouds, values: [1 / 3, 0, 0, 0, 0] });
		expect(unset.passes[4].uniforms.u_intensity).toBe(2);
		expect(zero.passes[4].uniforms.u_intensity).toBe(1);
	});
	it("samples the shutter either side of the host timestamp", () => {
		const graph = weather({ profile: lightning });
		const data = graph.timing({ seconds: 1.5, duration: 3, time: 1.5 });
		const reference = [
			3.486633, 3.017517, -0.412537, -0.120667, -4.256409, 0.583679,
		];
		for (const [i, expected] of reference.entries())
			expect(data.readFloatLE(5 * 32 + i * 4)).toBeCloseTo(expected, 4);
		expect(
			shakeOffsets({ ...size, seconds: 1.7, frequency: 28.6, amplitude: 0 })
		).toEqual([0, 0, 0, 0, 0, 0]);
	});
	it("uses a single unblurred shift and the portrait variant of the spirit package", () => {
		const profile = PORTRAIT_COLLAGES.find((p) => p.layout === "spirit");
		if (!profile) throw new Error("missing portrait spirit");
		expect(profile.effectId).toBe("7660193668602678553");
		const options = {
			...size,
			script,
			profile,
			shaders: profile.shaders.map(material),
		};
		const graph = collageGraph(options);
		const data = graph.timing({ seconds: 1.5, duration: 3, time: 1.5 });
		expect(data.readFloatLE(4 * 32)).toBeCloseTo(-0.0394635, 6);
		expect(data.readFloatLE(4 * 32 + 4)).toBeCloseTo(0.00393489, 6);
		expect(() => collageGraph({ ...options, values: [Number.NaN] })).toThrow(
			RangeError
		);
	});
});
