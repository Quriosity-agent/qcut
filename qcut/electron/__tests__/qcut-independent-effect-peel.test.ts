// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { filmLut } from "../qcut-independent-effect/layer-film-lut.js";
import { turnPaper } from "../qcut-independent-effect/layer-page-turn.js";
import {
	isPeel,
	peelActive,
	peelControls,
	reflectedFold,
} from "../qcut-independent-effect/layer-peel.js";
import { LAYER_PEEL_PRESETS } from "../qcut-independent-effect/layer-peel-presets.js";
import {
	projectionClock,
	projectionLayers,
} from "../qcut-independent-effect/layer-projection.js";
const canvas = { width: 1920, height: 1080 };
const sample = { time: 0.25, duration: 112, seconds: 0.25 };
describe("framed paper lift", () => {
	it("uses the mounted plate after the fold ends, including late seeks", () => {
		expect(
			[0, 1.69999, 1.7, 3, 17, 100, 0].map((time) => peelActive({ time }))
		).toEqual([true, true, false, false, false, false, true]);
		expect(isPeel("peel-film")).toBe(true);
		expect(LAYER_PEEL_PRESETS[0].textures).toHaveLength(7);
		expect(LAYER_PEEL_PRESETS[0].stages.at(-1)?.file).toMatch(/plane\.mesh$/);
	});
	it("maps edits separately from the unadjusted levels", () => {
		const defaults = peelControls({ values: [] });
		expect(defaults.filter).toBe(0.75);
		expect(defaults.frame).toBeCloseTo(1.19259259);
		expect(defaults.bend).toBe(0.01);
		const zero = peelControls({ values: [0, 0, 0, 0] });
		expect(zero.filter).toBe(0);
		expect(zero.frame).toBeCloseTo(1.03925926);
		expect(zero.bend).toBe(0.008);
		const edited = peelControls({ values: [0.72, 0.34, 0.64, 0.42] });
		expect(edited.frame).toBeCloseTo(1.13739259);
		expect(edited.filter).toBeCloseTo(0.339915);
		expect(edited.bend).toBeCloseTo(0.01304);
	});
	it("reflects the upper left corner in the authored fold line", () => {
		const [x, y] = reflectedFold({
			x: 0.5,
			y: 0.9073987735084772,
			angle: 174.99999229960477,
		});
		expect(x).toBeCloseTo(0.0236762, 6);
		expect(y).toBeCloseTo(0.72938, 5);
		expect(reflectedFold({ x: 0.5, y: 0.5, angle: 180 })[1]).toBeCloseTo(0);
	});
	it("samples radius and fold as one frame without altering texture orientation", () => {
		const graph = layerGraph(canvas);
		turnPaper({
			graph,
			bytes: Buffer.from(
				"uniform float u_foldRadius; uniform vec2 u_inFoldPosition;"
			),
			front: 0,
			back: 0,
			fold: ({ time }) => [time, 1 - time],
			radius: ({ time }) => time * 0.5,
			classic: 1,
			corner: [0, 1],
		});
		expect(graph.passes[0].uniforms).not.toHaveProperty("u_foldRadius");
		expect(graph.passes[0].source).toContain("qClock.z");
		const bytes = graph.timing(sample);
		expect([0, 4, 8].map((offset) => bytes.readFloatLE(offset))).toEqual([
			0.25, 0.75, 0.125,
		]);
	});
	it("scales the two rotated axes independently including portrait translations", () => {
		const values = projectionClock({
			aspect: 0.5,
			pose: { x: 0.75, y: 0.4, angle: 90, scaleX: 2, scaleY: 3, opacity: 0.3 },
		});
		const expected = [0.375, 0.4, 0, -3, 0, -1, 0.3];
		for (const [index, value] of values.entries())
			expect(value).toBeCloseTo(expected[index], 5);
	});
	it("flips only static plates and enables the matte when a source slot is zero", () => {
		const graph = layerGraph(canvas);
		const bytes = Buffer.from(
			"uniform mat4 u_mvMat; uniform mat4 u_pMat; uniform float u_alpha; void main(){gl_FragColor=texture2D(u_sourceTexture,uv0)*u_alpha;}"
		);
		const project = projectionLayers({ ...canvas, graph, bytes });
		const pose = { scaleX: 0.25 };
		const layer = project({ layer: -1, pose });
		project({ layer, pose, base: 0, mask: 0, blendMode: 2 });
		const packet = graph.timing(sample);
		expect(packet.readFloatLE(28)).toBe(1);
		expect(packet.readFloatLE(60)).toBe(0);
		expect(graph.passes[0].source).toBe(graph.passes[1].source);
		expect(graph.passes[0].source).toContain("qExtra.z");
		expect(graph.passes[1].uniforms).toMatchObject({
			u_enableMatte: 1,
			u_hasBlend: 1,
			u_blendMode: 2,
		});
	});
	it("rejects a malformed lookup and projection before drawing a frame", () => {
		const graph = layerGraph(canvas);
		const bytes = Buffer.from("uniform mat4 u_mvMat; uniform mat4 u_pMat;");
		expect(() =>
			filmLut({ graph, bytes, layer: 0, table: -1, amount: 0.3 })
		).toThrow(/lookup/);
		expect(() => projectionLayers({ ...canvas, graph, bytes })).toThrow(
			/projected/
		);
		expect(graph.passes).toHaveLength(0);
	});
});
