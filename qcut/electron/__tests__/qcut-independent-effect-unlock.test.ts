// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isUnlock,
	unlockScale,
	unlockAnchor,
} from "../qcut-independent-effect/layer-unlock.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { warpField } from "../qcut-independent-effect/layer-warp-field.js";
import {
	deepGlow,
	glowSteps,
} from "../qcut-independent-effect/layer-footage-glow.js";
import { LAYER_UNLOCK_PRESETS } from "../qcut-independent-effect/layer-unlock-presets.js";

const size = { width: 320, height: 180 };
const bytes = Buffer.from(
	"uniform float u_stride;uniform float u_steps;uniform vec2 u_Scale;uniform float u_Contrast;void main(){}"
);
describe("keypad projection", () => {
	it("applies each authored wide crop and holds the native anchor", () => {
		expect(isUnlock("pin-unlock")).toBe(true);
		expect(LAYER_UNLOCK_PRESETS[0].streams[0].strips[0].frames).toBe(120);
		for (const [aspect, scale] of [
			[0.5625, 1],
			[1.69, 1],
			[1.7, 0.75],
			[1.9, 0.65],
			[2.34, 0.55],
		])
			expect(unlockScale({ aspect })).toBe(scale);
		expect(unlockScale({ aspect: 16 / 9, size: 0.34 })).toBeCloseTo(0.51);
		expect(unlockScale({ aspect: 1, size: 0 })).toBe(0);
		const pose = unlockAnchor({ percent: 100 });
		expect(pose.x * 640).toBeCloseTo(0.2817);
		expect(pose.y * 640).toBeCloseTo(-1.8876);
	});
	it("rounds the inlined overlay only for a byte-intermediate material", () => {
		const graph = layerGraph(size);
		graph.place({ layer: -1, over: { background: 0, quantize: true } });
		graph.place({ layer: -1, over: { background: 0 } });
		expect(graph.passes[0].source).toContain("roundEven(samplePlaced()*255.)");
		expect(graph.passes[1].source).not.toContain("roundEven");
	});
	it("evaluates glow stride on every axis and rejects invalid animated radii", () => {
		const graph = layerGraph(size);
		deepGlow({
			graph,
			...size,
			layer: 0,
			stages: Array(5).fill(bytes),
			radius: (f) => f.time * 520,
			ratio: 0.75,
		});
		expect(graph.passes).toHaveLength(30);
		const timing = (time: number) =>
			graph.timing({ seconds: time, duration: 4, time });
		expect(timing(0).readFloatLE(64)).toBe(0);
		const frame = timing(1);
		expect(frame.readFloatLE(64)).toBeCloseTo(3.9);
		expect(frame.readFloatLE(96)).toBeCloseTo(6.5);
		expect(frame.readFloatLE(68)).toBeCloseTo(0.00349462335, 8);
		expect(frame.readFloatLE(26 * 32)).toBeCloseTo(5.2 * 7 * 0.75);
		expect(() => timing(-1)).toThrow(/glow/);
		for (const pass of [0, 1.5, 8])
			expect(() =>
				glowSteps({ pass, base: 320, radius: 1, ratio: 1 })
			).toThrow();
	});
	it("keeps the quarter-resolution field and full-resolution distortion phase aligned", () => {
		const graph = layerGraph(size);
		warpField({
			graph,
			...size,
			layer: 0,
			stages: [bytes, bytes],
			scale: (f) => 5 - f.time,
			strength: () => 0.002,
		});
		expect(graph.passes[0]).toMatchObject({
			width: 80,
			height: 45,
			uniforms: { u_Cycle: 300 },
		});
		expect(graph.passes[1].inputs).toEqual({
			noiseTexture: 1,
			inputImageTexture: 0,
		});
		const timing = graph.timing({ seconds: 2, time: 2, duration: 3 });
		expect(timing.readFloatLE(0)).toBe(3);
		expect(timing.readFloatLE(32)).toBe(3);
		expect(timing.readFloatLE(36)).toBeCloseTo(0.002, 7);
	});
});
