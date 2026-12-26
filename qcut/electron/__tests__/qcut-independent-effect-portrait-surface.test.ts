import { describe, expect, it } from "vitest";
import { PORTRAIT_SURFACES } from "../qcut-independent-effect/portrait-surface-presets.js";
import { portraitSurfaceGraph } from "../qcut-independent-effect/portrait-surface.js";
import {
	deepGlow,
	glowSteps,
} from "../qcut-independent-effect/layer-footage-glow.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

const [halo] = PORTRAIT_SURFACES;
const size = { width: 480, height: 640 };
const shaders = halo.shaders.map(() =>
	Buffer.from("varying vec2 v_uv;void main(){}")
);
const input = {
	...size,
	profile: halo,
	shaders,
	script: Buffer.alloc(0),
	frameRate: 24,
	values: [],
};
describe("Portrait surfaces", () => {
	it("builds a soft-light screen from a mask and five successive blur pairs", () => {
		const graph = portraitSurfaceGraph(input);
		const { passes } = graph;
		expect(passes).toHaveLength(24);
		expect(passes[0].inputs.u_mask).toBe(-1);
		expect(passes[0].uniforms.u_outputType).toBe(0);
		expect(passes[1].inputs.u_inputTex).toBe(1);
		for (const [index, steps] of [2, 2, 4, 6, 10].entries()) {
			const start = 2 + index * 4;
			expect(passes[start]).toMatchObject({
				width: 42,
				height: 56,
				inputs: { u_inputTex: start },
			});
			for (const axis of [0, 1]) {
				const pass = passes[start + 1 + axis];
				expect(pass.uniforms).toMatchObject({
					u_steps: steps,
					u_angle: axis * 90,
					u_stepsInt: 2,
					u_gammaValue: 1.5,
				});
				expect(pass.uniforms.u_stride).toBeCloseTo((index + 1) / 240, 7);
			}
			expect(passes[start + 3].inputs).toEqual({
				u_inputTex: start,
				u_blurTex: start + 3,
			});
		}
		expect(passes[22].uniforms).toMatchObject({
			u_tint: 1,
			u_tintMode: 0,
			u_tintMix: 1,
			u_tintColor: [1, 0.58791583776474, 0.43686258792877],
		});
		expect(passes[23].inputs).toMatchObject({ background: 0, foreground: 23 });
		expect(graph.indices()).toEqual({ clips: [], streams: [] });
	});
	it("retains older sampling defaults and rejects unbounded scales or invalid tints", () => {
		const options = { radius: 200, base: 640, pass: 2, ratio: 1 };
		expect(glowSteps(options)[1]).toBeCloseTo(2 / 720, 8);
		expect(() => glowSteps({ ...options, stepsMult: 0 })).toThrow(RangeError);
		const args = {
			...size,
			graph: layerGraph(size),
			stages: shaders.slice(1),
			layer: 0,
		};
		for (const invalid of [
			{ downSample: NaN },
			{ downSample: 0 },
			{ downSample: 1.2 },
			{ stepsMult: -1 },
			{ softLightTint: [0, 1, Infinity] as const },
		]) {
			expect(() => deepGlow({ ...args, ...invalid })).toThrow(RangeError);
		}
		expect(args.graph.passes).toHaveLength(0);
	});
	it("rejects missing stages or invalid timing and controls before opening a renderer", () => {
		for (const patch of [
			{ frameRate: 0 },
			{ width: 0 },
			{ shaders: [] },
			{ values: [NaN] },
			{ values: [2] },
		]) {
			expect(() => portraitSurfaceGraph({ ...input, ...patch })).toThrow(
				RangeError
			);
		}
	});
});
