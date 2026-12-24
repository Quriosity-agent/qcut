// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isOrb, orbScales } from "../qcut-independent-effect/layer-orb.js";
import { alphaCut } from "../qcut-independent-effect/layer-alpha.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { radialPass } from "../qcut-independent-effect/layer-radial.js";
import { strongSharpen } from "../qcut-independent-effect/layer-strong-sharpen.js";
import { LAYER_ORB_PRESETS } from "../qcut-independent-effect/layer-orb-presets.js";

const canvas = { width: 320, height: 180 };
const frame = { seconds: 0, time: 0, duration: 4 };
const bytes = Buffer.from(
	"uniform float u_strength; uniform float u_intensity; void main(){}"
);

describe("spinning orb", () => {
	it("uses the square matte before the colored glass and highlight", () => {
		expect(isOrb("spinning-orb")).toBe(true);
		expect(LAYER_ORB_PRESETS[0].textures.map((t) => t.width)).toEqual([
			1280, 1280, 600,
		]);
		const graph = layerGraph(canvas);
		const mask = graph.place({ layer: -1 });
		const layer = graph.place({ layer: 0 });
		alphaCut({ graph, layer, mask });
		expect(graph.passes[2].inputs).toEqual({ frame: 2, mask: 1 });
	});
	it("keeps the matte circular and reserves the footage multiplier for tall frames", () => {
		const portraitScale = 1.45;
		expect(orbScales({ ...canvas, portraitScale })).toEqual({
			sprite: 16 / 9,
			footage: 1,
		});
		expect(orbScales({ width: 1080, height: 1920, portraitScale })).toEqual({
			sprite: 16 / 9,
			footage: 1.45,
		});
		expect(orbScales({ width: 480, height: 640, portraitScale }).footage).toBe(
			1
		);
		expect(orbScales({ width: 640, height: 640, portraitScale })).toEqual({
			sprite: 1,
			footage: 1,
		});
	});
	it("preserves the offscreen rotation center separately from zoom and animated strength", () => {
		const graph = layerGraph(canvas);
		const layer = radialPass({
			...canvas,
			graph,
			bytes,
			layer: 0,
			amount: () => 52,
			quality: 0.158216,
		});
		radialPass({
			...canvas,
			graph,
			bytes,
			layer,
			amount: () => 2,
			quality: 0.1,
			mode: 4,
			center: [0.804688, -0.0335937],
		});
		expect(graph.passes[0].uniforms.u_quality).toBeCloseTo(15.8216);
		expect(graph.passes[1].uniforms).toMatchObject({
			u_blurType: 4,
			u_center: [0.804688, -0.0335937],
		});
		expect(graph.timing(frame).readFloatLE(0)).toBeCloseTo(0.26, 5);
		expect(graph.timing(frame).readFloatLE(32)).toBeCloseTo(0.01, 5);
	});
	it("normalizes each sharpen axis, retaining the unblurred input for the second pass", () => {
		const graph = layerGraph(canvas);
		strongSharpen({
			...canvas,
			graph,
			materials: [
				bytes,
				Buffer.from(`
 uniform sampler2D u_blurMidTexture;
 uniform sampler2D u_inputTexture;
 varying vec2 v_uv;
 void main(){
 gl_FragColor=texture2D(u_inputTexture,v_uv)+texture2D(u_blurMidTexture, v_uv+vec2(0.,.1));
 }
 `),
			],
			amount: () => 0.1,
			layer: 0,
		});
		expect(graph.passes[0].vertex).toContain("gl_Position.y=-gl_Position.y");
		expect(graph.passes[1].source).toMatch(
			/sampleUpper\(\s*v_uv\+vec2\(0\.,\.1\)\)/
		);
		expect(graph.passes[1].source).toContain("texture2D(u_inputTexture,v_uv)");
		expect(graph.passes[0].uniforms.u_dx).toBeCloseTo(0.00084375, 8);
		expect(graph.passes[1].uniforms.u_sigmaY).toBeCloseTo(0.0012, 8);
		expect(graph.passes[1].inputs).toEqual({
			u_inputTexture: 0,
			u_blurMidTexture: 1,
		});
		expect(graph.timing(frame).readFloatLE(32)).toBe(1);
	});
});
