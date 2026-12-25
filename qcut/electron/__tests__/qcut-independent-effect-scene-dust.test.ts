// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dustGrid } from "../qcut-independent-effect/scene-dust.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

function particles({ instances }: { instances?: number }) {
	return {
		vertex: `#version 410 core
  layout(location=0) in vec2 pos;
  flat out int instanceIndex;
  void main(){
    instanceIndex=gl_InstanceID;
    gl_Position=vec4(.5*pos.x-.5+float(gl_InstanceID),pos.y,0.,1.);
  }`,
		source: `#version 410 core
  flat in int instanceIndex;
  out vec4 pixel;
  void main(){
    pixel=instanceIndex==0?vec4(1,0,0,1):vec4(0,0,1,.5);
  }`,
		inputs: {},
		uniforms: {},
		geometry: {
			points: Buffer.from(
				new Float32Array([-1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0, 1, 1, 0, 0])
					.buffer
			),
			indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
			instances,
		},
		depthClear: "particles" as const,
	};
}
describe("instanced dust", () => {
	it("normalizes the shorter side before truncating the particle count", () => {
		expect(dustGrid({ width: 1920, height: 1080 })).toEqual({
			normalW: 320,
			normalH: 180,
			instances: 28223,
		});
		expect(dustGrid({ width: 720, height: 1280 })).toEqual({
			normalW: 180,
			normalH: 320,
			instances: 28223,
		});
		expect(dustGrid({ width: 400, height: 400 }).instances).toBe(15875);
		expect(() => dustGrid({ width: 1, height: 65536 })).toThrow(/grid/);
		expect(() => dustGrid({ width: 0, height: 1 })).toThrow(/dimensions/);
	});
	it("rejects unbounded or ambiguous draws without queuing a partial stage", () => {
		const graph = layerGraph({ width: 4, height: 4 });
		for (const instances of [undefined, 0, -1, 1.5, 262145, Number.NaN]) {
			expect(() => graph.stage(particles({ instances }))).toThrow(/instances/);
		}
		const pass = particles({ instances: 4 });
		expect(() => graph.stage({ ...pass, depthClear: "transparent" })).toThrow(
			/instances/
		);
		expect(() =>
			graph.stage({
				...pass,
				geometry: { ...pass.geometry, indices: Buffer.alloc(18) },
			})
		).toThrow(/instances/);
		expect(graph.geometry).toHaveLength(0);
		expect(graph.passes).toHaveLength(0);
	});
	it("serializes just one quad for the whole grid", () => {
		const graph = layerGraph({ width: 1920, height: 1080 });
		graph.stage(particles({ instances: 28223 }));
		expect(graph.passes[0].mesh).toEqual({
			vertices: 4,
			indices: 6,
			instances: 28223,
		});
		expect(graph.geometry.map((b) => b.length)).toEqual([64, 12]);
	});
});
it.skipIf(process.platform !== "darwin")(
	"renders each instance once and restores the normal quad blend state",
	async () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const layer = graph.stage(particles({ instances: 2 }));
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
			expect(Array.from(out.slice(0, 4))).toEqual([255, 0, 0, 255]);
			expect(Array.from(out.slice(12, 14))).toEqual([0, 0]);
			expect(out[14]).toBeCloseTo(128, -1);
			expect(out[15]).toBeCloseTo(64, -1);
		} finally {
			await session.close();
		}
	},
	60000
);
