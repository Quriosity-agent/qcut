// @vitest-environment node
import { describe, expect, it } from "vitest";
import { portraitCutout } from "../qcut-independent-effect/portrait-cutout.js";
import {
	breakoutGraph,
	breakoutTracks,
} from "../qcut-independent-effect/portrait-breakout.js";
import {
	trailGraph,
	trailSettings,
} from "../qcut-independent-effect/portrait-trails.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
const fragment = Buffer.from("void main(){gl_FragData[0]=vec4(1.);}");
const options = {
	width: 480,
	height: 640,
	frameRate: 24,
	shaders: [fragment, fragment],
	values: [],
};
const script = Buffer.from(`local ae_keyframes = {
 ["LumiLayer_90503-trs#scale#vector"]={{{0,0,1,1},{1,2},{{100,100},{109,109}}}},
 ["LumiLayer_90501-trs-blend#opacity#number"]={{{0,0,1,1},{1,2},{{0},{100}}}}
}`);

describe("layered portrait cutouts", () => {
	it("keeps coverage in the selected channel without reading an extra texture", () => {
		const graph = layerGraph(options);
		portraitCutout({
			...options,
			graph,
			bytes: fragment,
			input: 0,
			threshold: 0.734,
			feather: 0,
			maskAlpha: true,
		});
		expect(graph.passes[0]).toMatchObject({
			inputs: { u_mask: -1, u_albedo: 0, u_contour: 0 },
			uniforms: {
				u_maskAlpha: 1,
				u_outputType: 1,
				u_threshold: 0.734,
				u_feather: 0,
			},
		});
	});
	it("aligns the foreground with the plate and holds the final layout", () => {
		const tracks = breakoutTracks({ script, values: [1] });
		const start = { seconds: 0, time: 0, duration: 4 };
		const middle = { seconds: 0.75, time: 0.75, duration: 4 };
		expect(tracks.foreground(start).opacity).toBeCloseTo(0, 2);
		expect(tracks.background(middle).scale).toEqual(
			tracks.foreground(middle).scale
		);
		expect(tracks.foreground(middle).opacity).toBeCloseTo(0.5, 2);
		expect(tracks.foreground({ seconds: 3.1, time: 3.1, duration: 5 })).toEqual(
			{
				scale: 1.09,
				opacity: 1,
			}
		);
		const { passes } = breakoutGraph({ ...options, script });
		expect(passes[1].inputs).toEqual({ base: 1, frame: -2, bars: -3 });
		expect(passes[2].uniforms).toMatchObject({
			u_outputType: 0,
			u_maskAlpha: 0,
			u_threshold: 0.599,
		});
		expect(passes[3].inputs).toEqual({ base: 0, mask: 3 });
		expect(passes[4].inputs.background).toBe(2);
	});
	it("uses the original layer again over the scaled trails", () => {
		const { passes } = trailGraph(options);
		expect(passes[1].inputs).toEqual({ u_inputTexture: 1 });
		expect(passes[1].uniforms).toMatchObject({
			u_center: [0.75, 0.25],
			u_angle: -0.5,
			u_rotation: 1,
			u_count: 11,
			u_startAlpha: 1,
			u_scale: 1,
		});
		expect(passes[2].inputs).toMatchObject({ background: 0, foreground: 2 });
		expect(passes[3].inputs).toMatchObject({ background: 3, foreground: 1 });
	});
	it("matches the count floor, upper bound and signed offsets of the clone material", () => {
		expect(trailSettings({ values: [0, 0, 0, 0, 0] })).toMatchObject({
			u_count: 10,
			u_startAlpha: 0,
			u_scale: 0,
			u_center: [0.5, 0.5],
		});
		expect(trailSettings({ values: [1, 1, 1, 1, 1] })).toMatchObject({
			u_count: 19,
			u_rotation: 360,
			u_angle: -180,
			u_center: [1.75, -0.75],
			u_scale: 2,
		});
		expect(
			trailSettings({ values: [0.19, 0.37, 0.6, 0.73, 0.9] })
		).toMatchObject({
			u_angle: -131.4,
			u_count: 19,
			u_startAlpha: 0.38,
			u_center: [0.9625, -0.25],
		});
		for (const invalid of [-0.01, Infinity, NaN, 1.01])
			expect(() => trailSettings({ values: [invalid] })).toThrow(RangeError);
	});
});
