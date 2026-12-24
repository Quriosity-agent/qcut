// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	handheldGraph,
	jitterMotion,
} from "../qcut-independent-effect/layer-handheld.js";
import { LAYER_HANDHELD_PRESETS } from "../qcut-independent-effect/layer-handheld-presets.js";
import { filmGrain } from "../qcut-independent-effect/layer-grain.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

const sizes = { width: 1920, height: 1080 };
const blank = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
const projected = Buffer.from(
	"uniform mat4 u_mvMat; uniform mat4 u_pMat; uniform float u_alpha; uniform sampler2D u_sourceTexture; varying vec2 uv0; void main(){gl_FragColor=texture2D(u_sourceTexture, uv0)*u_alpha;}"
);
describe("handheld film frame", () => {
	it("reconstructs the two independent jitter frequencies", () => {
		const start = { ...sizes, amplitude: 3.84, frequency: 9, seconds: 0 };
		const [x, y] = jitterMotion(start);
		expect(x).toBeCloseTo(0.000679969788, 10);
		expect(y).toBeCloseTo(0.00056886673, 10);
		const [a, b] = jitterMotion({
			...start,
			frequency: 12,
			amplitude: 8.64,
			seconds: 0.041667 - 1 / 60,
			shutter: true,
		});
		expect(a).toBeCloseTo(2.08514404, 6);
		expect(b).toBeCloseTo(2.5135498, 6);
	});
	it("binds the matte between the frame and shutter with horizontal reflection", () => {
		const graph = handheldGraph({
			...sizes,
			stages: [blank, blank, projected],
		});
		expect(LAYER_HANDHELD_PRESETS[0].textures.map((t) => t.name)).toEqual([
			"Film Frame.png",
			"Mask.png",
			"Top Frame.png",
		]);
		expect(graph.passes[6].inputs).toMatchObject({
			u_sourceTexture: 1,
			u_maskTexture: 6,
			u_baseTexure: 4,
		});
		expect(graph.passes[7].uniforms.span).toEqual([1920, 1080]);
		expect(graph.passes[10].uniforms.u_Contrast).toBe(0.5);
		const at = (seconds: number) =>
			graph.timing({ time: 0, seconds, duration: 4 });
		const first = Buffer.from(at(0.041667));
		at(3.5);
		expect(Buffer.from(at(0.041667))).toEqual(first);
		const stride = first.length / graph.passes.length;
		expect(first.readFloatLE(6 * stride + 16)).toBeCloseTo(-16 / 9, 6);
		expect(first.readFloatLE(10 * stride)).toBeCloseTo(41.667, 4);
		expect(Buffer.from(at(0.1)).readFloatLE(10 * stride)).toBe(0);
	});
	it("retains full contrast for other grain presets", () => {
		const graph = layerGraph(sizes);
		filmGrain({
			...sizes,
			graph,
			bytes: blank,
			scale: 1,
			intensity: 1,
			combine: 4,
		});
		expect(graph.passes[0].uniforms.u_Contrast).toBe(1);
	});
});
