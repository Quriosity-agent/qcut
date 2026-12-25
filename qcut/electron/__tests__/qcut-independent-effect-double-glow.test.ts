// @vitest-environment node
import { describe, expect, it } from "vitest";
import { doubleGlowGraph } from "../qcut-independent-effect/seek-double-glow.js";
import { SEEK_DOUBLE_GLOW_PRESETS } from "../qcut-independent-effect/seek-double-glow-presets.js";

function plan({
	width = 320,
	height = 180,
	values = [],
}: {
	width?: number;
	height?: number;
	values?: number[];
} = {}) {
	const material = Buffer.from(
		"varying vec2 uv0; void main(){gl_FragData[0]=vec4(uv0,0.,1.);}"
	);
	return {
		width,
		height,
		values,
		data: {
			fragment: material,
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
			stages: Array<typeof material>(13).fill(material),
			textures: [],
		},
	};
}
describe("double glow", () => {
	it("pins both light and ray stages to the installed revision", () => {
		const [preset] = SEEK_DOUBLE_GLOW_PRESETS;
		expect(preset.fragment.file).toMatch(/^AmazingFeatureBaseLight\//);
		expect(preset.stages).toHaveLength(13);
		expect(
			preset.stages
				.slice(5)
				.every(({ file }) => file.startsWith("AmazingFeature/"))
		).toBe(true);
		const missing = plan();
		missing.data.stages.pop();
		expect(() => doubleGlowGraph(missing)).toThrow(/Incomplete/);
	});
	it("keeps the stored width precision before computing the noise step", () => {
		const { passes } = doubleGlowGraph(plan());
		expect(passes[0]).toMatchObject({ width: 240, height: 135 });
		expect(passes[1].uniforms).toMatchObject({
			ColorRadius: [24, 28.80000114440918, 33.60000228881836, 24],
			dither: 1,
			MaxRadius: 30,
		});
		expect(passes[6].uniforms.u_threshold).toBe(0.9);
		expect(passes.at(-2)?.uniforms.u_ghosting).toBe(5);
	});
	it("derives contour gradients from the base while casting rays from the threshold mask", () => {
		const { passes } = doubleGlowGraph(plan());
		expect(passes).toHaveLength(25);
		expect(passes[7]).toMatchObject({
			width: 80,
			height: 45,
			inputs: { original: 6 },
		});
		expect(passes[11]).toMatchObject({
			width: 160,
			height: 90,
			inputs: { inputTexture: 11, highlightTexture: 7 },
		});
		expect(passes[12].inputs.inputTexture).toBe(7);
		expect(passes[17].inputs.inputTexture).toBe(12);
		expect(passes[20].inputs.inputTexture).toBe(12);
		expect(passes[23].inputs).toEqual({
			oriTexture: 6,
			chromaTexture: 20,
			chroma1Texture: 23,
			kiraTexture: 17,
			filterTexture: -1,
		});
	});
	it("clears only the streak target when blur is bypassed", () => {
		const { passes } = doubleGlowGraph(plan({ values: [1, 0, 0, 0, 0, 0, 0] }));
		expect(passes).toHaveLength(21);
		expect(passes[12].inputs).toEqual({});
		expect(passes[12].source).toContain("pixel=vec4(0.)");
		expect(passes[19].inputs).toMatchObject({
			kiraTexture: 13,
			chromaTexture: 16,
			chroma1Texture: 19,
		});
		expect(
			doubleGlowGraph(plan({ values: [1, 0, 0, 0.0011] })).passes
		).toHaveLength(25);
	});
	it("maps all seven controls and sizes both directional passes for portraits", () => {
		const graph = doubleGlowGraph(
			plan({
				width: 1080,
				height: 1920,
				values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84, 0.33],
			})
		);
		const { passes } = graph;
		const timing = graph.timing({ seconds: 0, time: 0, duration: 3 });
		expect(passes[0]).toMatchObject({ width: 240, height: 426 });
		expect(timing.readFloatLE(5 * 32)).toBeCloseTo(0.72);
		expect(passes[5].uniforms.u_colorIntensity).toBe(0.84);
		expect(passes[6].uniforms.u_threshold).toBeCloseTo(0.784);
		expect(timing.readFloatLE(14 * 32)).toBeCloseTo(3.198);
		expect(passes[17].uniforms.u_distance).toBe(32);
		expect(passes[20].uniforms.u_distance).toBe(32);
		for (const index of [19, 22])
			expect(passes[index]).toMatchObject({ width: 540, height: 960 });
		expect(passes[23].uniforms.u_ghosting).toBeCloseTo(3.4);
		expect(passes[23].uniforms.filterIntensity).toBe(0.33);
	});
});
