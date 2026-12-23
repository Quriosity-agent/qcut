// @vitest-environment node
import { describe, expect, it } from "vitest";
import { historyStep } from "../qcut-independent-effect/seek-graph.js";
import { trailInterval } from "../qcut-independent-effect/seek-trails.js";
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";

describe("feedback cadence", () => {
	it.each([
		[undefined, 1],
		[0, 6],
		[0.1, 5],
		[0.5, 3],
		[0.72, 2],
		[1, 1],
	])("maps speed %s to %d frames", (speed, frames) => {
		expect(trailInterval({ speed })).toBe(frames);
	});
	it("accepts microsecond clock rounding and resets on cuts and retiming", () => {
		const step = historyStep({ frameRate: 30 });
		const at = (seconds: number, duration = 1) => step({ seconds, duration });
		expect([
			at(0),
			at(0),
			at(0.033333),
			at(0.066667),
			at(0.2),
			at(0),
			at(0, 2),
			at(1 / 30, 2),
		]).toEqual([0, 1, 2, 2, 0, 0, 0, 2]);
	});
	it("skips feedback for unclocked stills", () => {
		const step = historyStep({ frameRate: 0 });
		expect(step({ seconds: 0, duration: 2 })).toBe(0);
		expect(step({ seconds: 1, duration: 2 })).toBe(0);
	});
});

const feedback = `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform sampler2D base, recent, older, outputTap;
void main(){
  pixel=vec4(texture(base,vUv).r,texture(recent,vUv).r,
             texture(older,vUv).r,texture(outputTap,vUv).g);
}`;

describe.skipIf(process.platform !== "darwin")("GPU frame history", () => {
	async function open({ stride, age = 2 }: { stride: number; age?: number }) {
		const step = historyStep({ frameRate: 25 });
		return openFrameWorker({
			file: await lumiBinary(),
			width: 1,
			height: 1,
			signal: new AbortController().signal,
			pixels: [],
			material: {
				textures: [],
				passes: [
					{
						source: feedback,
						inputs: { base: 0 },
						uniforms: {},
						history: {
							recent: { cache: 0, age: 1 },
							older: { cache: 0, age },
							outputTap: { cache: 1, age: 1 },
						},
					},
				],
				history: [
					{ source: 0, depth: 2, stride },
					{ source: 1, depth: 1, stride: 1 },
				],
			},
			prepare: (frame) =>
				Buffer.concat([Buffer.alloc(16), Buffer.of(step(frame))]),
		});
	}
	it("retains both raw frames and pass outputs, honors repeats and clears every slot on seeks", async () => {
		const session = await open({ stride: 1 });
		const read = async ({ index, value }: { index: number; value: number }) =>
			Array.from(
				await session.draw({
					input: Buffer.of(value, 19, 12, 255),
					seconds: index / 25,
					duration: 2,
				})
			);
		try {
			expect(await read({ index: 0, value: 11 })).toEqual([11, 11, 11, 19]);
			expect(await read({ index: 1, value: 24 })).toEqual([24, 11, 24, 11]);
			expect(await read({ index: 2, value: 33 })).toEqual([33, 24, 11, 11]);
			expect(await read({ index: 2, value: 34 })).toEqual([34, 24, 11, 11]);
			expect(await read({ index: 3, value: 45 })).toEqual([45, 34, 24, 24]);
			expect(await read({ index: 9, value: 58 })).toEqual([58, 58, 58, 19]);
			expect(await read({ index: 10, value: 61 })).toEqual([61, 58, 61, 58]);
			expect(await read({ index: 1, value: 72 })).toEqual([72, 72, 72, 19]);
		} finally {
			await session.close();
		}
	}, 90000);
	it("updates independent taps at their own cadence", async () => {
		const session = await open({ stride: 2 });
		const read = async ({ index }: { index: number }) =>
			Array.from(
				await session.draw({
					input: Buffer.of(index + 10, 90, 0, 255),
					seconds: index / 25,
					duration: 1,
				})
			);
		try {
			expect(await read({ index: 0 })).toEqual([10, 10, 10, 90]);
			expect(await read({ index: 1 })).toEqual([11, 11, 11, 10]);
			expect(await read({ index: 2 })).toEqual([12, 11, 12, 11]);
			expect(await read({ index: 3 })).toEqual([13, 11, 13, 11]);
			expect(await read({ index: 4 })).toEqual([14, 13, 11, 11]);
		} finally {
			await session.close();
		}
	}, 90000);
	it("rejects a history read outside the allocated ring", async () => {
		const session = await open({ stride: 1, age: 3 });
		try {
			await expect(
				session.draw({ input: Buffer.alloc(4), duration: 2, seconds: 0 })
			).rejects.toThrow();
		} finally {
			await session.close();
		}
	}, 90000);
});
