// @vitest-environment node
import { describe, it, expect } from "vitest";
import { circularBokeh } from "../qcut-independent-effect/layer-circular-bokeh.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { isAperture } from "../qcut-independent-effect/layer-aperture.js";

function bokehGraph({
	lights,
}: {
	lights?: { noise: number; filter: number };
}) {
	const size = { width: 320, height: 180 };
	const graph = layerGraph(size);
	const bytes = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
	circularBokeh({
		...size,
		graph,
		lights,
		layer: 0,
		materials: [bytes, bytes, bytes, bytes],
		strength: ({ time }) => (time === 0 ? 10 : 0),
	});
	return graph;
}
describe("variable resolution aperture", () => {
	it("prefilters highlights at input size and truncates only the circle target", () => {
		const graph = bokehGraph({ lights: { noise: -1, filter: -2 } });
		expect(isAperture("dream-opening")).toBe(true);
		expect(graph.passes).toHaveLength(4);
		expect(graph.passes[1].inputs).toEqual({
			u_inputTex: 1,
			noiseTex: -1,
			darkFilterTex: -2,
		});
		expect(graph.passes[2].clockSize).toBe(true);
		const start = graph.timing({ seconds: 0, time: 0, duration: 4 });
		expect(start.readFloatLE(0)).toBeCloseTo(7.47053, 4);
		expect(start.readFloatLE(64)).toBeCloseTo(0.664557, 5);
		expect(start.readFloatLE(88)).toBe(222);
		expect(start.readFloatLE(92)).toBe(124);
		const end = graph.timing({ seconds: 1, time: 1, duration: 4 });
		expect(end.readFloatLE(88)).toBe(320);
		expect(end.readFloatLE(92)).toBe(180);
	});
	it("can drive the earlier circle lens without light textures", () => {
		const graph = bokehGraph({});
		expect(graph.passes[1].inputs).toEqual({ u_inputTex: 1 });
		expect(graph.passes[2].uniforms).toMatchObject({
			u_quality: 1,
			u_lightIns: 1,
		});
	});
});
