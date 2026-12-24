// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isScan, scanGraph } from "../qcut-independent-effect/layer-scan.js";
import { LAYER_SCAN_PRESETS } from "../qcut-independent-effect/layer-scan-presets.js";
const flat = Buffer.from("void main(){}");
const scatter = Buffer.from(
	"uniform float u_fallOff; varying vec2 v_uv; void main(){gl_FragColor=texture2D(u_mask_wb,v_uv)+texture2D(u_inputTexture,v_uv);}"
);
const taps = Buffer.from(
	"void main(){gl_FragColor=texture2D(u_InputTexture, uv);}"
);
const input = {
	width: 1080,
	height: 1920,
	values: [],
	animation: Buffer.from(`local ae_keyframes={
 ["LumiBlit_96-effect0#Falloff#number"]={{{0,0,1,1},{0,3},{{-4},{-4}},{6417},{2}}},
 ["LumiBCCGlowOBS_137-effect0#glowThreshold#number"]={{{0,0,1,1},{0,3},{{0.46},{0.39}},{6417},{1}}}}`),
	stages: [flat, flat, scatter, flat, taps, taps, flat],
};
describe("light scan", () => {
	it("keeps the card corners mirrored and the mask separate from source orientation", () => {
		expect(isScan("light-scan")).toBe(true);
		expect(isScan("stitched-tunnel")).toBe(false);
		expect(LAYER_SCAN_PRESETS[0].textures).toHaveLength(7);
		const { passes } = scanGraph(input);
		expect(passes[1].vertex).toContain("6.*vUv-3.");
		expect(passes[1].uniforms.u_mirrorEdge).toBe(1);
		expect(passes[2].source).toContain("texture(u_mask_wb,vec2(p.x,1.-p.y))");
		expect(passes[2].source).toContain("texture2D(u_inputTexture,v_uv)");
		expect(passes[3].inputs).toMatchObject({ background: 3, foreground: 3 });
		expect(passes[7].inputs).toEqual({
			u_InputTexture: 4,
			u_BlurTexture: 7,
			u_GlowInTexture: -6,
			u_GlowTTexture: -7,
		});
		expect(passes[8].inputs).toEqual({ original: 0, rendered: 8 });
	});
	it("keeps animated falloff, threshold and progress in separate clock slots", () => {
		const graph = scanGraph(input);
		const start = graph.timing({ seconds: 9, duration: 15, time: 0 });
		const end = graph.timing({ seconds: 12, duration: 15, time: 3 });
		const at = (index: number) => graph.passes[index].clockSlot * 32;
		expect(start.readFloatLE(at(4))).toBeCloseTo(0.46);
		expect(end.readFloatLE(at(4))).toBeCloseTo(0.39);
		expect(start.readFloatLE(at(2) + 4)).toBeCloseTo(-0.04);
		for (const index of [0, 2, 7]) {
			expect(start.readFloatLE(at(index))).toBe(0);
			expect(end.readFloatLE(at(index))).toBe(1);
		}
	});
	it.each([
		{ width: 1080, height: 1920, w: 240, h: 426 },
		{ width: 128, height: 72, w: 128, h: 72 },
		{ width: 4096, height: 1, w: 240, h: 1 },
	])("sizes mirrored bloom at $width by $height", ({ width, height, w, h }) => {
		const { passes } = scanGraph({ ...input, width, height });
		for (const p of passes.slice(4, 7))
			expect(p).toMatchObject({ width: w, height: h });
		for (const p of passes.slice(5, 7)) {
			expect(p.source).toContain("abs(mod(uv,2.)");
			expect(p.uniforms.u_Sigma).toBeCloseTo(52.81636, 4);
		}
	});
	it("preserves explicit zeros and separate luminance and warp controls", () => {
		const defaults = scanGraph(input).passes[2].uniforms;
		expect(defaults).toMatchObject({
			u_scaleEnd: 1,
			u_angleEnd: 1,
			u_luminance: 1,
		});
		expect(
			scanGraph({ ...input, values: [0, 0, 0] }).passes[2].uniforms
		).toMatchObject({ u_scaleEnd: 0, u_angleEnd: 0, u_luminance: 0 });
		const { passes } = scanGraph({ ...input, values: [0.35, 0.34, 0.64] });
		expect(passes[2].uniforms).toMatchObject({
			u_luminance: 0.68,
			u_scaleEnd: 0.96,
			u_angleEnd: 0.96,
		});
		expect(passes[7].uniforms.u_Intensity).toBe(0.68);
	});
	it("rejects missing tracks and missing mask lookups", () => {
		expect(() =>
			scanGraph({ ...input, animation: Buffer.from("local ae_keyframes={}") })
		).toThrow();
		expect(() => scanGraph({ ...input, stages: Array(7).fill(flat) })).toThrow(
			/u_mask_wb/
		);
	});
});
