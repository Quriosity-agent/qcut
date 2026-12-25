// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loFiPlan } from "../qcut-independent-effect/layer-lo-fi.js";
import { LAYER_LO_FI_PRESETS } from "../qcut-independent-effect/layer-lo-fi-presets.js";

function fixture({ values = [] }: { values?: number[] } = {}) {
	const material = Buffer.from(
		"varying vec2 uv0;void main(){gl_FragColor=vec4(uv0,0.,1.);}"
	);
	return {
		width: 1920,
		height: 1080,
		values,
		data: {
			fragment: material,
			stages: Array<typeof material>(14).fill(material),
			textures: [],
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
const frame = { seconds: 1, duration: 6, time: 1 };
describe("lo-fi", () => {
	it("pins the eight grain frames and separate palette and grade", () => {
		const [preset] = LAYER_LO_FI_PRESETS;
		expect(preset.textures.map(({ name }) => name)).toEqual([
			"palette",
			"grade",
		]);
		expect(preset.streams[0]).toMatchObject({
			fps: 30,
			strips: [{ frames: 8, width: 720, height: 720 }],
		});
		const packet = fixture();
		packet.data.stages.pop();
		expect(() => loFiPlan(packet)).toThrow(/Incomplete/);
	});
	it("uses the single precision duration at exact seconds, including rewinds", () => {
		const { images } = loFiPlan(fixture());
		expect(
			[0, 2, 3, 5, 7, 11, 17, 24, 33, 52, 67, 79, 24].map(
				(j) => images({ ...frame, seconds: j / 24 })[0]
			)
		).toEqual([0, 2, 3, 6, 0, 5, 5, 5, 1, 1, 3, 2, 5]);
	});
	it("scales the luminance and chroma quads in reciprocal pairs before sharpening", () => {
		const { graph } = loFiPlan(
			fixture({ values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84] })
		);
		const data = graph.timing(frame);
		for (const [i, factor] of [0.76, 1 / 0.76, 0.568, 1 / 0.568].entries()) {
			expect(
				data.readFloatLE(i * 32) / data.readFloatLE(i * 32 + 8)
			).toBeCloseTo(factor, 5);
		}
		const { passes } = graph;
		expect(passes[4].uniforms.u_BlendMode).toBe(11);
		expect(passes[5].uniforms.u_Sample).toBe(3);
		expect(passes[8].uniforms.strength).toBeCloseTo(8.4);
		expect(passes[11]).toMatchObject({ width: 360, height: 202 });
		expect(passes[16].uniforms.colorIntensity).toBe(0.64);
		expect(data.readFloatLE(16 * 32)).toBeCloseTo(7.2);
		expect(passes[19].uniforms.uniAlpha).toBe(0.42);
	});
	it("preserves the grade behind the grain and honors its per-frame intensity reset", () => {
		for (const noise of [0, 1]) {
			const {
				graph: { passes },
			} = loFiPlan(fixture({ values: [0, noise, 0, 0, 0, 0] }));
			expect(passes[8].uniforms.strength).toBe(0);
			expect(passes[19].uniforms.uniAlpha).toBe(0);
			expect(passes[21].uniforms.u_intensity).toBe(0.2);
			expect(passes[21].inputs._MainTex).toBe(-3);
			expect(passes[22].inputs.grade).toBe(21);
			expect(passes[22].source).toContain(
				"mix(texture(grade,vUv),pixel,pixel.a)"
			);
		}
	});
});
