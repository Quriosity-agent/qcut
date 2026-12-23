import { afterEach, describe, expect, it, vi } from "vitest";
import type { TimelineTrack } from "@/types/timeline";
import {
	activeIndependentEffects,
	applyIndependentCanvasEffects,
	hasIndependentEffects,
} from "../independent-canvas-effects";
import { collectJianyingEffectRequests } from "../export-engine-cli-jianying-effects";

const preset = {
	presetId: "jy-effect-1",
	packageHash: "a".repeat(32),
	enabled: true,
	engine: "qcut-independent",
	timelineRange: { startTime: 0.125, duration: 0.25 },
	adjustValues: [{ key: "effects_adjust_speed", value: 0.2 }],
};
function timeline({
	effects = [preset],
	hidden = false,
}: {
	effects?: unknown[];
	hidden?: boolean;
} = {}) {
	return [
		{
			id: "t",
			name: "main",
			type: "media",
			hidden,
			elements: [
				{
					id: "c",
					type: "media",
					mediaId: "m",
					startTime: 1,
					trimStart: 0,
					trimEnd: 0,
					duration: 3,
					effects,
				},
			],
		},
	] as unknown as TimelineTrack[];
}
function prepare() {
	const data = new Uint8ClampedArray([1, 2, 3, 255]);
	const putImageData = vi.fn();
	const ctx = {
		getImageData: vi.fn(() => ({ data })),
		putImageData,
	} as unknown as CanvasRenderingContext2D;
	const controller = new AbortController();
	const context = {
		canvas: document.createElement("canvas"),
		ctx,
		fps: 24,
		tracks: timeline(),
		signal: controller.signal,
	};
	context.canvas.width = 1;
	context.canvas.height = 1;
	const independentFrame = vi.fn(async () => new Uint8Array([9, 8, 7, 255]));
	vi.stubGlobal("electronAPI", { jianyingEffects: { independentFrame } });
	return { context, data, controller, putImageData, independentFrame };
}
afterEach(() => vi.unstubAllGlobals());
describe("independent canvas effects", () => {
	it("reconstructs the missing input range and retries the untouched target once", async () => {
		const { context, putImageData, independentFrame } = prepare();
		independentFrame.mockRejectedValueOnce(
			new Error("QCUT_EFFECT_REPLAY_REQUIRED_3")
		);
		const replay = vi.fn(async () => {
			expect(putImageData).not.toHaveBeenCalled();
		});
		await applyIndependentCanvasEffects({ context, currentTime: 1.25, replay });
		expect(replay).toHaveBeenCalledWith({
			first: 27,
			end: 30,
			sequenceId: expect.any(String),
		});
		expect(independentFrame).toHaveBeenCalledTimes(2);
		expect(independentFrame.mock.calls[0]).toEqual(
			independentFrame.mock.calls[1]
		);
		expect(putImageData).toHaveBeenCalledOnce();
	});
	it("does not retry arbitrary worker errors or cancelled history", async () => {
		const { context, controller, independentFrame, putImageData } = prepare();
		const replay = vi.fn(async () => controller.abort());
		independentFrame.mockRejectedValueOnce(new Error("decode failed"));
		await expect(
			applyIndependentCanvasEffects({ context, currentTime: 1.25, replay })
		).rejects.toThrow("decode failed");
		expect(replay).not.toHaveBeenCalled();
		independentFrame.mockRejectedValueOnce(
			new Error("QCUT_EFFECT_REPLAY_REQUIRED_3")
		);
		await expect(
			applyIndependentCanvasEffects({ context, currentTime: 1.25, replay })
		).rejects.toMatchObject({ name: "AbortError" });
		expect(independentFrame).toHaveBeenCalledTimes(2);
		expect(putImageData).not.toHaveBeenCalled();
	});
	it("preserves a layer index when its earlier neighbor leaves the timeline", () => {
		const tracks = timeline({
			effects: [
				preset,
				{ ...preset, timelineRange: { startTime: 0.2, duration: 1 } },
			],
		});
		const indices = (currentTime: number) =>
			activeIndependentEffects({ tracks, currentTime, fps: 24 }).map(
				(e) => e.layerIndex
			);
		expect(indices(1.25)).toEqual([0, 1]);
		expect(indices(1.7)).toEqual([1]);
	});
	it("uses the same clip-local half-open window as the CLI on forward and reverse seeks", () => {
		const tracks = timeline();
		expect(collectJianyingEffectRequests({ tracks })).toEqual([
			{
				effectId: preset.presetId,
				packageHash: preset.packageHash,
				startSeconds: 1.125,
				durationSeconds: 0.25,
				adjustValues: preset.adjustValues,
				backend: "independent",
			},
		]);
		expect(
			[26, 27, 32, 33, 29, 27].map(
				(frame) =>
					activeIndependentEffects({
						tracks,
						currentTime: frame / 24,
						fps: 24,
					})[0]?.frame
			)
		).toEqual([undefined, 0, 5, undefined, 2, 0]);
	});
	it("filters disabled, native and unversioned layers and preserves the order of simultaneous effects", () => {
		const tracks = timeline({
			effects: [
				{ ...preset, engine: "jianying-local" },
				{ ...preset, enabled: false },
				{ ...preset, packageHash: "" },
				preset,
				{ ...preset, presetId: "jy-effect-2" },
			],
		});
		expect(
			activeIndependentEffects({ tracks, currentTime: 1.2, fps: 24 }).map(
				(item) => item.effectId
			)
		).toEqual(["jy-effect-1", "jy-effect-2"]);
		expect(hasIndependentEffects({ tracks: timeline({ hidden: true }) })).toBe(
			false
		);
	});
	it("skips readback outside the active interval and composites the returned pixels in it", async () => {
		const { context, data, putImageData, independentFrame } = prepare();
		await applyIndependentCanvasEffects({ context, currentTime: 0 });
		expect(context.ctx.getImageData).not.toHaveBeenCalled();
		await applyIndependentCanvasEffects({ context, currentTime: 1.25 });
		expect(independentFrame).toHaveBeenCalledWith(
			expect.objectContaining({
				width: 1,
				height: 1,
				frameRate: 24,
				effects: [
					expect.objectContaining({
						frame: 3,
						adjustValues: preset.adjustValues,
					}),
				],
			})
		);
		expect([...data]).toEqual([9, 8, 7, 255]);
		expect(putImageData).toHaveBeenCalledTimes(1);
	});
	it("never paints a malformed or cancelled frame", async () => {
		const { context, controller, putImageData, independentFrame } = prepare();
		independentFrame.mockResolvedValueOnce(new Uint8Array(2));
		await expect(
			applyIndependentCanvasEffects({ context, currentTime: 1.25 })
		).rejects.toThrow("尺寸");
		independentFrame.mockImplementationOnce(async () => {
			controller.abort();
			return new Uint8Array(4);
		});
		await expect(
			applyIndependentCanvasEffects({ context, currentTime: 1.25 })
		).rejects.toMatchObject({ name: "AbortError" });
		expect(putImageData).not.toHaveBeenCalled();
	});
	it("does not silently export an unaffected frame without IPC", async () => {
		const { context } = prepare();
		vi.stubGlobal("electronAPI", undefined);
		await expect(
			applyIndependentCanvasEffects({ context, currentTime: 1.25 })
		).rejects.toThrow("桌面版");
	});
});
