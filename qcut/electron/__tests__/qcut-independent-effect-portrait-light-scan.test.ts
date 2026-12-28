import { describe, expect, it } from "vitest";
import { lightScanGraph } from "../qcut-independent-effect/portrait-light-scan.js";
import { parsingGraph } from "../qcut-independent-effect/portrait-parsing.js";

const canvas = { width: 1080, height: 1920 };
const shaders = [
	"uniform float iTime; void main(){fragColor = vec4(uv, iTime, 1.);}",
	"void main(){fragColor=vec4(0.);}",
	"void main(){fragColor=vec4(1.);}",
	"uniform sampler2D lastTexture; void main(){fragColor=texture( lastTexture, uv );}",
	"void main(){fragColor=vec4(uv,0.,1.);}",
].map((body) =>
	Buffer.from(
		["#version 300 es", "in vec2 uv;", "out vec4 fragColor;", body].join("\n")
	)
);

describe("depth scan and clothing materials", () => {
	it("binds the depth stream before the palettes and blurs only the scan", () => {
		const graph = lightScanGraph({
			...canvas,
			values: [0.5, 0.25, 0.75, 0.9],
			shaders,
		});
		const [scan, ...rest] = graph.passes;
		expect(graph.passes).toHaveLength(9);
		expect(scan.inputs).toEqual({
			inputTexture: 0,
			depthTexture: -1,
			colorbar1: -2,
			colorbar2: -3,
			colorbar3: -4,
		});
		expect(scan.uniforms).toMatchObject({
			color: 0.9,
			iResolution: [1080, 1920],
			speed: 1.625 * 3.333,
		});
		expect(scan.source).toContain("#define uv vUv");
		expect(scan.source).toContain("#define fragColor pixel");
		expect(scan.source).toContain("#define iTime (qClock.x)");
		for (const [index, pass] of rest.slice(0, 6).entries()) {
			const strength = index < 2 ? 1 : 1.75;
			expect(pass.inputs).toEqual({ inputTexture: index + 1 });
			expect(pass).toMatchObject({
				width: 540,
				height: 960,
				uniforms: {
					texWOffset: index % 2 === 0 ? strength / 540 : 0,
					texHOffset: index % 2 === 0 ? 0 : strength / 960,
				},
			});
		}
		expect(graph.history).toEqual([{ source: 8, depth: 1, stride: 1 }]);
		expect(graph.passes[7]).toMatchObject({
			inputs: { curTexture: 1, curblurTexture: 7 },
			history: { lastTexture: { cache: 0, age: 1 } },
			uniforms: { history_rate: 0.8, scan_glow_shiness: 1.3 },
		});
		expect(graph.passes[8].inputs).toEqual({ inputTexture: 0, curTexture: 8 });
	});
	it("mutes the first history read after startup and every rewind", () => {
		const graph = lightScanGraph({ ...canvas, values: [], shaders });
		const trail = graph.passes[7];
		expect(trail.source).toContain("qClock.x * texture(lastTexture, uv)");
		const step = ({ seconds, change }: { seconds: number; change: number }) =>
			graph
				.historyTiming({ seconds, change, duration: 3 })
				.readFloatLE(trail.clockSlot * 32);
		expect(step({ seconds: 1, change: 0 })).toBe(0);
		expect(step({ seconds: 1, change: 1 })).toBe(0);
		expect(step({ seconds: 1.04, change: 2 })).toBe(1);
		expect(step({ seconds: 1.04, change: 1 })).toBe(1);
		expect(step({ seconds: 0.5, change: 0 })).toBe(0);
		expect(() =>
			lightScanGraph({ ...canvas, values: [], shaders: shaders.slice(1) })
		).toThrow(/Incomplete/);
	});
	it("separates the two half-resolution masks from the static palette and uses the seek clock", () => {
		const graph = parsingGraph({ ...canvas, values: [1, 0.375] });
		const stamp = graph.timing({ seconds: 1 / 24, duration: 4, time: 60 });
		expect(graph.passes[0].inputs).toEqual({
			scene: 0,
			parts: -1,
			palette: -2,
		});
		expect(stamp.readFloatLE(0)).toBeCloseTo(0.083334, 7);
		expect(stamp.readFloatLE(4)).toBe(0.75);
	});
});
