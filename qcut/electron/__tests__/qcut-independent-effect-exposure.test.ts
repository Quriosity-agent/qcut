// @vitest-environment node
import { describe, expect, it } from "vitest";
import { holdExposure } from "../qcut-independent-effect/exposure-cache.js";
import {
	burstSchedule,
	comicLayout,
} from "../qcut-independent-effect/seek-exposure.js";

const animation = Buffer.from(`local seqConfig = {}
seqConfig.FrameList={0,5,10,15}
seqConfig.FrameOffsetX={0,2,3,8}
seqConfig.FrameOffsetY={-1,4,5,9}`);
const schedule = { animation, frames: 4, portrait: false };

describe("variable exposure capture", () => {
	it("keeps dust moving on a held exposure and rotates portrait offsets", () => {
		const at = burstSchedule(schedule);
		expect(at({ seconds: 0 })).toEqual({ index: 0, offset: [0, -1], noise: 0 });
		expect(at({ seconds: 1 / 12 })).toEqual({
			index: 0,
			offset: [0, -1],
			noise: 1,
		});
		expect(at({ seconds: 0.5 }).index).toBe(3);
		expect(at({ seconds: 0.667 }).index).toBe(0);
		expect(
			burstSchedule({ ...schedule, portrait: true })({ seconds: 0.2 }).offset
		).toEqual([-4, 2]);
		expect(
			burstSchedule({ ...schedule, speed: 0 })({ seconds: 0.2 }).index
		).toBe(0);
	});
	it("holds the rendered frame without aliasing a caller and refreshes on a cut, seek or retime", async () => {
		const at = burstSchedule(schedule);
		const controller = new AbortController();
		const captured: number[] = [];
		const cache = holdExposure({
			session: {
				draw: ({ input }) => {
					captured.push(input[0]);
					return input;
				},
				close: async () => {},
			},
			signal: controller.signal,
			frameRate: 24,
			captureKey: (f) => at(f).index,
		});
		const read = ({
			frame,
			duration = 1,
		}: {
			frame: number;
			duration?: number;
		}) =>
			cache.draw({
				seconds: frame / 24,
				duration,
				input: Buffer.from([frame]),
			});
		const first = await read({ frame: 0 });
		first.fill(99);
		expect((await read({ frame: 1 }))[0]).toBe(0);
		const repeat = await read({ frame: 1 });
		repeat.fill(65);
		expect((await read({ frame: 2 }))[0]).toBe(0);
		await read({ frame: 4 });
		await read({ frame: 5 });
		await read({ frame: 6, duration: 2 });
		await read({ frame: 0 });
		expect(captured).toEqual([0, 4, 6, 0]);
		controller.abort();
		await expect(read({ frame: 1 })).rejects.toThrow();
		await cache.close();
	});
	it("recaptures a changed first frame before holding its exposure", async () => {
		const cache = holdExposure({
			session: { draw: ({ input }) => input, close: async () => {} },
			signal: new AbortController().signal,
			frameRate: 24,
			captureKey: () => 0,
		});
		const read = ({
			value,
			seconds = 0,
		}: {
			value: number;
			seconds?: number;
		}) => cache.draw({ seconds, duration: 2, input: Buffer.from([value]) });
		expect((await read({ value: 11 }))[0]).toBe(11);
		expect((await read({ value: 99 }))[0]).toBe(99);
		expect((await read({ value: 28, seconds: 1 / 24 }))[0]).toBe(99);
		await cache.close();
	});
	it("invalidates previous data if drawing a new exposure fails", async () => {
		let count = 0;
		const cache = holdExposure({
			session: {
				draw: ({ input }) => {
					count++;
					if (count === 2) throw new Error("lost frame");
					return input;
				},
				close: async () => {},
			},
			signal: new AbortController().signal,
			frameRate: 12,
			captureKey: ({ seconds }) =>
				seconds === 1 ? Number.NaN : Math.floor(seconds * 6),
		});
		const read = ({ index }: { index: number }) =>
			cache.draw({
				seconds: index / 12,
				duration: 2,
				input: Buffer.from([index]),
			});
		await read({ index: 0 });
		await expect(read({ index: 2 })).rejects.toThrow("lost frame");
		expect((await read({ index: 3 }))[0]).toBe(3);
		await expect(read({ index: 12 })).rejects.toThrow("Invalid capture key");
		await cache.close();
		await expect(read({ index: 4 })).rejects.toThrow();
	});
	it("rejects invalid capture tables and keys", () => {
		expect(() => burstSchedule({ ...schedule, frames: 5 })).toThrow();
		expect(() =>
			burstSchedule({
				...schedule,
				animation: Buffer.from(animation.toString().replace("5,10", "5,4")),
			})
		).toThrow();
		expect(() => burstSchedule({ ...schedule, animation: null })).toThrow();
	});
});
describe("comic panel aspect masks", () => {
	it.each([
		[2, 6],
		[16 / 9, 1],
		[4 / 3, 5],
		[1, 0],
		[3 / 4, 2],
		[9 / 16, 3],
		[9 / 19, 4],
		[7 / 6, 0],
		[9 / 14, 3],
	])("maps %f to pair %d", (aspect, choice) => {
		expect(comicLayout({ aspect })).toBe(choice);
	});
});
