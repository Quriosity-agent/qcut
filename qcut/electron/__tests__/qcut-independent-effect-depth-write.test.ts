// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	layerGraph,
	layerShader,
} from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

const canvas = { width: 4, height: 4 };
const pass = {
	vertex: `#version 410 core
 layout(location=0) in vec2 point;
 layout(location=1) in vec2 attributes;
 flat out float tint;
 void main(){gl_Position=vec4(point,attributes.x,1.);tint=attributes.y;}`,
	source: `#version 410 core
 flat in float tint;
 out vec4 pixel;
 void main(){pixel=vec4(float(tint==0.),float(tint==1.),float(tint==2.),1.);}`,
	uniforms: {},
	inputs: {},
	depthClear: "transparent-replace" as const,
};
function overlap({
	depthWriteIndices,
	wide = false,
}: {
	depthWriteIndices?: number;
	wide?: boolean;
} = {}) {
	const points = new Float32Array(4 * (wide ? 65537 : 12));
	const indices = wide ? new Uint32Array(12) : new Uint16Array(12);
	for (const [i, z] of [0, -0.75, -0.5, 0.25].entries()) {
		for (const [k, xy] of [
			[-1, -1],
			[3, -1],
			[-1, 3],
		].entries()) {
			const slot = 3 * i + k;
			const index = wide && slot === 11 ? 65536 : slot;
			indices[slot] = index;
			points.set([...xy, z, i], 4 * index);
		}
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
		indexBytes: wide ? (4 as const) : undefined,
		depthWriteIndices,
	};
}

describe("depth writes limited to the leading triangles", () => {
	it("keeps regular meshes unchanged and counts indices, independent of byte width", () => {
		const graph = layerGraph(canvas);
		graph.stage({ ...pass, geometry: overlap() });
		graph.stage({ ...pass, geometry: overlap({ depthWriteIndices: 3 }) });
		graph.stage({
			...pass,
			geometry: overlap({ depthWriteIndices: 9, wide: true }),
		});
		expect(graph.passes.map(({ mesh }) => mesh)).toEqual([
			{ vertices: 12, indices: 12 },
			{ vertices: 12, indices: 12, depthWriteIndices: 3 },
			{ vertices: 65537, indices: 12, indexBytes: 4, depthWriteIndices: 9 },
		]);
	});
	it("requires complete triangles on both sides and preserves a rejected graph", () => {
		const graph = layerGraph(canvas);
		for (const depthWriteIndices of [
			-3,
			0,
			1,
			2,
			3.5,
			5,
			10,
			12,
			15,
			NaN,
			Infinity,
		]) {
			expect(() =>
				graph.stage({ ...pass, geometry: overlap({ depthWriteIndices }) })
			).toThrow(RangeError);
		}
		const geometry = overlap({ depthWriteIndices: 3 });
		for (const depthClear of [
			undefined,
			"black",
			"transparent",
			"transparent-premultiplied",
			"transparent-additive",
			"transparent-msaa2",
			"transparent-msaa4",
			"particles",
		] as const) {
			expect(() => graph.stage({ ...pass, geometry, depthClear })).toThrow(
				RangeError
			);
		}
		expect(() =>
			graph.stage({ ...pass, geometry: { ...geometry, instances: 2 } })
		).toThrow(RangeError);
		expect(graph.geometry).toEqual([]);
		expect(graph.passes).toEqual([]);
	});
	it.skipIf(process.platform !== "darwin")(
		"tests later draws against the occluder only and restores depth writes for the next surface",
		async () => {
			const graph = layerGraph(canvas);
			const ordered = graph.stage({
				...pass,
				geometry: overlap({ depthWriteIndices: 3 }),
			});
			const glow = graph.stage({
				...pass,
				geometry: overlap(),
				depthClear: "transparent-additive",
			});
			const nearest = graph.stage({ ...pass, geometry: overlap() });
			const wide = graph.stage({
				...pass,
				geometry: overlap({ depthWriteIndices: 3, wide: true }),
			});
			graph.stage({
				inputs: { ordered, glow, nearest, wide },
				uniforms: {},
				source: layerShader({
					body: `
 uniform sampler2D ordered,glow,nearest,wide;
 void main(){
   vec4 sum=texture(glow,vUv);
   vec4 opaque=texture(nearest,vUv);
   bool isolated=all(equal(sum,vec4(1.,1.,0.,1.)))&&all(equal(opaque,vec4(0.,1.,0.,1.)));
   pixel=vec4(texture(ordered,vUv).b,float(isolated),texture(wide,vUv).b,1.);
 }`,
				}),
			});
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
				const frame = { input: Buffer.alloc(64), seconds: 0, duration: 1 };
				// Red plus nearer green yields yellow. The occluded blue must
				// contribute only on the ordered, depth-read-only surfaces.
				const expected = Buffer.alloc(64, 255);
				expect(Buffer.from(await worker.draw(frame))).toEqual(expected);
				expect(
					Buffer.from(await worker.draw({ ...frame, seconds: 0.5 }))
				).toEqual(expected);
			} finally {
				await worker.close();
			}
		},
		60_000
	);
});
