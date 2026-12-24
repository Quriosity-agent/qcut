// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	focusTiming,
	impactIndex,
	impactSession,
	isSegment,
} from "../qcut-independent-effect/seek-segments.js";
import { SEEK_SEGMENTS_PRESETS } from "../qcut-independent-effect/seek-segments-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

describe("single-play seek materials", () => {
	it("pins every stage and the complete indexed strip", () => {
		for (const preset of SEEK_SEGMENTS_PRESETS) {
			expect(isSegment(preset.kind)).toBe(true);
			for (const pin of [
				preset.fragment,
				...preset.stages,
				...preset.streams[0].strips,
			]) {
				expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
				expect(pin.size).toBeGreaterThan(0);
			}
			expect(preset.streams[0].paletteAlpha).toBe(true);
		}
		expect(isSegment("surface-blur")).toBe(false);
	});
	it("holds the last iris mask while leaving both blur axes on the zoom clock", () => {
		const { clock, streamSpeed } = focusTiming({ rate: 0 });
		const at = (seconds: number) =>
			streamIndex({
				seconds,
				speed: streamSpeed,
				fps: 30,
				frames: 23,
				hold: true,
			});
		expect([at(0), at(1), at(2), at(200), at(1)]).toEqual([0, 15, 22, 22, 15]);
		expect(clock({ seconds: 1 / 3 })).toEqual([0.1666665]);
		expect(focusTiming({}).streamSpeed).toBe(1);
		expect(focusTiming({ rate: 1 }).streamSpeed).toBe(2);
	});
	it.each([
		{ frameRate: 10, first: 6, indices: [1, 3, 3, 4, 6, 8, 9, 11, 12, 14] },
		{ frameRate: 100, first: 70, indices: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1] },
		{ frameRate: 24, first: 16, indices: [0, 0, 1, 2, 2, 3, 4, 4, 5, 6] },
		{ frameRate: 30, first: 20, indices: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4] },
		{ frameRate: 60, first: 42, indices: [0, 0, 0, 1, 1, 1, 1, 2, 2, 2] },
	])("seeks to the same hit frames at $frameRate fps", ({
		frameRate,
		first,
		indices,
	}) => {
		const at = (frame: number) =>
			impactIndex({ seconds: frame / frameRate, frameRate });
		expect(at(first - 1)).toBe(-1);
		expect(indices.map((_, i) => at(first + i))).toEqual(indices);
		expect(at(frameRate * 180)).toBe(-1);
		expect(at(first)).toBe(indices[0]);
	});
	it("reconstructs a duplicate-seek run after direct jumps", () => {
		expect(impactIndex({ seconds: 151 / 200, frameRate: 200 })).toBe(1);
		expect(impactIndex({ seconds: 150 / 200, frameRate: 200 })).toBe(0);
		expect(impactIndex({ seconds: 151 / 200, frameRate: 200 })).toBe(1);
	});
	it("rejects invalid impact timestamps", () => {
		for (const frameRate of [0, -1, Number.NaN, Infinity, 241])
			expect(() => impactIndex({ seconds: 0, frameRate })).toThrow(RangeError);
		for (const seconds of [-1, Number.NaN, Infinity])
			expect(() => impactIndex({ seconds, frameRate: 24 })).toThrow(RangeError);
	});
});

describe("impact worker lifecycle", () => {
	const input = Uint8Array.from([17, 0, 31, 128, 1, 2, 3, 255]);
	const idle = { input, seconds: 12, duration: 15 };
	const active = { ...idle, seconds: 1 };
	function fixture() {
		const controller = new AbortController();
		const draw = vi.fn(async () => Uint8Array.from(input));
		const close = vi.fn(async () => {});
		const start = vi.fn(async () => ({ draw, close }));
		const session = impactSession({
			width: 2,
			height: 1,
			frameRate: 24,
			signal: controller.signal,
			start,
		});
		return { session, controller, draw, close, start };
	}
	it("preserves premultiplied dark pixels without a worker and restarts after a seek", async () => {
		const { session, draw, close, start } = fixture();
		const result = await session.draw(idle);
		expect([...result]).toEqual([25, 0, 46, 192, 1, 2, 3, 255]);
		expect(result.buffer).not.toBe(input.buffer);
		expect(start).not.toHaveBeenCalled();
		await session.draw(active);
		await session.draw(active);
		expect(start).toHaveBeenCalledTimes(1);
		expect(draw).toHaveBeenCalledTimes(2);
		await session.draw(idle);
		expect(close).toHaveBeenCalledTimes(1);
		await session.draw(active);
		expect(start).toHaveBeenCalledTimes(2);
		await session.close();
		await session.close();
		expect(close).toHaveBeenCalledTimes(2);
		await expect(session.draw(idle)).rejects.toThrow(/closed/);
	});
	it("propagates worker failure even when the next frame is inactive", async () => {
		const { session, draw, close } = fixture();
		draw.mockRejectedValueOnce(new Error("worker failed"));
		await expect(session.draw(active)).rejects.toThrow("worker failed");
		await expect(session.draw(idle)).rejects.toThrow("worker failed");
		await session.close();
		expect(close).toHaveBeenCalledTimes(1);
	});
	it("rejects truncated frames, overlapping draws and aborted sessions", async () => {
		const { session, controller } = fixture();
		await expect(
			session.draw({ ...idle, input: input.subarray(2) })
		).rejects.toThrow(/length/);
		const first = session.draw(active);
		const overlap = session.draw(idle);
		await expect(overlap).rejects.toThrow(/Concurrent/);
		await first;
		controller.abort(new Error("aborted"));
		await expect(session.draw(idle)).rejects.toThrow(/aborted/);
		await session.close();
	});
	it("closes a newly started worker before its first draw when superseded", async () => {
		const { session, draw, close } = fixture();
		const first = session.draw(active);
		const closing = session.close();
		await expect(first).rejects.toThrow(/closed/);
		await closing;
		expect(draw).not.toHaveBeenCalled();
		expect(close).toHaveBeenCalledTimes(1);
	});
});
