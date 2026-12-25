import { afterEach, describe, expect, it, vi } from "vitest";
import { TEMPLATE_PROFILES } from "../../../../../../electron/qcut-independent-effect/multi-input-plan";
import {
	activeRequests,
	hasIndependentClipEffects,
	independentRequests,
} from "../independent-canvas-effects";
import { independentCanvasLayers } from "../independent-canvas-layers";
import {
	sampleTemplate,
	scheduleTemplates,
} from "../independent-template-inputs";
import type { RenderContext } from "../export-engine-renderer";

function setup({
	name = "立方向下",
	time = 1,
	attached = false,
	hidden = false,
	offset,
}: {
	name?: string;
	time?: number;
	attached?: boolean;
	hidden?: boolean;
	offset?: number;
} = {}) {
	const p = TEMPLATE_PROFILES.find((item) => item.name === name);
	if (!p) throw new Error("Missing template");
	const effect = {
		presetId: "jy-effect-" + p.effectId,
		engine: "qcut-independent",
		enabled: true,
		packageHash: p.packageHash,
		duration: 10,
		adjustValues:
			offset === undefined
				? []
				: [{ key: "effects_adjust_background_animation", value: offset }],
	};
	const clip = {
		type: "media",
		id: "a",
		mediaId: "first",
		startTime: 0,
		duration: 10,
		trimStart: 1,
		trimEnd: 1,
		playbackRate: 2,
	};
	const tracks = [
		{
			type: "effect",
			id: "region",
			elements: [
				{
					type: "effect",
					id: "fx",
					startTime: 0,
					duration: 10,
					effect,
					...(attached ? { targetElementId: "a" } : {}),
				},
			],
		},
		{
			type: "media",
			id: "upper",
			elements: [{ ...clip, id: "above", mediaId: "overlay" }],
		},
		{
			type: "media",
			id: "base",
			hidden,
			elements: [{ ...clip, id: "b", startTime: 4, mediaId: "second" }, clip],
		},
		{
			type: "media",
			id: "muted",
			muted: true,
			elements: [{ ...clip, id: "muted" }],
		},
		{ type: "audio", id: "sound", elements: [] },
	];
	const controller = new AbortController();
	const canvas = document.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	const context = {
		tracks,
		canvas,
		ctx: {
			getImageData: () => ({ data: new Uint8ClampedArray(4) }),
			putImageData: vi.fn(),
		},
		signal: controller.signal,
		fps: 24,
		mediaItems: ["first", "second", "overlay"].map((id) => ({
			id,
			type: id === "second" ? "image" : "video",
			url: id,
		})),
	} as unknown as RenderContext;
	const requests = independentRequests(context);
	const effects = activeRequests({ requests, currentTime: time, fps: 24 });
	const samples = sampleTemplate({
		context,
		request: requests[0],
		effect: effects[0],
	});
	return { requests, effects, context, controller, samples };
}
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("automatic template sources", () => {
	it("routes global templates through canvas and partitions playback after both trims and speed", () => {
		const { context, samples } = setup();
		expect(hasIndependentClipEffects(context)).toBe(true);
		expect(samples?.map((s) => [s?.element.id, s?.offset])).toEqual([
			["a", 1],
			["a", 3],
			["b", 1],
			["b", 3],
		]);
		expect(setup({ hidden: true }).samples?.map((s) => s?.element.id)).toEqual(
			Array(4).fill("above")
		);
		expect(setup({ attached: true }).samples).toBeUndefined();
	});
	it("uses the source owning an exact cut and applies offsets against the full sequence", () => {
		const samples = setup({ name: "日历流逝", time: 4, offset: 0.25 }).samples;
		expect(samples?.[0]).toMatchObject({ element: { id: "b" }, offset: 0 });
		expect(samples?.[1]).toMatchObject({ element: { id: "b" }, offset: 2 });
	});
	it("distinguishes hold from loop across nonsequential seeks", () => {
		expect(setup({ time: 5 }).samples?.[0]?.offset).toBeCloseTo(2 - 1 / 24);
		expect(setup({ name: "悬空展示", time: 5 }).samples?.[0]?.offset).toBe(1);
		expect(setup({ time: 0 }).samples?.[1]?.offset).toBe(2);
	});
	it("sends ordered RGBA through the editor and keeps clip decoders serialized", async () => {
		const { context } = setup();
		const frame = vi.fn(async () => new Uint8Array(4));
		vi.stubGlobal("electronAPI", {
			jianyingEffects: { independentFrame: frame },
		});
		let busy = false,
			pixel = 0;
		const scratch = {
			canvas: context.canvas,
			clearRect: vi.fn(),
			save: vi.fn(),
			restore: vi.fn(),
			getImageData: () => ({ data: new Uint8ClampedArray([pixel, 0, 0, 255]) }),
		};
		const prototype: {
			getContext: (id: "2d") => CanvasRenderingContext2D | null;
		} = HTMLCanvasElement.prototype;
		vi.spyOn(prototype, "getContext").mockReturnValue(
			scratch as unknown as CanvasRenderingContext2D
		);
		await independentCanvasLayers({
			context,
			currentTime: 1,
			sequenceId: "demo",
			renderSource: async ({ offset, element }) => {
				expect(busy).toBe(false);
				busy = true;
				await Promise.resolve();
				pixel = offset + (element.id === "a" ? 0 : 10);
				busy = false;
			},
		})?.finish();
		expect(frame).toHaveBeenCalledWith(
			expect.objectContaining({
				effects: [
					expect.objectContaining({
						slots: [1, 3, 11, 13].map((v) => new Uint8Array([v, 0, 0, 255])),
					}),
				],
			})
		);
	});
	it("cancels before seeking and refuses a missing source", async () => {
		const run = setup();
		run.controller.abort();
		const render = vi.fn();
		await expect(scheduleTemplates({ ...run, render })).rejects.toThrow();
		expect(render).not.toHaveBeenCalled();
		const second = setup();
		second.context.mediaItems[0].url = undefined;
		await expect(scheduleTemplates({ ...second, render })).rejects.toThrow(
			/unavailable/
		);
	});
});
