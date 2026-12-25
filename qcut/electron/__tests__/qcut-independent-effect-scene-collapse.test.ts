// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	collapseGeometry,
	collapseAtlas,
} from "../qcut-independent-effect/collapse-geometry.js";
import {
	collapseLighting,
	collapseTime,
} from "../qcut-independent-effect/scene-collapse.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

function fixture() {
	const indices = 12 + 4944 * 40;
	const model = Buffer.alloc(indices + 12 + 7614 * 2);
	model.write("6e587acf18000000", 0, "hex");
	model.writeUInt32LE(49440, 8);
	model.write("5f2c286b16000000", indices, "hex");
	model.writeUInt32LE(7614, indices + 8);
	return { model, indices };
}
describe("collapse vertex animation", () => {
	it("keeps the untouched clock distinct from an explicit slider value", () => {
		expect(collapseTime({ seconds: 1.5 })).toEqual({ time: 1.5, frame: 45 });
		expect(collapseTime({ seconds: 1.5, speed: 0.5 })).toEqual({
			time: 0.75,
			frame: 45,
		});
		expect(collapseTime({ seconds: 1.5, speed: 1 })).toEqual({
			time: 1.5,
			frame: 0,
		});
		expect(collapseTime({ seconds: 5, speed: 0 })).toEqual({
			time: 0,
			frame: 0,
		});
		expect(collapseTime({ seconds: 1 / 12 }).frame).toBeCloseTo(2.49999, 6);
	});
	it("keeps both UV pairs and the float position at the same vertex index", () => {
		const { model, indices } = fixture();
		const second = 12 + 40;
		model.writeFloatLE(-0.125, second);
		model.writeFloatLE(0.25, second + 24);
		model.writeFloatLE(0.75, second + 32);
		model.writeUInt16LE(1, indices + 12);
		const { positions, geometry } = collapseGeometry({ model });
		expect(geometry.indices.readUInt16LE(0)).toBe(1);
		expect(positions.readFloatLE(12)).toBe(-0.125);
		expect(geometry.points.readFloatLE(16)).toBe(0.25);
		expect(geometry.points.readFloatLE(24)).toBe(0.75);
	});
	it("rejects missing data, non-finite coordinates and invalid triangle indices", () => {
		const { model, indices } = fixture();
		expect(() => collapseGeometry({ model: model.subarray(0, -1) })).toThrow(
			/mesh/
		);
		model.writeFloatLE(Number.NaN, 12);
		expect(() => collapseGeometry({ model })).toThrow(/vertex/);
		model.writeFloatLE(0, 12);
		model.writeUInt16LE(4944, indices + 12);
		expect(() => collapseGeometry({ model })).toThrow(/index/);
	});
	it("keeps the packed RGB16F payload byte-exact", () => {
		const size = 512 * 1024 * 6;
		const bytes = Buffer.alloc(size + 32);
		expect(() => collapseAtlas({ bytes })).toThrow(/atlas/);
		bytes.writeUInt32LE(size, 16);
		bytes.writeUInt16LE(0x3800, 32);
		expect(collapseAtlas({ bytes }).readUInt16LE(0)).toBe(0x3800);
		expect(collapseAtlas({ bytes }).length).toBe(size);
	});
});
it.skipIf(process.platform !== "darwin")(
	"wraps top-edge UVs and keeps the first coplanar surface in the resolve",
	async () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const points = Buffer.from(
			new Float32Array([-1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0]).buffer
		);
		const indices = Buffer.from(new Uint16Array([0, 2, 1, 0, 1, 2]).buffer);
		const layer = graph.stage({
			vertex: `#version 410 core
layout(location=0) in vec2 pos;
void main(){gl_Position=vec4(pos,0.,1.);}`,
			source: collapseLighting({
				bytes: Buffer.from(`void main(){
 vec2 _p1 = vec2(1., 0.);
 _p1 = fract(_p1);
 gl_FragDepth=.25;
 pixel=gl_FrontFacing?vec4(_p1.y,_p1.x,0,.5):vec4(0,0,1,1);
}`),
			}),
			geometry: { points, indices },
			depthClear: "transparent-msaa4",
			inputs: {},
			uniforms: {},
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
				clockSlots: graph.clockSlots,
			},
			pixels: graph.geometry,
			prepare: ({ seconds, duration }) =>
				graph.timing({ seconds, duration, time: seconds }),
		});
		try {
			const out = await session.draw({
				input: Buffer.alloc(64),
				seconds: 0,
				duration: 1,
			});
			// A diagonal can cover different sample positions on different GPUs.
			// Each of the four samples contributes 1/4 of the source-alpha blend.
			const counts = { empty: 0, partial: 0, full: 0 };
			for (let i = 0; i < out.length; i += 4) {
				const samples = out[i] / 32;
				expect([0, 1, 2, 3, 4]).toContain(samples);
				expect(Array.from(out.subarray(i, i + 4))).toEqual([
					32 * samples,
					0,
					0,
					16 * samples,
				]);
				if (samples === 4) counts.full++;
				else if (samples === 0) counts.empty++;
				else counts.partial++;
			}
			expect(counts).toEqual({ empty: 6, partial: 4, full: 6 });
		} finally {
			await session.close();
		}
	},
	60000
);
