// @vitest-environment node
import { topDownSampler } from "../qcut-independent-effect/layer-sampling.js";
import { describe, expect, it } from "vitest";
import {
	dispersionFade,
	dispersionLevels,
	isDispersion,
} from "../qcut-independent-effect/layer-dispersion.js";
import { LAYER_DISPERSION_PRESETS } from "../qcut-independent-effect/layer-dispersion-presets.js";
import { layerCycle } from "../qcut-independent-effect/layer-session.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

describe("focus dispersion", () => {
	it("maps the native lens and keeps sharpness unclipped until after fading", () => {
		expect(isDispersion(LAYER_DISPERSION_PRESETS[0].kind)).toBe(true);
		const plan = dispersionLevels({
			values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84],
		});
		expect(plan.transform).toBeCloseTo(2.268, 6);
		expect(plan.scale).toBeCloseTo(1.4848, 6);
		expect(plan.radius).toBeCloseTo(73.08, 6);
		expect(plan.k1).toBeCloseTo(0.0453163385, 7);
		expect(plan.k2).toBeCloseTo(0.255371958, 7);
		expect(plan.amount).toBeCloseTo(2.1, 6);
		const fade = dispersionFade({ seconds: 74 / 24, duration: 80 / 24 });
		expect(plan.amount * fade).toBeCloseTo(0.932242966, 6);
		expect(plan.transform * fade).toBeCloseTo(1.00682247, 6);
	});
	it("keeps the ten-microsecond trim on the partial repeat", () => {
		expect(layerCycle(LAYER_DISPERSION_PRESETS[0])).toBe(2.99999);
	});
	it("preserves the minimum composition duration on short trims", () => {
		for (const [frames, factor] of [
			[48, 1],
			[60, 0.96184],
			[72, 0.07399],
			[73, 0.07399],
			[96, 0.07399],
		]) {
			expect(
				dispersionFade({ seconds: (frames - 1) / 24, duration: frames / 24 })
			).toBeCloseTo(factor, 4);
		}
		expect(dispersionFade({ seconds: 3, duration: 3 })).toBe(0);
		expect(dispersionFade({ seconds: 9, duration: 5 })).toBe(0);
	});
	it("rejects an inverted adjustment without a matte", () => {
		const graph = layerGraph({ width: 1, height: 1 });
		expect(() =>
			graph.adjust({ background: 0, foreground: 0, invert: true })
		).toThrow(/mask/);
	});
});

it("keeps the edge offsets in material space and flips both lookups", () => {
	const sampler = "u_inputTexture";
	const source =
		"void main(){pixel=texture2D(u_inputTexture, p-d)+texture2D(u_inputTexture,p+d);}";
	const result = topDownSampler({ source, sampler });
	expect(result).toContain("texture(u_inputTexture,vec2(p.x,1.-p.y))");
	expect(result).toContain("sampleUpper( p-d)+sampleUpper(p+d)");
	expect(() => topDownSampler({ source: "void main(){}", sampler })).toThrow(
		/sampler/
	);
	expect(() =>
		topDownSampler({ source: "texture2D(u_inputTexture,p);", sampler })
	).toThrow(/sampler/);
});
