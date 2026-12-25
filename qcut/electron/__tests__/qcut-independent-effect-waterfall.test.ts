// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	waterfallPlan,
	waterfallTiming,
} from "../qcut-independent-effect/seek-waterfall.js";
import { SEEK_WATERFALL_PRESETS } from "../qcut-independent-effect/seek-waterfall-presets.js";

function plan({
	width = 320,
	height = 180,
	values = [],
}: {
	width?: number;
	height?: number;
	values?: number[];
} = {}) {
	const material = Buffer.from(
		"varying vec2 uv0; void main(){gl_FragData[0]=vec4(uv0,0.,1.);}"
	);
	return {
		width,
		frameRate: 24,
		height,
		values,
		data: {
			fragment: material,
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
			stages: Array<typeof material>(8).fill(material),
			textures: [],
		},
	};
}
function at({
	frame,
	duration = 80 / 24,
}: {
	frame: number;
	duration?: number;
}) {
	return { seconds: frame / 24, duration, time: 0 };
}
describe("waterfall curtain", () => {
	it("pins both video tracks and all nine distinct shaders", () => {
		const [preset] = SEEK_WATERFALL_PRESETS;
		expect(preset.clips.map(({ frames }) => frames)).toEqual([80, 90]);
		expect(
			new Set([preset.fragment, ...preset.stages].map(({ sha256 }) => sha256))
				.size
		).toBe(9);
		const bad = plan();
		bad.data.stages.pop();
		expect(() => waterfallPlan(bad)).toThrow(/Incomplete/);
	});
	it("separates the full resolution matte from quarter resolution refraction", () => {
		const {
			graph: { passes },
		} = waterfallPlan(plan({ width: 541, height: 961 }));
		expect(passes).toHaveLength(11);
		expect(passes[1].uniforms).toMatchObject({ u_intensity: 1, u_pivot: 0.43 });
		expect(passes[2].inputs).toEqual({ _MainTex: -2 });
		expect(passes[3].inputs).toEqual({ u_inputTexture: 2, u_maskTexture: 3 });
		expect(passes[4].inputs).toEqual({ u_inputTexture: 4, u_maskTexture: 3 });
		expect(passes[5]).toMatchObject({
			width: 135,
			height: 240,
			inputs: { _MainTex: -1 },
		});
		expect(passes[8].inputs).toEqual({
			sdfImageTexture: 8,
			inputImageTexture: 5,
		});
		expect(passes[9].inputs).toEqual({
			albedoTex: 5,
			maskTex: 3,
			sourceTex: 9,
		});
	});
	it("fades in the base blur separately and keeps the caustic mask active", () => {
		const timing = waterfallTiming(plan());
		const first = at({ frame: 0 });
		expect(timing.samples(first)[0]).toBe(0.01);
		expect(timing.samples(first)[1]).toBeCloseTo(30, 5);
		expect(timing.wave(first)).toBeCloseTo(0.509, 6);
		const middle = at({ frame: 6 });
		expect(timing.scale(middle)).toBeCloseTo(6.212111 / 4.93796778, 5);
		expect(timing.samples(middle)[0]).toBeCloseTo(17.8867512, 5);
		expect(timing.samples(middle)[1]).toBeCloseTo(31.2705441, 5);
		expect(timing.wave(at({ frame: 46 }))).toBeCloseTo(0.334876776, 6);
		expect(timing.samples(at({ frame: 70 }))).toEqual([0.01, 0.01]);
	});
	it("seeks each clip from the current playhead and holds the final pose", () => {
		const { video } = waterfallTiming(plan());
		expect(video(at({ frame: 12 }))).toEqual([16, 16]);
		expect(video(at({ frame: 6 }))).toEqual([7, 7]);
		expect(video(at({ frame: 0 }))).toEqual([0, 0]);
		expect(video(at({ frame: 70 }))).toEqual([9, 0]);
		expect(video(at({ frame: 79 }))).toEqual([9, 0]);
	});
	it("keeps the shorter clip in phase after sampling its first wrapped frame", () => {
		const { video } = waterfallTiming(plan({ values: [0.72] }));
		expect(video(at({ frame: 48 }))).toEqual([2, 81]);
		expect(video(at({ frame: 47 }))).toEqual([0, 79]);
		expect(video(at({ frame: 48 }))).toEqual([2, 81]);
	});
	it("snaps only near-integer clip positions at max speed", () => {
		const { video } = waterfallTiming(plan({ values: [1] }));
		expect(video(at({ frame: 8 }))).toEqual([16, 16]);
		expect(video(at({ frame: 20 }))).toEqual([43, 43]);
		expect(video(at({ frame: 32 }))).toEqual([71, 71]);
		expect(video(at({ frame: 32, duration: 4 }))).toEqual([59, 59]);
		expect(video(at({ frame: 32, duration: 7.5 }))).toEqual([31, 31]);
	});
	it("respects long compositions while keeping three seconds for shorter inserts", () => {
		const { video, scale } = waterfallTiming(plan());
		expect(video(at({ frame: 6, duration: 1 }))).toEqual(
			video(at({ frame: 6, duration: 3 }))
		);
		expect(scale(at({ frame: 12, duration: 6 }))).toBe(
			scale(at({ frame: 6, duration: 3 }))
		);
		expect(video(at({ frame: 6, duration: 120 }))).toEqual([0, 0]);
	});
	it("reconstructs the untouched curtain when every advertised default is supplied", () => {
		const [preset] = SEEK_WATERFALL_PRESETS;
		const values = [
			preset.defaultValue,
			preset.secondaryDefault,
			...preset.extraControls.map(({ defaultValue }) => defaultValue),
		];
		const explicit = plan({ values });
		const omitted = plan();
		const current = waterfallTiming(explicit);
		const initial = waterfallTiming(omitted);
		for (const frame of [0, 1, 6, 23, 62, 79, 155, 1499]) {
			const time = at({ frame, duration: 111.5 });
			expect(current.samples(time)).toEqual(initial.samples(time));
			expect(current.scale(time)).toBe(initial.scale(time));
			expect(current.wave(time)).toBe(initial.wave(time));
			expect(current.video(time)).toEqual(initial.video(time));
		}
		const uniforms = ({ graph }: ReturnType<typeof waterfallPlan>) =>
			graph.passes.map(({ uniforms }) => uniforms);
		expect(uniforms(waterfallPlan(explicit))).toEqual(
			uniforms(waterfallPlan(omitted))
		);
	});
	it("maps all six adjusted controls without overriding explicit zeros", () => {
		const profile = plan({ values: [0, 0, 0, 0, 0, 0] });
		const {
			graph: { passes },
		} = waterfallPlan(profile);
		const timing = waterfallTiming(profile);
		const frame = at({ frame: 6 });
		expect(timing.wave(frame)).toBeCloseTo(0.4);
		expect(timing.scale(at({ frame: 0 }))).toBeCloseTo(1.03, 5);
		expect(timing.samples(frame)[0]).toBe(0.01);
		expect(timing.video(frame)).toEqual([1, 1]);
		expect(passes[7].uniforms.blurSize).toBeCloseTo(0.285);
		expect(passes[8].uniforms.stepIns).toBe(5);
	});
});
