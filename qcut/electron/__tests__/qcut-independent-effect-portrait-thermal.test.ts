// @vitest-environment node
import { describe, expect, it } from "vitest";
import { portraitThermalGraph } from "../qcut-independent-effect/portrait-thermal.js";
import { PORTRAIT_THERMAL } from "../qcut-independent-effect/portrait-thermal-presets.js";

const noop = Buffer.from("void main(){}");
const mix = Array.from(
	{ length: 9 },
	(_, index) => `vec4 c${index}=texture2D(pass${index}, uv0);`
);
const setup = {
	width: 480,
	height: 640,
	values: [],
	shaders: [
		noop,
		noop,
		noop,
		noop,
		Buffer.from(`void main(){${mix.join("")}}`),
		noop,
	],
	script: Buffer.from("self.frameNum = 2"),
	gradient: false,
};

describe("portrait thermal trails", () => {
	it("preserves the previous frame and a nine-sample history at half rate", () => {
		const graph = portraitThermalGraph(setup);
		expect(graph.history).toEqual([
			{ source: 2, depth: 1, stride: 1 },
			{ source: 3, depth: 9, stride: 2 },
		]);
		const [colors, grab, delay, trail, horizontal, vertical] = graph.passes;
		for (const pass of [colors, trail, horizontal, vertical])
			expect([pass.width, pass.height]).toEqual([180, 320]);
		for (const pass of [grab, delay])
			expect([pass.width, pass.height]).toEqual([120, 160]);
		expect(delay.history).toEqual({ last: { cache: 0, age: 1 } });
		expect(trail.history).toMatchObject({
			previous: { cache: 0, age: 1 },
			pass0: { cache: 1, age: 9 },
			pass8: { cache: 1, age: 1 },
		});
		expect(trail.uniforms).toMatchObject({
			uniAlphaCurrent: 0.15,
			uniAlpha0: 0.05,
			uniAlpha8: 0.14,
		});
		expect(trail.source).toContain("qClock.x<17.");
	});
	it("advances on accepted frames, holds repeats and restarts after seeks", () => {
		const graph = portraitThermalGraph(setup);
		const offset = graph.passes[3].clockSlot * 32;
		const stamps = [0, 2, 2, 1, 2, 0, 2].map((change, index) => {
			const seconds = [0, 0.25, 0.5, 0.5, 0.75, 0, 0.25][index];
			const data = graph.historyTiming({ seconds, duration: 2, change });
			return [data.readFloatLE(offset), data.readFloatLE(offset + 4)];
		});
		expect(stamps).toEqual([
			[0, 0],
			[1, 1],
			[2, 0],
			[2, 0],
			[3, 1],
			[0, 0],
			[1, 1],
		]);
	});
	it("binds the gradient only to the second palette and keeps both controls independent", () => {
		expect(
			PORTRAIT_THERMAL.map((profile) =>
				profile.images.map(({ width, height }) => [width, height])
			)
		).toEqual([
			[[512, 512]],
			[
				[512, 512],
				[180, 1],
			],
		]);
		const fixed = portraitThermalGraph(setup).passes;
		expect(fixed[0].inputs).not.toHaveProperty("colTexture");
		expect(fixed[0].uniforms).toHaveProperty("u_AlbedoColor3");
		expect(fixed[6].uniforms).toMatchObject({
			alpha: 1,
			how: PORTRAIT_THERMAL[0].secondaryDefault,
			light: 1.6,
		});
		const gradient = portraitThermalGraph({
			...setup,
			gradient: true,
			values: [0.5, 0],
		}).passes;
		expect(gradient[0].inputs).toMatchObject({
			mattingImageTexture: -1,
			colTexture: -3,
		});
		expect(gradient[6].inputs).toMatchObject({
			maskTexture: -1,
			filiterTexture: -2,
		});
		expect(gradient[6].uniforms).toMatchObject({
			alpha: 0.5,
			how: 0,
			light: 1.5,
		});
	});
	it("rejects invalid controls and incompatible trail materials", () => {
		for (const overrides of [
			{ width: 0 },
			{ height: 1.5 },
			{ values: [Number.NaN] },
			{ values: [1, -0.1] },
			{ values: [1.1] },
			{ script: noop },
			{ shaders: [] },
			{ shaders: Array.from({ length: 6 }, () => noop) },
		]) {
			expect(() => portraitThermalGraph({ ...setup, ...overrides })).toThrow();
		}
	});
});
