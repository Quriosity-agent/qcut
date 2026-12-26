import { describe, expect, it } from "vitest";
import {
	driftClock,
	driftGraph,
} from "../qcut-independent-effect/portrait-drift";
import {
	glowAnimation,
	glowDoubleGraph,
} from "../qcut-independent-effect/portrait-glow-double";
import { halftoneGraph } from "../qcut-independent-effect/portrait-halftone";
import { streakSamples } from "../qcut-independent-effect/portrait-streak";
import { PORTRAIT_SPLITS } from "../qcut-independent-effect/portrait-split-presets";
import { matteOptions } from "../qcut-independent-effect/vision-capture";

const script = Buffer.from(`local ae_attribute={
 ["ADBE_Position_0_0"]={{{0,0,1,1},{0,90},{{503,1080},{1073,930}}}},
 ["ADBE_Position_2_2"]={{{0,0,1,1},{0,90},{{503,1080},{1073,330}}}},
 ["ADBE_Opacity_0_1"]={{{0,0,1,1},{0,90},{{0},{100}}}}
}`);
const options = {
	width: 540,
	height: 960,
	frameRate: 24,
	script,
	values: [],
	shaders: Array.from({ length: 9 }, () =>
		Buffer.from("void main(){gl_FragColor=vec4(1.);}")
	),
};
describe("shared portrait split passes", () => {
	it("resolves the correct capture scale before preparing materials", () => {
		for (const profile of PORTRAIT_SPLITS)
			expect(matteOptions({ profile })).toEqual({
				backend: profile.short === 360 ? "portrait-effect" : "portrait",
				short: profile.short,
			});
	});
	it("keeps rotated and lateral streak widths finite at both slider limits", () => {
		expect(streakSamples({ intensity: 1 }).count).toBe(4);
		expect(streakSamples({ intensity: 0 }).count).toBe(1);
		const graph = driftGraph(options);
		expect(graph.passes).toHaveLength(9);
		expect(graph.passes[2]).toMatchObject({
			width: 1101,
			height: 1101,
			inputs: { inputImageTexture: 1, oriImageTexture: 2 },
		});
		expect(graph.passes[7].inputs).toEqual({ u_base: 5, u_mask: 7 });
		const sample = ({ seconds }: { seconds: number }) =>
			driftClock({ seconds, duration: 150, intensity: 0.7, speed: 0 });
		const start = sample({ seconds: 0 });
		expect(start.every(Number.isFinite)).toBe(true);
		expect(start[1]).toBe(0);
		expect(sample({ seconds: 75 })[1]).toBeCloseTo(0.7);
		expect(sample({ seconds: 149.55 })[1]).toBeCloseTo(0.35);
		expect(sample({ seconds: 0 })).toEqual(start);
	});
	it("runs the matte blur with vertical inversion on just the second pass", () => {
		const g = halftoneGraph({
			...options,
			values: [0.19, 0.37, 0.6, 0.73, 0.9],
		});
		expect(g.passes).toHaveLength(17);
		expect(g.passes[5]).toMatchObject({
			width: 162,
			height: 288,
			inputs: { inputTexture: -1 },
			uniforms: { isMatting: 0, intensity: 1, clamp40smoothstep41: 1 },
		});
		expect(g.passes[6].uniforms).toMatchObject({
			isMatting: 1,
			intensity: 0.7,
			clamp40smoothstep41: 1,
		});
		expect(g.passes[7].uniforms).toMatchObject({
			hue: 0.19,
			flow_size: 6.8,
			flow_edgeValue: 8.8,
		});
		expect(g.passes.at(-1)?.uniforms.split_distance).toBeCloseTo(0.392);
		expect(
			g.timing({ seconds: 0.25, time: 0.25, duration: 2 }).readFloatLE(7 * 32)
		).toBeCloseTo(0.267857);
	});
	it("reuses the same 90-frame animation after a seek, with eight two-pass blur levels", () => {
		const clock = glowAnimation({ script });
		const half = clock({ duration: 8, seconds: 4, time: 4 });
		expect(half).toHaveLength(7);
		expect(half[6]).toBeCloseTo(10);
		for (const channel of half.slice(0, 6)) expect(channel).toBeCloseTo(0.5, 3);
		expect(clock({ duration: 8, seconds: 0, time: 0 })[0]).toBe(0);
		expect(clock({ duration: 8, seconds: 4, time: 4 })).toEqual(half);
		const g = glowDoubleGraph(options);
		expect(g.passes).toHaveLength(24);
		const sum = g.passes[21];
		expect(sum.inputs).toMatchObject({
			u_colorTex: -2,
			u_GlowBlurTex1: 7,
			u_GlowBlurTex8: 21,
		});
		expect(g.passes.at(-1)?.inputs).toEqual({
			u_InputTex: 0,
			u_Matting: 1,
			u_Glow: 23,
			u_Blur: 4,
		});
		expect(() => glowAnimation({ script: Buffer.from("broken") })).toThrow();
	});
});
