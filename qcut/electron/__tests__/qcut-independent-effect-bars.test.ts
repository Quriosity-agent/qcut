// @vitest-environment node
import { describe, expect, it } from "vitest";
import { barControls, isBars } from "../qcut-independent-effect/layer-bars.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { motionShutter } from "../qcut-independent-effect/layer-shutter.js";
import { circularBokeh } from "../qcut-independent-effect/layer-circular-bokeh.js";
import { LAYER_BARS_PRESETS } from "../qcut-independent-effect/layer-bars-presets.js";

const canvas = { width: 320, height: 180 };
const screen = [320, 180, 1 + 1 / 320, 1 + 1 / 180];
const frame = { seconds: 1, time: 1, duration: 12 };
const bytes = Buffer.from(
	"void main(){vec2 p=u_positionVec2Vector[5]+u_scaleVec2Vector[5]+u_rotationFloatVector[5];}"
);
describe("bar curtain", () => {
	it("maps a paused shutter separately from a missing speed", () => {
		expect(isBars("bar-curtain")).toBe(true);
		expect(barControls({ values: [] })).toEqual({ rate: 1, light: 1, blur: 1 });
		expect(barControls({ values: [0, 0, 0] })).toEqual({
			rate: 0,
			light: 0,
			blur: 0,
		});
		expect(barControls({ values: [1, 1, 1] })).toEqual({
			rate: 1.5,
			light: 2,
			blur: 2,
		});
		expect(LAYER_BARS_PRESETS[0].streams[0].strips[0]).toMatchObject({
			frames: 60,
			width: 360,
			height: 640,
		});
	});
	it("packs the current and preceding poses independently for both shutters", () => {
		for (const span of [0.5, 1.75] as const) {
			const graph = layerGraph(canvas);
			motionShutter({
				graph,
				screen,
				span,
				bytes,
				id: 210,
				track: ({ name, axis = 0 }) => {
					expect(name).toMatch(/^LumiMotionBlur2D_210-effect0#/);
					const base = name.includes("ae_pre_") ? 2 : 1;
					return () => base + (name.endsWith("position#vector") ? axis / 4 : 0);
				},
			});
			expect(graph.passes[0].source).toContain(".75+i*" + span + "/5.");
			expect(graph.passes[0].uniforms).toMatchObject({
				u_mirrorEdge: 1,
				u_minSamples: 12,
				u_maxSamples: 24,
			});
			const timing = graph.timing(frame);
			expect(
				Array.from({ length: 8 }, (_, j) => timing.readFloatLE(j * 4))
			).toEqual([0.5, 0.75, 1, 1, 1.5, 1.75, 2, 2]);
		}
	});
	it("keeps the full region iris separate from the existing half-region bokeh", () => {
		for (const region of [1, undefined]) {
			const graph = layerGraph(canvas);
			circularBokeh({
				...canvas,
				graph,
				layer: 0,
				materials: Array(4).fill(bytes),
				strength: () => 15 * 0.64,
				region,
			});
			expect(graph.passes[2].uniforms.u_regionIns).toBe(region ?? 0.5);
			expect(graph.timing(frame).readFloatLE(64)).toBeCloseTo(0.638, 2);
		}
	});
});
