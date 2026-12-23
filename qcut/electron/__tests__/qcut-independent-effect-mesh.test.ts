// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	sinkBend,
	sinkTiming,
	wavePhase,
} from "../qcut-independent-effect/layer-mesh.js";
import {
	pairedShaders,
	planeGeometry,
} from "../qcut-independent-effect/layer-vertex.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

function quad() {
	const bytes = Buffer.alloc(12 + 4 * 64 + 12 + 12);
	bytes.write("6e587acf18000000", 0, "hex");
	bytes.writeUInt32LE(64, 8);
	for (const [j, [u, v]] of [
		[0, 0],
		[0, 1],
		[1, 0],
		[1, 1],
	].entries()) {
		const start = j * 64 + 12;
		bytes.writeFloatLE(2 * u - 1, start);
		bytes.writeFloatLE(2 * v - 1, start + 4);
		bytes.writeFloatLE(u, start + 12);
		bytes.writeFloatLE(v, start + 16);
	}
	bytes.write("5f2c286b16000000", 268, "hex");
	bytes.writeUInt32LE(6, 276);
	for (const [i, k] of [0, 2, 1, 1, 2, 3].entries())
		bytes.writeUInt16LE(k, 280 + i * 2);
	return bytes;
}
const shaders = pairedShaders({
	vertex: Buffer.from(`
attribute vec4 a_position;
attribute vec2 attUV;
varying highp vec2 coords[2];
uniform float shrink;
void main(){coords[0]=attUV;coords[1]=1.-attUV;
 gl_Position=vec4(a_position.xy*shrink,0.,1.);
}`),
	fragment: Buffer.from(`
precision highp float;
varying vec2 coords[2];
uniform sampler2D tex;
void main(){gl_FragColor=texture2D(tex,vec2(coords[0].x,coords[1].y));}
`),
	mesh: true,
	replace: { shrink: "qClock.x" },
});
describe("indexed layer surfaces", () => {
	it("sends normalized XY and UV once outside of the per-frame clock", () => {
		const geometry = planeGeometry({ bytes: quad() });
		expect(geometry.points.length).toBe(64);
		expect(geometry.points.readFloatLE(48)).toBe(1);
		expect(geometry.points.readFloatLE(28)).toBe(1);
		const graph = layerGraph({ width: 8, height: 8 });
		graph.stage({ ...shaders, inputs: { tex: 0 }, uniforms: {}, geometry });
		expect(graph.geometry).toEqual([geometry.points, geometry.indices]);
		expect(graph.passes[0].mesh).toEqual({ vertices: 4, indices: 6 });
		expect(JSON.stringify(graph.passes)).not.toContain("Buffer");
		expect(shaders.source).toContain("in vec2 coords[2]");
		expect(shaders.vertex).toMatch(/out\s+vec2 coords\[2\]/);
	});
	it.each([
		0, 3, 12, 268, 270, 280, 291,
	])("rejects truncation at byte %d", (length) => {
		expect(() => planeGeometry({ bytes: quad().subarray(0, length) })).toThrow(
			RangeError
		);
	});
	it("rejects vertex overflow, invalid coordinates and out-of-bound references", () => {
		const bytes = quad();
		bytes.writeUInt32LE(0x7fffffff, 8);
		expect(() => planeGeometry({ bytes })).toThrow(/vertex/);
		bytes.writeUInt32LE(64, 8);
		bytes.writeFloatLE(Number.NaN, 16);
		expect(() => planeGeometry({ bytes })).toThrow(/vertex/);
		bytes.writeUInt16LE(4, 282);
		expect(() => planeGeometry({ bytes })).toThrow(/index/);
	});
	it("requires a vertex program and complete triangles before scheduling a mesh", () => {
		const geometry = planeGeometry({ bytes: quad() });
		const graph = layerGraph({ width: 1, height: 1 });
		const pass = {
			source: shaders.source,
			inputs: { tex: 0 },
			uniforms: {},
			geometry,
		};
		expect(() => graph.stage(pass)).toThrow(/surface/);
		expect(() =>
			graph.stage({
				...pass,
				...shaders,
				geometry: { ...geometry, indices: Buffer.alloc(4) },
			})
		).toThrow(/surface/);
		expect(graph.geometry).toHaveLength(0);
		expect(graph.passes).toHaveLength(0);
	});
	it("keeps light phase continuous when the plate loops", () => {
		expect(wavePhase({ seconds: 0 })).toBe(-50 / 256);
		expect(wavePhase({ seconds: 3 })).toBeCloseTo(-0.3 - 50 / 256);
		expect(wavePhase({ seconds: 5, speed: 0 })).toBe(-50 / 256);
	});
	it("avoids advancing one Bezier step on a long high-speed playback", () => {
		const { initialSpeed, duration } = sinkTiming({ speed: 0.72 });
		const time = (80.625 * initialSpeed) % duration;
		expect(sinkBend({ time, distortion: 0.64 })).toBeCloseTo(-0.22369088, 7);
	});
	it("applies both sides of the asymmetric warp track", () => {
		expect(sinkBend({ time: 1.5 })).toBeCloseTo(-1, 4);
		expect(sinkBend({ time: 1.5, distortion: 1 })).toBeCloseTo(-2, 4);
		expect(sinkBend({ time: 1.1 })).toBeLessThan(0);
		expect(sinkBend({ time: 2.983333 })).toBe(0);
	});
});
it.skipIf(process.platform !== "darwin")(
	"clears uncovered pixels and restores the full-screen quad after indexed draws",
	async () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const layer = graph.stage({
			...shaders,
			inputs: { tex: 0 },
			uniforms: {},
			geometry: planeGeometry({ bytes: quad() }),
			clock: ({ seconds }) => [1 - seconds / 2],
		});
		graph.place({ layer });
		const session = openFrameWorker({
			file: await lumiBinary(),
			width: 4,
			height: 4,
			signal: new AbortController().signal,
			material: {
				textures: [],
				passes: graph.passes,
				extendedClock: true,
				clockSlots: 2,
			},
			pixels: graph.geometry,
			prepare: ({ seconds, duration }) =>
				graph.timing({ time: seconds, seconds, duration }),
		});
		const input = Buffer.alloc(64, 255);
		try {
			expect(
				Buffer.from(await session.draw({ input, seconds: 0, duration: 2 }))
			).toEqual(input);
			const cropped = await session.draw({ input, seconds: 1, duration: 2 });
			expect(cropped[0]).toBe(0);
			expect(cropped[3]).toBe(0);
			expect(cropped[20]).toBe(255);
		} finally {
			await session.close();
		}
	},
	60000
);
