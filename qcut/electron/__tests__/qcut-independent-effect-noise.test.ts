// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	glitchGraph,
	glitchWindow,
} from "../qcut-independent-effect/layer-noise.js";

const tracks = [
	"LumiChromaticAberration_45-effect0#offsetX",
	"LumiChromaticAberration_45-effect0#offsetY",
	"LumiTurbulentNoise_33-effect0#offset_y",
	"LumiTurbulentNoise_33-effect0#scale_y",
];
const data = {
	width: 721,
	height: 1281,
	materials: Array.from({ length: 4 }, () => Buffer.from("varying vec2 uv0;")),
	animation: Buffer.from(
		"local ae_keyframes={" +
			tracks
				.map(
					(name) =>
						"['" + name + "#number']={{{0,0,1,1},{0,1},{{0},{1}},{6417},{1}}}"
				)
				.join(",") +
			"}"
	),
};
describe("Lumi color glitch", () => {
	it("treats the four displacement intervals as half-open", () => {
		for (const time of [0, 0.75, 1.5, 2.25]) {
			expect(glitchWindow({ time })).toBe(true);
			expect(glitchWindow({ time: time + 0.31249 })).toBe(true);
			expect(glitchWindow({ time: time + 0.3125 })).toBe(false);
		}
	});
	it("keeps the full-size map below both layers and exposes the original outside the warp", () => {
		const graph = glitchGraph(data);
		const [, noise, field, bg, split, warp, last] = graph.passes;
		expect(noise).toMatchObject({
			width: 360,
			height: 640,
			uniforms: { u_type: 0, u_cycle: 300 },
		});
		expect(field.inputs).toMatchObject({ inputImageTexture: 2 });
		expect(bg.inputs).toMatchObject({ foreground: 0 });
		expect(split.inputs).toMatchObject({ foreground: 1 });
		expect(warp.inputs).toEqual({
			u_InputTexture: 5,
			u_horizontalImage: 3,
			u_verticalImage: 3,
		});
		expect(last.inputs).toEqual({ original: 0, rendered: 6 });
	});
	it("reconstructs chroma and warp independently on a backward seek", () => {
		const graph = glitchGraph(data);
		function sample({ time }: { time: number }) {
			const packet = graph.timing({ seconds: time, time, duration: 3 });
			return [
				packet.readFloatLE(0),
				packet.readFloatLE(32 + 12),
				packet.readFloatLE(32 * 5),
			];
		}
		const first = sample({ time: 0 });
		const [chroma, scale, amount] = sample({ time: 0.5 });
		// Lumi takes the center of the final interval after ten bisections.
		const t = 0.5 + 1 / 2048;
		const midpoint = t * t * (3 - 2 * t);
		expect(chroma).toBe(Math.fround(midpoint * 0.2));
		expect(scale).toBe(Math.fround(midpoint * 10));
		expect(amount).toBe(0);
		expect(first[2]).toBeCloseTo(0.47);
		expect(sample({ time: 0 })).toEqual(first);
	});
});
