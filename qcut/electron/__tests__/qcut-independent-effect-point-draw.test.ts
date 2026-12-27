// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

const size = { width: 4, height: 4 };
const pass = {
	vertex: `#version 410 core
void main() {
 int p=gl_VertexID;
 vec2 xy=vec2(p%4,p/4);
 gl_Position=vec4((xy+0.5)/2.0-1.0,0.0,1.0);
 gl_PointSize=1.0;
}`,
	source: `#version 410 core
out vec4 pixel;
void main(){pixel=vec4(1.,0.,0.,.5);}`,
	inputs: {},
	uniforms: {},
};

describe("procedural particle draws", () => {
	it("requires a vertex program and respects the pass dimensions", () => {
		const graph = layerGraph(size);
		for (const pointCount of [-1, 0, 1.5, NaN, Infinity, 5]) {
			expect(() =>
				graph.stage({ ...pass, width: 2, height: 2, pointCount })
			).toThrow("Invalid procedural point count.");
		}
		expect(() =>
			graph.stage({ ...pass, vertex: undefined, pointCount: 1 })
		).toThrow();
		expect(() =>
			graph.stage({ ...pass, sourceAlpha: true, pointCount: 1 })
		).toThrow();
		expect(() =>
			graph.stage({ ...pass, pointCount: 4, depthClear: "transparent" })
		).toThrow();
		graph.stage({ ...pass, pointCount: 16 });
		expect(graph.passes).toHaveLength(1);
		expect(graph.passes[0].pointCount).toBe(16);
		expect(graph.geometry).toHaveLength(0);
	});
	it.skipIf(process.platform !== "darwin")(
		"draws generated points over a cleared attachment on successive frames",
		async () => {
			const graph = layerGraph(size);
			graph.stage({ ...pass, pointCount: 5 });
			const worker = openFrameWorker({
				...size,
				file: await lumiBinary(),
				signal: new AbortController().signal,
				material: {
					textures: [],
					passes: graph.passes,
					extendedClock: true,
					clockSlots: graph.clockSlots,
				},
				pixels: [],
				prepare: () => graph.timing({ seconds: 0, duration: 1, time: 0 }),
			});
			try {
				const frame = { input: Buffer.alloc(64, 255), seconds: 0, duration: 1 };
				const first = Buffer.from(await worker.draw(frame));
				const last = Buffer.from(await worker.draw({ ...frame, seconds: 0.2 }));
				expect(last).toEqual(first);
				let visible = 0;
				for (let i = 0; i < first.length; i += 4) {
					if (first[i] === 0) {
						expect(first.readUInt32LE(i)).toBe(0);
						continue;
					}
					visible++;
					expect(first[i]).toBeGreaterThanOrEqual(127);
					expect(first[i]).toBeLessThanOrEqual(128);
					expect(first[i + 1] + first[i + 2]).toBe(0);
					expect(first[i + 3]).toBe(64);
				}
				expect(visible).toBe(5);
			} finally {
				await worker.close();
			}
		},
		60000
	);
});
