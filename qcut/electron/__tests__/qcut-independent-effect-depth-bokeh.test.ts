import { describe, expect, it } from "vitest";
import {
	bokehFocus,
	portraitBokehGraph,
} from "../qcut-independent-effect/portrait-depth-bokeh.js";
import { PORTRAIT_BOKEH } from "../qcut-independent-effect/portrait-bokeh-preset.js";

describe("depth bokeh", () => {
	it("uses the fifth nearest of 400 samples in a bottom-left face rectangle", () => {
		const bytes = Buffer.alloc(40 * 40 * 4, 255);
		for (let y = 0; y < 20; y++) bytes.fill(90, y * 160, y * 160 + 80);
		bytes.fill(18, 0, 16);
		const frame = {
			bytes,
			width: 40,
			height: 40,
			face: { x: 0, y: 0.5, width: 0.5, height: 0.5, roll: 0 },
		};
		expect(bokehFocus(frame)).toBe(90 / 255);
		bytes.fill(18, 16, 20);
		expect(bokehFocus(frame)).toBe(18 / 255);
	});
	it("falls back to the center on a clipped face and rejects truncated planes", () => {
		const frame = {
			bytes: Buffer.alloc(40 * 40 * 4, 10),
			width: 40,
			height: 40,
		};
		for (let y = 10; y < 30; y++)
			frame.bytes.fill(180, y * 160 + 40, y * 160 + 120);
		expect(bokehFocus(frame)).toBe(180 / 255);
		expect(
			bokehFocus({
				...frame,
				face: { x: 0.98, y: 0, width: 0.5, height: 0.5, roll: 0 },
			})
		).toBe(180 / 255);
		expect(() => bokehFocus({ ...frame, width: 50 })).toThrow(/depth/);
	});
	it("uses depth alone and switches from autofocus to the adjusted range", () => {
		const [profile] = PORTRAIT_BOKEH;
		expect(profile.requiresMatte).toBe(false);
		const options = {
			width: 480,
			height: 640,
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			values: [0.2, 0.5, 0.6, 0.4],
		};
		const { graph, update } = portraitBokehGraph(options);
		expect(graph.passes).toHaveLength(3);
		const [coc, blur] = graph.passes;
		expect(coc).toMatchObject({
			width: 158,
			height: 211,
			inputs: { u_depthTexture: -1 },
			uniforms: { u_colorness: 0.2 },
		});
		expect(blur.uniforms.u_maxCoc).toBeCloseTo(14);
		const plane = { width: 40, height: 40, bytes: Buffer.alloc(6400, 80) };
		const read = () =>
			graph
				.timing({ seconds: 0, duration: 3, time: 0 })
				.readFloatLE(coc.clockSlot * 32);
		update(plane);
		expect(read()).toBeCloseTo(80 / 255);
		update(plane);
		expect(read()).toBeCloseTo(0.43);
		expect(() => portraitBokehGraph({ ...options, shaders: [] })).toThrow(
			/Incomplete/
		);
	});
});
