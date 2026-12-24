// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	layerGraph,
	type FrameTime,
} from "../qcut-independent-effect/layer-composition.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import type { VectorTrack } from "../qcut-independent-effect/layer-vector-tracks.js";
const canvas = { width: 1, height: 1 };
const sampleTime = { time: 1, seconds: 1, duration: 2 };
const poses: VectorTrack = {
	name: "poses",
	width: 3,
	count: 3,
	sample: ({ seconds }: FrameTime) => [
		seconds,
		0,
		0,
		0,
		1,
		0,
		0,
		0,
		1 - seconds,
	],
};
const tint: VectorTrack = {
	name: "tints",
	width: 4,
	count: 2,
	sample: () => new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]),
};
const pass = {
	source: `#version 410 core
uniform vec3 poses[3];
uniform vec4 tints[2];
out vec4 pixel;
void main(){pixel=vec4(poses[0].x,poses[1].y,poses[2].z,1.)*tints[1]+tints[0];}`,
	inputs: {},
	uniforms: {},
};
function build() {
	const graph = layerGraph(canvas);
	graph.stage({ ...pass, clock: () => [0.5], samples: [poses, tint] });
	graph.stage({ ...pass, clock: () => [0.25], samples: [poses, tint] });
	return graph;
}
describe("camera vector packets", () => {
	it("places the dense samples after every scalar clock in pass order", () => {
		const graph = build();
		expect(graph.clockSlots).toBe(2);
		expect(graph.passes[0].vectorTracks).toEqual([
			{ name: "poses", width: 3, count: 3 },
			{ name: "tints", width: 4, count: 2 },
		]);
		const packet = graph.timing(sampleTime);
		expect(packet.length).toBe(64 + 2 * 17 * 4);
		expect(packet.readFloatLE(0)).toBe(0.5);
		expect(packet.readFloatLE(32)).toBe(0.25);
		for (const offset of [64, 64 + 17 * 4]) {
			expect(packet.readFloatLE(offset)).toBe(1);
			expect(packet.readFloatLE(offset + 8 * 4)).toBe(0);
			expect(packet.readFloatLE(offset + 16 * 4)).toBe(1);
		}
	});
	it("rejects invalid shapes before reserving slots", () => {
		const graph = layerGraph(canvas);
		for (const samples of [
			[poses, poses],
			[{ ...poses, name: "bad[1]" }],
			[{ ...poses, count: 1.5 }],
			[{ ...poses, count: 513 }],
			Array.from({ length: 5 }, () => poses),
		])
			expect(() => graph.stage({ ...pass, samples })).toThrow(RangeError);
		expect(graph.clockSlots).toBe(0);
		expect(graph.timing(sampleTime)).toHaveLength(0);
	});
	it("bounds a packet across multiple stages", () => {
		const graph = layerGraph(canvas);
		const samples = Array.from({ length: 4 }, (_, i) => ({
			...tint,
			name: "columns" + i,
			count: 512,
		}));
		graph.stage({ ...pass, samples });
		expect(() => graph.stage({ ...pass, samples })).toThrow(/Oversized/);
	});
	it("rejects incomplete or nonfinite samples before writing a frame", () => {
		for (const values of [
			[1],
			Array.from({ length: 9 }, () => Number.NaN),
			Array.from({ length: 9 }, () => Number.MAX_VALUE),
		]) {
			const graph = layerGraph(canvas);
			graph.stage({ ...pass, samples: [{ ...poses, sample: () => values }] });
			expect(() => graph.timing(sampleTime)).toThrow(RangeError);
		}
	});
	it.skipIf(process.platform !== "darwin")(
		"streams vec3 and vec4 arrays through two shaders and seeks back",
		async () => {
			const graph = build();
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
			const draw = async ({ seconds }: { seconds: number }) =>
				Array.from(
					await worker.draw({
						seconds,
						duration: 2,
						input: Buffer.from([0, 0, 0, 255]),
					})
				);
			try {
				expect(await draw({ seconds: 0 })).toEqual([0, 255, 255, 255]);
				expect(await draw({ seconds: 1 })).toEqual([255, 255, 0, 255]);
				expect(await draw({ seconds: 0 })).toEqual([0, 255, 255, 255]);
			} finally {
				await worker.close();
			}
		},
		90000
	);
});
