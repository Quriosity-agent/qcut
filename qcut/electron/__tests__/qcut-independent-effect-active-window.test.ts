// @vitest-environment node
import { describe, expect, it } from "vitest";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { layerElapsed } from "../qcut-independent-effect/layer-session.js";

describe("limited effect source window", () => {
	it("rounds to the editor timebase before applying the slider", () => {
		const elapsed = ({ frame, speed }: { frame: number; speed: number }) =>
			layerElapsed({ seconds: frame / 24, speed });
		expect(elapsed({ frame: 480, speed: 1 })).toBe(20);
		expect(elapsed({ frame: 481, speed: 1 })).toBeGreaterThan(20);
		expect(elapsed({ frame: 320, speed: 1.5 })).toBeLessThan(20);
		expect(elapsed({ frame: 640, speed: 0.75 })).toBeGreaterThan(20);
		expect(elapsed({ frame: 640, speed: 0 })).toBe(0);
	});
	it.skipIf(process.platform !== "darwin")(
		"copies untouched frames, validates input and resumes on backward seek",
		async () => {
			const canvas = { width: 1, height: 1 };
			const graph = layerGraph(canvas);
			graph.stage({
				inputs: { original: 0 },
				uniforms: {},
				source: `#version 410 core
uniform sampler2D original;
out vec4 pixel;
void main(){pixel=texelFetch(original,ivec2(0),0).bgra;}`,
			});
			const prepared: number[] = [];
			const controller = new AbortController();
			const worker = openFrameWorker({
				...canvas,
				file: await lumiBinary(),
				signal: controller.signal,
				pixels: [],
				material: {
					textures: [],
					passes: graph.passes,
					clockSlots: graph.clockSlots,
					extendedClock: true,
				},
				bypass: ({ seconds }) => seconds > 20,
				prepare: ({ seconds, duration }) => {
					prepared.push(seconds);
					return graph.timing({ seconds, duration, time: seconds });
				},
			});
			const input = Buffer.of(30, 40, 50, 60);
			const frame = { input, duration: 60, seconds: 21 };
			try {
				expect(
					Array.from(await worker.draw({ ...frame, seconds: 20 }))
				).toEqual([50, 40, 30, 60]);
				const output = await worker.draw(frame);
				expect(Array.from(output)).toEqual(Array.from(input));
				output[0] = 255;
				expect(input[0]).toBe(30);
				await expect(
					worker.draw({ ...frame, input: input.subarray(2) })
				).rejects.toThrow(/length/);
				expect(Array.from(await worker.draw({ ...frame, seconds: 1 }))).toEqual(
					[50, 40, 30, 60]
				);
				expect(prepared).toEqual([20, 1]);
				controller.abort();
				await expect(worker.draw(frame)).rejects.toThrow();
			} finally {
				await worker.close();
			}
		},
		90000
	);
});
