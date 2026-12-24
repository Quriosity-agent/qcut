// @vitest-environment node
import { expect, it, describe } from "vitest";
import {
	haloImages,
	haloLevels,
	isHalo,
} from "../qcut-independent-effect/layer-halo.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { filmLut } from "../qcut-independent-effect/layer-film-lut.js";
import { LAYER_HALO_PRESETS } from "../qcut-independent-effect/layer-halo-presets.js";

const params = { layer: 0, table: -1 };
const bytes = Buffer.from(
	"uniform float uniAlpha;texture2D(filterTex, _229)+texture2D(filterTex, _232)"
);
describe("two-strip rainbow lighting", () => {
	it("floors the authored time before the two image decoders advance together", () => {
		expect(isHalo("rainbow-halo")).toBe(true);
		expect(
			LAYER_HALO_PRESETS[0].streams.map((s) => [s.fps, s.strips[0].frames])
		).toEqual([
			[30, 68],
			[30, 68],
		]);
		expect(haloImages({ time: 0 })).toEqual([0, 0]);
		expect(haloImages({ time: 4.99 / 30 })).toEqual([4, 4]);
		expect(haloImages({ time: 5 / 30 })).toEqual([5, 5]);
		expect(haloImages({ time: 2.266667 })).toEqual([67, 67]);
	});
	it("keeps the material scale apart from its catalog setting and preserves zero", () => {
		expect(haloLevels({ values: [] }).scale).toBeCloseTo(0.9);
		expect(haloLevels({ values: [0, 0, 0, 0, 0, 0] })).toEqual({
			scale: 0,
			filter: 0,
			animation: 0,
		});
		expect(haloLevels({ values: [1, 1, 1, 0.42, 0.48, 0.84] })).toEqual({
			scale: 0.63,
			filter: 0.48,
			animation: 0.84,
		});
	});
	it("binds both LUT taps and changes filter strength after startup", () => {
		const graph = layerGraph({ width: 1920, height: 1080 });
		filmLut({
			graph,
			...params,
			bytes,
			amount: ({ seconds }) => (seconds === 0 ? 0.5 : 0.48),
		});
		const pass = graph.passes[0];
		expect(pass.source).toContain("1.-_229.y");
		expect(pass.source).toContain("1.-_232.y");
		expect(pass.source).toContain("#define uniAlpha (qClock.x)");
		expect(
			graph.timing({ seconds: 0, time: 0, duration: 3 }).readFloatLE(0)
		).toBe(0.5);
		expect(
			graph.timing({ seconds: 2.266667, time: 0, duration: 3 }).readFloatLE(0)
		).toBeCloseTo(0.48);
	});
	it("rejects duplicate or missing table coordinates", () => {
		for (const invalid of ["", bytes.toString().replace("_232", "_229")]) {
			const graph = layerGraph({ width: 480, height: 640 });
			expect(() =>
				filmLut({ graph, ...params, bytes: Buffer.from(invalid), amount: 0.6 })
			).toThrow("Unexpected film");
		}
	});
});
