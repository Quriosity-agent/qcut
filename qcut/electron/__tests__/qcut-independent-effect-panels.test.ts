// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isLayerPanels,
	panelGraph,
} from "../qcut-independent-effect/layer-panels.js";
import { LAYER_PANELS_PRESETS } from "../qcut-independent-effect/layer-panels-presets.js";

const material = Buffer.from("uniform mat4 u_pMat; uniform mat4 u_mvMat;");
const flat = Buffer.from("varying vec2 v_p;");
const tile = {
	kind: "triptych",
	width: 853,
	height: 481,
	materials: [flat, flat, flat, material],
	values: [],
} as const;
const hover = {
	kind: "hover-panel",
	width: 1920,
	height: 1080,
	materials: [flat, material],
	values: [],
	animation: Buffer.from(`
 local ae_keyframes = {
 ['LumiLayer_29-trs#position#vector']={{{0,0,1,1},{0,1},{{670,580,80},{700,610,60}},{6414},{1}}},
 ['LumiLayer_29-trs#orientation#vector']={{{0,0,1,1},{0,1},{{10,5,0},{30,20,15}},{6414},{1}}}
 }`),
} as const;
const floating = {
	kind: "floating-frame",
	width: 1080,
	height: 1920,
	materials: [flat, flat, flat, flat, material],
	values: [],
	animation: Buffer.from(`
 local ae_keyframes = {
 ['LumiLayer_179-trs-blend#position#vector']={{{0,0,1,1},{0,1},{{420,360,0},{400,400,0}},{6413},{1}}}
 }`),
} as const;

function parameters({
	graph,
	time,
}: {
	graph: ReturnType<typeof panelGraph>;
	time: number;
}) {
	const bytes = graph.timing({ time, seconds: time, duration: 3 });
	const projection = graph.passes.at(-2);
	if (!projection) throw new Error("Missing projection.");
	return Array.from({ length: 8 }, (_, i) =>
		bytes.readFloatLE(projection.clockSlot * 32 + 4 * i)
	);
}

describe("Independent Lumi panel composition", () => {
	it("requires the pinned projection contract and rejects missing animation", () => {
		expect(() =>
			panelGraph({ ...tile, materials: [flat, flat, flat, flat] })
		).toThrow(/camera material/);
		expect(() => panelGraph({ ...hover, animation: null })).toThrow(/track/);
		expect(isLayerPanels("comic-triptych")).toBe(false);
		for (const profile of LAYER_PANELS_PRESETS) {
			expect(isLayerPanels(profile.kind)).toBe(true);
			expect(profile.animation.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it("builds the upper matte and lower overscan before the full-resolution color lookup", () => {
		const { passes } = panelGraph(tile);
		expect(passes[0].uniforms.planeScale).toEqual([0.505, 0.505]);
		expect(passes[3].uniforms.planeScale).toEqual([1, 0.5]);
		expect(passes[4].inputs).toMatchObject({
			u_maskTexture: 4,
			u_baseTexure: 2,
		});
		expect(passes[6].inputs).toMatchObject({
			u_maskTexture: 6,
			u_baseTexure: 5,
		});
		expect(passes[8].inputs).toEqual({ combineLut: -5 });
		expect(passes[8].width).toBeUndefined();
		expect(passes[9].inputs).toEqual({ inputImage: 8, lut: 9 });
		expect(passes[10].inputs.inputImageTexture).toBe(10);
		expect(passes[11].uniforms.opacity).toBe(1);
		expect(
			panelGraph({ ...tile, values: [0] }).passes[11].uniforms.opacity
		).toBe(0);
	});
	it("projects all three axes about the design center, including zero range", () => {
		const graph = panelGraph(hover);
		const later = parameters({ graph, time: 1 });
		expect(later[0]).toBeCloseTo(((60 / 640) * 1920) / 1080);
		expect(later[1]).toBeCloseTo(30 / 640);
		expect(later[2]).toBeCloseTo(((-60 / 640) * 1920) / 1080);
		expect(later[4]).toBeCloseTo(Math.PI / 6);
		expect(later[5]).toBeCloseTo(-Math.PI / 9);
		expect(later[6]).toBeCloseTo(-Math.PI / 12);
		expect(parameters({ graph, time: 0.15 })).not.toEqual(later);
		expect(parameters({ graph, time: 1 })).toEqual(later);
		const zero = panelGraph({ ...hover, values: [1, 0, 0, 0, 0, 0] });
		expect(
			parameters({ graph: zero, time: 1 })
				.slice(0, 3)
				.every((v) => v === 0)
		).toBe(true);
		expect(zero.passes[0].uniforms.u_fade1).toBe(0.1);
		expect(graph.passes[0].uniforms.u_fade1).toBeCloseTo(
			0.1 + (1080 * 10) / 512
		);
	});
	it("keeps the rounded frame independent of the defocused background", () => {
		const graph = panelGraph(floating);
		const projected = graph.passes.at(-2);
		expect(projected?.uniforms.planeScale).toEqual([0.68, 0.68]);
		expect(projected?.inputs.u_baseTexure).not.toBe(
			projected?.inputs.u_sourceTexture
		);
		expect(graph.passes.at(-3)?.uniforms.u_radius).toBe((1080 * 15) / 512);
		expect(parameters({ graph, time: 1 }).slice(0, 2)).toEqual([0, 0]);
	});
	it.each([
		tile,
		hover,
		floating,
	])("composites $kind over the original after RGBA8 rounding", (plan) => {
		const { passes } = panelGraph(plan);
		expect(passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: passes.length - 1,
		});
	});
});
