// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import {
	startSceneClock,
	type EffectSession,
} from "../qcut-independent-effect/session.js";

const input = new Uint8Array([34, 56, 78, 255]);
const request = { input, seconds: 17 / 24, duration: 3 };
function recorder() {
	const times: number[] = [];
	const close = vi.fn(async () => {});
	const session: EffectSession = {
		draw: (frame) => {
			expect(frame.input).toBe(input);
			expect(frame.duration).toBe(3);
			times.push(frame.seconds);
			return frame.input;
		},
		close,
	};
	return { session, times, close };
}
describe("scene setup and seek timing", () => {
	it("starts a cold native scene at zero and forwards subsequent seeks unchanged", async () => {
		const record = recorder(),
			session = startSceneClock(record);
		expect(await session.draw(request)).toBe(input);
		await session.draw(request);
		await session.draw({ ...request, seconds: 0 });
		await session.draw(request);
		expect(record.times).toEqual([0, 17 / 24, 0, 17 / 24]);
		expect(request.seconds).toBe(17 / 24);
		await session.close();
		expect(record.close).toHaveBeenCalledTimes(1);
	});
	it("does not insert a second setup frame on continuous playback", async () => {
		const record = recorder(),
			session = startSceneClock(record);
		await session.draw({ ...request, seconds: 0 });
		await session.draw({ ...request, seconds: 1 / 24 });
		expect(record.times).toEqual([0, 1 / 24]);
	});
	it("resets independently when the session is replaced", async () => {
		const record = recorder();
		await startSceneClock(record).draw(request);
		await startSceneClock(record).draw(request);
		expect(record.times).toEqual([0, 0]);
	});
	it("keeps the requested time for slider changes and editor thumbnails", async () => {
		const record = recorder();
		const timeline = startSceneClock({ ...record, initialFrame: "timeline" });
		await timeline.draw(request);
		expect(record.times).toEqual([17 / 24]);
	});
	it("preserves invalid times for worker validation", async () => {
		const record = recorder();
		await startSceneClock(record).draw({ ...request, seconds: -1 });
		await startSceneClock(record).draw({ ...request, seconds: Infinity });
		expect(record.times).toEqual([-1, Infinity]);
	});
});
