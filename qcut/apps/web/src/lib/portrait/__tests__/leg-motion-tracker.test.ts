import type { TrackedLeg } from "@qcut/editor-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { trackLegMotion } from "../leg-motion-tracker";
import { createLegPatchTracker } from "../leg-patch-tracker";

const width = 160;
const height = 192;
function leg({ x }: { x: number }): TrackedLeg {
	const point = ({ y }: { y: number }) => ({
		x: x / width,
		y: y / height,
		radius: 5 / width,
	});
	return {
		hip: point({ y: 45 }),
		knee: point({ y: 96 }),
		ankle: point({ y: 146 }),
		confidence: 1,
	};
}

const seed = { time: 2, left: leg({ x: 32 }), right: leg({ x: 128 }) };
function sample({
	left = 32,
	right = 128,
	obscured = false,
}: {
	left?: number;
	right?: number;
	obscured?: boolean;
} = {}): ImageData {
	const data = new Uint8ClampedArray(width * height * 4);
	const draw = ({ x, color }: { x: number; color: number[] }) => {
		for (const y of [45, 96, 146]) {
			for (let j = -6; j <= 6; j++) {
				for (let i = -5; i <= 5; i++) {
					data.set(color, 4 * ((y + j) * width + x + i));
				}
			}
		}
	};
	if (!obscured) draw({ x: left, color: [210, 120, 80, 255] });
	draw({ x: right, color: [40, 210, 220, 255] });
	return { width, height, data, colorSpace: "srgb" };
}

function fixture({ event = "seeked" }: { event?: string } = {}) {
	const video = document.createElement("video");
	const times: number[] = [];
	Object.defineProperties(video, {
		videoWidth: { value: width },
		videoHeight: { value: height },
		duration: { value: 30 },
		readyState: { value: 2 },
		currentTime: {
			get: () => times.at(-1) ?? 0,
			set: (time: number) => {
				times.push(time);
				if (event) queueMicrotask(() => video.dispatchEvent(new Event(event)));
			},
		},
	});
	const drawImage = vi.fn();
	const getImageData = vi.fn(() => {
		const i = times.length - 1;
		return sample({ left: 32 + 3 * i, right: 128 - 2 * i });
	});
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
		drawImage,
		getImageData,
	} as unknown as ReturnType<HTMLCanvasElement["getContext"]>);
	const controller = new AbortController();
	const options = {
		video,
		seed,
		signal: controller.signal,
		onProgress: vi.fn(),
		fps: 10,
		endTime: 2.35,
	};
	return { options, times, controller, drawImage };
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe("bilateral leg tracking", () => {
	it("tracks each leg independently from the source in-point and samples the last partial frame inside the trim", async () => {
		const { options, times } = fixture();
		const frames = await trackLegMotion(options);
		expect(frames.map((f) => f.time)).toEqual([2, 2.1, 2.2, 2.3]);
		expect(times).toHaveLength(4);
		expect(times[0]).toBeCloseTo(2.05);
		expect(times[3]).toBeCloseTo(2.325);
		for (const [i, frame] of frames.entries()) {
			for (const key of ["hip", "knee", "ankle"] as const) {
				expect(frame.left?.[key].x).toBeCloseTo((32 + 3 * i) / width);
				expect(frame.right?.[key].x).toBeCloseTo((128 - 2 * i) / width);
			}
		}
		expect(options.onProgress.mock.calls.flat()).toEqual([0.25, 0.5, 0.75, 1]);
	});
	it("does not relabel the legs when their paths cross", () => {
		const first = sample({ left: 60, right: 100 });
		const left = createLegPatchTracker({ first, leg: leg({ x: 60 }) });
		const right = createLegPatchTracker({ first, leg: leg({ x: 100 }) });
		for (let i = 1; i <= 10; i++) {
			const image = sample({ left: 60 + 4 * i, right: 100 - 4 * i });
			const trackedLeft = left({ image });
			const trackedRight = right({ image });
			if (i === 5) expect(trackedLeft.confidence).toBe(0);
			if (i === 10) {
				expect(trackedLeft.knee.x).toBeCloseTo(100 / width);
				expect(trackedRight.knee.x).toBeCloseTo(60 / width);
				expect(Math.abs(trackedLeft.ankle.x * width - 100)).toBeLessThanOrEqual(
					1
				);
				expect(Math.abs(trackedRight.ankle.x * width - 60)).toBeLessThanOrEqual(
					1
				);
				expect(trackedLeft.confidence).toBeGreaterThan(0.5);
			}
		}
	});
	it("suppresses a fully obscured leg and recovers its last visible template", () => {
		const track = createLegPatchTracker({ first: sample(), leg: seed.left });
		track({ image: sample({ left: 34 }) });
		expect(track({ image: sample({ obscured: true }) }).confidence).toBe(0);
		const recovered = track({ image: sample({ left: 38 }) });
		expect(recovered.confidence).toBeGreaterThan(0);
		expect(recovered.ankle.x).toBeCloseTo(38 / width);
	});
	it("does not claim a reliable match on flat pixels", () => {
		const blank = sample({ obscured: true });
		const left = createLegPatchTracker({ first: blank, leg: seed.left });
		expect(left({ image: blank }).confidence).toBe(0);
	});
	it("cleans up when cancelled during a seek and never paints a stale frame", async () => {
		const { options, controller, drawImage } = fixture({ event: "" });
		const removed = vi.spyOn(options.video, "removeEventListener");
		const pending = trackLegMotion(options);
		controller.abort();
		await expect(pending).rejects.toMatchObject({ name: "AbortError" });
		expect(removed).toHaveBeenCalledWith("seeked", expect.any(Function));
		expect(removed).toHaveBeenCalledWith("error", expect.any(Function));
		expect(drawImage).not.toHaveBeenCalled();
	});
	it("does not seek the next frame after cancellation between samples", async () => {
		const { options, controller, times } = fixture();
		await expect(
			trackLegMotion({ ...options, onProgress: () => controller.abort() })
		).rejects.toMatchObject({ name: "AbortError" });
		expect(times).toHaveLength(1);
	});
	it("rejects failed decoding and a stalled seek", async () => {
		const failed = fixture({ event: "error" });
		await expect(trackLegMotion(failed.options)).rejects.toThrow(/seek/);
		vi.useFakeTimers();
		const stalled = fixture({ event: "" });
		const rejection = expect(trackLegMotion(stalled.options)).rejects.toThrow(
			/seek/
		);
		await vi.advanceTimersByTimeAsync(10001);
		await rejection;
		expect(vi.getTimerCount()).toBe(0);
	});
	it("bounds work and rejects invalid timing before seeking", async () => {
		const { options, times } = fixture();
		await Promise.all(
			[0, -1, Infinity, NaN, 100000].map((fps) =>
				expect(trackLegMotion({ ...options, fps })).rejects.toThrow(/interval/)
			)
		);
		await expect(trackLegMotion({ ...options, endTime: 2 })).rejects.toThrow(
			/interval/
		);
		expect(times).toEqual([]);
	});
});
