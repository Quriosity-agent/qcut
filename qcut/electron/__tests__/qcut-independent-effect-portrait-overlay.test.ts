// @vitest-environment node
import { describe, it, expect } from "vitest";
import { portraitOverlayGraph } from "../qcut-independent-effect/portrait-overlay.js";
import { PORTRAIT_OVERLAYS } from "../qcut-independent-effect/portrait-overlay-presets.js";
const [vortex, fire, pulse] = PORTRAIT_OVERLAYS;
const settings = {
	width: 480,
	height: 640,
	frameRate: 4,
	values: [],
	script: Buffer.from("waiquan"),
	profile: vortex,
	shaders: [
		Buffer.from(
			"uniform float alphaFactor;void main(){gl_FragColor=vec4(alphaFactor);}"
		),
		Buffer.from("void main(){}"),
	],
};
describe("matte occluded portrait animations", () => {
	it("matches the delayed interval and both native frame rates", () => {
		const graph = portraitOverlayGraph(settings);
		const sequence = Array.from({ length: 8 }, (_, j) => j / 4);
		const indices = ({ at }: typeof graph) =>
			sequence.map((seconds) => {
				const { visible, index } = at({ seconds });
				return visible ? index : -1;
			});
		expect(indices(graph)).toEqual([-1, -1, 3, 7, 11, -1, -1, -1]);
		expect(
			indices(portraitOverlayGraph({ ...settings, profile: fire }))
		).toEqual([-1, -1, 6, 12, 18, 24, -1, -1]);
		expect(indices(portraitOverlayGraph({ ...settings, values: [0] }))).toEqual(
			[-1, -1, -1, 4, 2, 4, 6, 8]
		);
		expect(indices(portraitOverlayGraph({ ...settings, values: [1] }))).toEqual(
			[-1, 8, -1, -1, 3, 11, -1, -1]
		);
	});
	it("keeps Lua speed in double precision at the fire animation boundary", () => {
		for (const [frameRate, frame, index] of [
			[2, 39, 0],
			[4, 79, 0],
			[10, 199, -1],
			[24, 479, 25],
			[30, 599, -1],
		]) {
			const graph = portraitOverlayGraph({
				...settings,
				profile: fire,
				frameRate,
			});
			const sample = graph.at({ seconds: frame / frameRate });
			expect(sample.visible ? sample.index : -1).toBe(index);
		}
	});
	it("keeps the animated sequence behind the matte and changes the hue independently", () => {
		const graph = portraitOverlayGraph({ ...settings, values: [1, 0.75] });
		const [layer, composite] = graph.passes;
		expect(layer.inputs).toEqual({ _MainTex: -2, mattingTex: -1 });
		expect(layer.uniforms._h).toBe(0.75);
		expect(composite.inputs).toEqual({ mainTexture: 0, inputTex: 1 });
		expect(layer.source).toContain("qClock.x");
		const visible = (seconds: number) =>
			graph
				.timing({ seconds, time: seconds, duration: 2 })
				.readFloatLE(layer.clockSlot * 32);
		expect([0, 0.25, 0.75, 0.25].map(visible)).toEqual([0, 1, 0, 1]);
	});
	it("keeps the warm-up free of pulse blur and resets on exact loop boundaries", () => {
		const graph = portraitOverlayGraph({
			...settings,
			profile: pulse,
			script: Buffer.from("handlePostprocessing"),
			values: [0.4],
			shaders: [
				settings.shaders[0],
				Buffer.from("uniform int inputType;uniform vec2 blurStep;"),
				settings.shaders[1],
			],
		});
		expect(graph.passes[0].uniforms._h).toBe(0.4);
		expect(graph.at({ seconds: 14.25 }).index).toBe(0);
		const pass = graph.passes[2];
		expect(pass.inputs).toEqual({ inputImageTexture: 2, oriTexture: 0 });
		const params = (seconds: number) =>
			graph.timing({ seconds, time: seconds, duration: 2 });
		expect(params(0).readFloatLE(pass.clockSlot * 32 + 8)).toBe(1);
		expect(params(0.25).readFloatLE(pass.clockSlot * 32 + 8)).toBe(2);
		expect(params(0.25).readFloatLE(pass.clockSlot * 32)).toBeCloseTo(
			-0.760963738,
			5
		);
	});
	it("rejects invalid clocks, mismatched templates, missing materials and out-of-range controls", () => {
		expect(() => portraitOverlayGraph({ ...settings, frameRate: 0 })).toThrow();
		expect(() =>
			portraitOverlayGraph({ ...settings, script: Buffer.alloc(0) })
		).toThrow();
		expect(() => portraitOverlayGraph({ ...settings, shaders: [] })).toThrow();
		expect(() =>
			portraitOverlayGraph({ ...settings, values: [0.4, 1.01] })
		).toThrow();
	});
});
