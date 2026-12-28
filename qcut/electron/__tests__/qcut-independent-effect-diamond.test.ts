import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	diamondBokeh,
	diamondClock,
	diamondControls,
} from "../qcut-independent-effect/face-diamond.js";
import { maskClipIndex } from "../qcut-independent-effect/face-mask-worker.js";
import { DIAMOND_BOKEH } from "../qcut-independent-effect/face-diamond-preset.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

describe("diamond highlight video", () => {
	const controls = effectControls({ profile: DIAMOND_BOKEH }).map(
		({ defaultValue }) => defaultValue
	);
	it("holds the preceding decoded frame across exact 30Hz boundaries, seeks and wrapping", () => {
		const { clip } = DIAMOND_BOKEH;
		if (!clip) throw new Error("Missing packed texture.");
		const index = (seconds: number) => maskClipIndex({ seconds, clip });
		expect([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 0.5].map(index)).toEqual([
			0, 6, 13, 21, 28, 36, 43, 51, 13,
		]);
		expect(Array.from({ length: 8 }, (_, j) => index(j / 24))).toEqual([
			0, 0, 1, 2, 3, 5, 6, 7,
		]);
		expect(index(clip.frames / clip.fps)).toBe(0);
		expect(() => index(-0.1)).toThrow(RangeError);
	});
	it("times the packed video, noise, and optical opening independently", () => {
		const effect = diamondControls({ controls });
		expect(effect.density).toBeCloseTo(8.4198866);
		expect(effect.threshold).toBeCloseTo(0.8);
		expect(effect.noiseSize).toBeCloseTo(0.71875);
		const clock = diamondClock(effect);
		const frame = { seconds: 0.25, time: 0.25, duration: 2 };
		expect(clock.composite(frame)[0]).toBeCloseTo(0.910714);
		expect(clock.composite(frame)[3]).toBeCloseTo(0.716393);
		expect(clock.zoom(frame)[0]).toBeCloseTo(0.761937);
		expect(clock.composite({ ...frame, seconds: 9, duration: 12 })).toEqual([
			0.25, 12, 90, 0,
		]);
	});
	it("reads the full matte and the packed clip as distinct sources before the four lens passes", () => {
		const width = 1080,
			height = 1920;
		const graph = layerGraph({ width, height });
		const shaders = DIAMOND_BOKEH.shaders.map(() =>
			Buffer.from("void main(){}")
		);
		diamondBokeh({ width, height, graph, controls, shaders, coverage: -3 });
		const plate = graph.passes.find((p) => p.inputs._MainTex !== undefined);
		expect(plate?.inputs._MainTex).toBe(-13);
		expect(graph.passes[0].inputs.maskTex).toBe(-12);
		expect(graph.passes[1].inputs.mattingTexture).toBe(-12);
		expect(
			graph.passes
				.filter((p) => p.inputs.sucaiTex !== undefined)
				.map((p) => p.width)
		).toEqual([540, 540, 540, 1080]);
		expect(
			graph.passes.filter((p) => Array.isArray(p.uniforms.u_blurAdjust))
		).toHaveLength(6);
	});
});
