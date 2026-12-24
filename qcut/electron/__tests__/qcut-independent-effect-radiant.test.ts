// @vitest-environment node
import { describe, it, expect } from "vitest";
import { boundedFxaa } from "../qcut-independent-effect/layer-fxaa.js";
import { radianceGlow } from "../qcut-independent-effect/layer-radiance.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { isRadiant } from "../qcut-independent-effect/layer-radiant.js";
import { LAYER_RADIANT_PRESETS } from "../qcut-independent-effect/layer-radiant-presets.js";

function table({
	entries = 7,
	limit = 12,
	capacity = 10,
}: {
	entries?: number;
	limit?: number;
	capacity?: number;
} = {}) {
	const steps = Array.from(
		{ length: entries },
		(_, i) => `QUALITY[${i}] = ${i + 1}.0;`
	).join("\n");
	return `mediump float QUALITY[${capacity}];
 void main(){
 ${steps}
 for(mediump int k = 2; k < ${limit}; k++){}
 }`;
}
describe("local FXAA search length", () => {
	it("only steps along initialized distances when a preset has a short search", () => {
		const source = boundedFxaa({ bytes: Buffer.from(table()) });
		expect(source).toContain("k < 7;");
		expect(source).toContain("QUALITY[10]");
		expect(
			boundedFxaa({ bytes: Buffer.from(table({ entries: 5 })) })
		).toContain("k < 5;");
	});
	it("rejects invalid tables and ambiguous loops", () => {
		for (const source of [
			table({ limit: 5 }),
			table({ capacity: 4 }),
			table({ entries: 2 }),
			table().replace("QUALITY[2]", "QUALITY[4]"),
			table().replace("k < 12", "j < 12"),
			table().replace(" = 2.0", " = 0.0"),
		])
			expect(() => boundedFxaa({ bytes: Buffer.from(source) })).toThrow(/FXAA/);
	});
});
describe("one-direction highlight pass", () => {
	it("samples at the reduced resolution but steps in full-resolution coordinates", () => {
		const width = 320,
			height = 180,
			graph = layerGraph({ width, height });
		const materials = Array.from({ length: 3 }, () =>
			Buffer.from("void main(){gl_FragColor=vec4(0.);}")
		);
		expect(
			radianceGlow({
				width,
				height,
				graph,
				layer: 0,
				materials,
				threshold: 0.63,
				exposure: 0.35,
			})
		).toBe(4);
		const [key, reduced, blur, finish] = graph.passes;
		expect(key.uniforms.u_thresholdLow).toBe(0.63);
		expect(reduced).toMatchObject({ width: 224, height: 125 });
		expect(blur).toMatchObject({
			width: 224,
			height: 125,
			inputs: { u_inputTexture: 2 },
			uniforms: { u_sample: 28.86, u_exposure: 0.35 },
		});
		expect(blur.uniforms.u_stepY).toBeCloseTo(-0.0017325017, 8);
		expect(finish.inputs).toMatchObject({ u_tex1: 3, u_inputTexture: 0 });
		expect(finish.uniforms.u_directionNum).toBe(1);
	});
	it("uses independent image sequences for the facade and opening", () => {
		for (const profile of LAYER_RADIANT_PRESETS) {
			expect(isRadiant(profile.kind)).toBe(true);
			for (const entry of profile.streams) {
				expect(entry.strips[0]).toMatchObject({
					frames: 90,
					sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
				});
			}
			if (profile.kind === "metro-doors")
				expect(
					new Set(profile.streams.map((s) => s.strips[0].directory)).size
				).toBe(2);
		}
	});
});
