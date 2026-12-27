// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

const canvas = { width: 4, height: 4 };
const pass = {
	vertex: `#version 410 core
 layout(location=0) in vec2 point;
 layout(location=1) in vec2 color;
 out vec2 tint;
 void main(){gl_Position=vec4(point,0.,1.);tint=color;}`,
	source: `#version 410 core
 in vec2 tint;
 out vec4 pixel;
 void main(){pixel=vec4(tint*.5,0.,.5);}`,
	uniforms: {},
	inputs: {},
	depthClear: "transparent-premultiplied" as const,
};
function overlap() {
	const points = new Float32Array([
		-1, -1, 1, 0, 3, -1, 1, 0, -1, 3, 1, 0, -1, -1, 0, 1, 3, -1, 0, 1, -1, 3, 0,
		1,
	]);
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(new Uint16Array([0, 1, 2, 3, 4, 5]).buffer),
	};
}
describe("premultiplied mesh compositing", () => {
	it("requires an indexed surface and excludes flat alpha and dynamic sizes", () => {
		const graph = layerGraph(canvas);
		const geometry = overlap();
		expect(() => graph.stage(pass)).toThrow();
		expect(() =>
			graph.stage({ ...pass, geometry, sourceAlpha: true })
		).toThrow();
		expect(() => graph.stage({ ...pass, geometry, clockSize: true })).toThrow();
		expect(() =>
			graph.stage({ ...pass, geometry: { ...geometry, instances: 2 } })
		).toThrow();
		graph.stage({ ...pass, geometry });
		expect(graph.passes[0].depthClear).toBe("transparent-premultiplied");
	});
	it.skipIf(process.platform !== "darwin")(
		"accumulates two equal-depth surfaces without multiplying alpha twice",
		async () => {
			const graph = layerGraph(canvas);
			const layer = graph.stage({ ...pass, geometry: overlap() });
			graph.place({ layer });
			const worker = openFrameWorker({
				...canvas,
				file: await lumiBinary(),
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
				const input = Buffer.alloc(64);
				const stamp = { input, seconds: 0, duration: 1 };
				const rendered = await worker.draw(stamp);
				const first = Buffer.from(rendered);
				for (let i = 0; i < first.length; i += 4) {
					expect(Math.abs(first[i] - 64)).toBeLessThanOrEqual(1);
					expect(Math.abs(first[i + 1] - 128)).toBeLessThanOrEqual(1);
					expect(first[i + 2]).toBe(0);
					expect(Math.abs(first[i + 3] - 192)).toBeLessThanOrEqual(1);
				}
				const second = await worker.draw({ ...stamp, seconds: 0.5 });
				expect(Buffer.from(second)).toEqual(first);
			} finally {
				await worker.close();
			}
		},
		60_000
	);
});
