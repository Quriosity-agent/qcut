// @vitest-environment node
import { describe, it, expect } from "vitest";
import { portraitEdgeGraph } from "../qcut-independent-effect/portrait-edge.js";
import { PORTRAIT_EDGES } from "../qcut-independent-effect/portrait-edge-presets.js";
const setup = {
	width: 480,
	height: 640,
	values: [],
	shaders: Array.from({ length: 3 }, () =>
		Buffer.from("uniform float alpha;void main(){gl_FragColor=vec4(alpha);}")
	),
};
describe("masked outline and background trail", () => {
	it("samples the authored edge kernel while applying shifts and mask in source space", () => {
		const kind = "rgb-outline";
		const graph = portraitEdgeGraph({
			...setup,
			kind,
			values: [1, 0, 0.75],
			shaders: setup.shaders.slice(0, 2),
		});
		const [edge, output] = graph.passes;
		expect(edge.uniforms).toMatchObject({
			width: [0.5, 0.5],
			imageWidth: 720,
			imageHeight: 1280,
		});
		expect(output.inputs).toEqual({
			inputImageTexture: 0,
			edgeTexture: 1,
			bodyMaskTexture: -1,
		});
		expect(output.uniforms).toMatchObject({
			horzIntensity: -1,
			vertIntensity: 0.5,
			inputWidth: 480,
			inputHeight: 640,
		});
		expect(output.source).toContain("qClock.x");
		const values = [0, 0.125, 0.25, 0.375, 0.5, 0.125].map((seconds) =>
			graph
				.timing({ seconds, duration: 2, time: seconds })
				.readFloatLE(output.clockSlot * 32)
		);
		expect(values).toEqual([0, 0.5, 1, 0.5, 0, 0.5]);
	});
	it("splits the radius across two passes and restores foreground pixels last", () => {
		const kind = "backdrop-trail";
		const graph = portraitEdgeGraph({ ...setup, kind, values: [0.7, 0.6] });
		const [blur, trail, output] = graph.passes;
		expect([blur.width, blur.height, trail.width, trail.height]).toEqual([
			192, 256, 192, 256,
		]);
		expect(blur.uniforms).toMatchObject({
			baseTexWidth: 480,
			GlowRange: 7,
			y_indez: 40 / 7,
		});
		expect(trail.uniforms).toMatchObject({
			GlowRange: 6,
			y_indez: 1,
			alpha: 0.6,
		});
		expect(output.inputs).toEqual({
			inputImageTexture1: 2,
			oriTexture1: 0,
			mattingTexture1: -1,
		});
		const centered = portraitEdgeGraph({ ...setup, kind, values: [0.5] });
		expect(centered.passes[0].uniforms).toMatchObject({
			GlowRange: 0.5,
			y_indez: 0,
		});
	});
	it("pins two distinct templates and rejects invalid controls or missing passes", () => {
		expect(PORTRAIT_EDGES.map((p) => p.kind)).toEqual([
			"rgb-outline",
			"backdrop-trail",
		]);
		const kind = "backdrop-trail";
		for (const value of [Number.NaN, 1.1, -0.01])
			expect(() =>
				portraitEdgeGraph({ ...setup, kind, values: [value] })
			).toThrow();
		expect(() => portraitEdgeGraph({ ...setup, kind, shaders: [] })).toThrow();
	});
});
