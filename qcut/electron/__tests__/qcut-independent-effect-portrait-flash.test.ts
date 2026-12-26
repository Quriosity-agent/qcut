import { describe, it, expect } from "vitest";
import {
	flashEnvelope,
	silhouetteFlash,
} from "../qcut-independent-effect/portrait-flash.js";
const script = Buffer.from(`local ae_attribute={
 ADBE_Opacity_0_0={{{0,0,1,1},{7,44},{{100},{100}}}}
}`);
describe("silhouette pulse", () => {
	it("keeps palette changes deterministic on forward and reverse seeks", () => {
		const clock = flashEnvelope({ script, values: [] });
		expect(clock({ seconds: 0 })).toEqual([0, 0, 0]);
		const first = clock({ seconds: 0.25 });
		expect(first).toEqual([expect.closeTo(0.334079832, 6), 1, 0.8]);
		expect(clock({ seconds: 1.5 })[0]).toBeCloseTo(0.423764974, 6);
		expect(clock({ seconds: 0.25 })).toEqual(first);
		const fixed = flashEnvelope({ script, values: [0.33, 0.25, 0, 0.6, 0.4] });
		expect(fixed({ seconds: 0.25 })).toEqual([0.25, 0.6, 0.4]);
	});
	it("starts wide on the first upload and preserves the narrow band on subsequent frames", () => {
		const graph = silhouetteFlash({
			script,
			width: 481,
			height: 645,
			values: [],
			shaders: Array.from({ length: 4 }, () =>
				Buffer.from("uniform int GLOWSAMPLE; varying vec2 uv0;")
			),
		});
		const t = { seconds: 0.25, duration: 4, time: 0.25 };
		const first = graph.timing(t),
			second = graph.timing(t);
		const radii = (timing: Buffer) =>
			graph.passes.slice(1, 5).map((p) => timing.readFloatLE(p.clockSlot * 32));
		expect(radii(first)).toEqual([20, 20, 100, 100]);
		expect(radii(second)).toEqual([20, 20, 67, 67]);
		expect(graph.passes[1]).toMatchObject({
			width: 240,
			height: 322,
			inputs: { u_InputTex: 1 },
		});
		expect(graph.passes[3].inputs).toEqual({ u_InputTex: 1 });
		expect(graph.passes[5].inputs).toEqual({
			inputTex: 0,
			matTex: 3,
			matBlurTex: 5,
			brightColorTex: -2,
		});
	});
});
