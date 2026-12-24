// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
const increment = `#version 410 core
uniform sampler2D original;
out vec4 pixel;
void main(){pixel=texelFetch(original,ivec2(0),0)+vec4(1./255.,0.,0.,0.);}`;
const combine = `#version 410 core
uniform sampler2D layer,source,carry;
out vec4 pixel;
void main(){
  vec4 a=texelFetch(layer,ivec2(0),0);
  pixel=vec4(a.r,texelFetch(source,ivec2(0),0).r,texelFetch(carry,ivec2(0),0).r,a.a);
}`;
const canvas = { width: 1, height: 1 };
function testGraph() {
	const graph = layerGraph(canvas);
	const add = ({ original }: { original: number }) =>
		graph.stage({ source: increment, inputs: { original }, uniforms: {} });
	const source = add({ original: 0 });
	const layer = graph.during({
		visible: ({ seconds }) => seconds >= 1 && seconds < 2,
		render: () => {
			const a = add({ original: source });
			return add({ original: add({ original: a }) });
		},
	});
	const carry = graph.during({
		visible: ({ seconds }) => seconds >= 1.5,
		render: () => add({ original: layer }),
	});
	graph.stage({
		source: combine,
		inputs: { source, layer, carry },
		uniforms: {},
	});
	return graph;
}
describe("timed render passes", () => {
	it("shares one visibility flag per group and keeps texture indices independent", () => {
		const graph = testGraph();
		expect(graph.clockSlots).toBe(8);
		expect(graph.passes.map((v) => v.enabledSlot)).toEqual([
			undefined,
			4,
			4,
			4,
			6,
			undefined,
		]);
		expect(graph.passes[5].inputs).toEqual({ source: 1, layer: 4, carry: 5 });
		expect(() =>
			graph.stage({ source: increment, inputs: { original: 7 }, uniforms: {} })
		).toThrow(/reference/);
		expect(
			graph.timing({ seconds: 0.5, time: 0.5, duration: 3 }).byteLength
		).toBe(256);
	});
	it("rejects empty and overlapping groups", () => {
		const graph = layerGraph(canvas);
		const visible = () => true;
		expect(() => graph.during({ visible, render: () => 0 })).toThrow();
		expect(() =>
			graph.during({
				visible,
				render: () =>
					graph.during({
						visible,
						render: () =>
							graph.stage({
								source: increment,
								inputs: { original: 0 },
								uniforms: {},
							}),
					}),
			})
		).toThrow(/Nested/);
	});
	it.skipIf(process.platform !== "darwin")(
		"clears pooled outputs read outside the hidden group on forward and backward seeks",
		async () => {
			const graph = testGraph();
			const worker = openFrameWorker({
				...canvas,
				file: await lumiBinary(),
				signal: new AbortController().signal,
				pixels: [],
				material: {
					textures: [],
					passes: graph.passes,
					clockSlots: graph.clockSlots,
					extendedClock: true,
				},
				prepare: ({ seconds, duration }) =>
					graph.timing({ time: seconds, seconds, duration }),
			});
			const draw = async ({ seconds, red }: { seconds: number; red: number }) =>
				Array.from(
					await worker.draw({
						input: Buffer.of(red, 0, 0, 255),
						seconds,
						duration: 3,
					})
				);
			try {
				expect(await draw({ seconds: 0, red: 30 })).toEqual([0, 31, 0, 0]);
				expect(await draw({ seconds: 1, red: 50 })).toEqual([54, 51, 0, 255]);
				expect(await draw({ seconds: 1.5, red: 40 })).toEqual([
					44, 41, 45, 255,
				]);
				expect(await draw({ seconds: 2, red: 60 })).toEqual([0, 61, 1, 0]);
				expect(await draw({ seconds: 0, red: 90 })).toEqual([0, 91, 0, 0]);
				expect(await draw({ seconds: 1.25, red: 100 })).toEqual([
					104, 101, 0, 255,
				]);
			} finally {
				await worker.close();
			}
		},
		90000
	);
});
