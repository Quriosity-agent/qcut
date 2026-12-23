import { describe, it, expect, vi, afterEach } from "vitest";
import type { RenderContext } from "../export-engine-renderer";
import {
	canvasSequence,
	historyStart,
	replayCanvasHistory,
} from "../independent-canvas-replay";

const contextHost: { getContext(id: "2d"): CanvasRenderingContext2D | null } =
	HTMLCanvasElement.prototype;
function surface() {
	return { getImageData: vi.fn() } as unknown as CanvasRenderingContext2D;
}
function composition() {
	const canvas = document.createElement("canvas");
	const ctx = {} as CanvasRenderingContext2D;
	const controller = new AbortController();
	const context: RenderContext = {
		canvas,
		ctx,
		tracks: [],
		mediaItems: [],
		fps: 25,
		usedImages: new Set(),
		videoCache: new Map(),
		signal: controller.signal,
	};
	return { controller, context };
}

afterEach(() => vi.restoreAllMocks());

describe("offscreen independent effect seeks", () => {
	it("changes identity on timeline, media, settings, canvas and background edits", () => {
		const { context } = composition();
		const current = () => canvasSequence({ context, settings: "a" });
		const ids = new Set([current()]);
		expect(current()).toBe([...ids][0]);
		context.tracks = [];
		ids.add(current());
		context.mediaItems = [];
		ids.add(current());
		context.canvas = document.createElement("canvas");
		ids.add(current());
		context.backgroundColor = "red";
		ids.add(current());
		ids.add(canvasSequence({ context, settings: "b" }));
		expect(ids.size).toBe(6);
	});
	it("checks upstream revisions even when preview segments share a scope", () => {
		const { context } = composition();
		context.independentSequenceScope = {};
		const initial = canvasSequence({ context, settings: "a" });
		context.canvas = document.createElement("canvas");
		expect(canvasSequence({ context, settings: "a" })).toBe(initial);
		const adjusted = canvasSequence({ context, settings: "b" });
		expect(adjusted).not.toBe(initial);
		context.mediaItems = [];
		expect(canvasSequence({ context, settings: "b" })).not.toBe(adjusted);
	});
	it("uses only the replay signal from the desktop and bounds it to the timeline", () => {
		const error = new Error(
			"Error invoking remote method 'frame': QCUT_EFFECT_REPLAY_REQUIRED_3"
		);
		expect(historyStart({ error, frame: 8 })).toBe(5);
		expect(() => historyStart({ error, frame: 2 })).toThrow(error);
		for (const message of [
			"QCUT_EFFECT_REPLAY_REQUIRED_0",
			"QCUT_EFFECT_REPLAY_REQUIRED_1s",
			"renderer failed",
		]) {
			expect(() =>
				historyStart({ error: new Error(message), frame: 8 })
			).toThrow(message);
		}
	});
	it("replays earlier overlapping layers in order on a disposable canvas without altering the target", async () => {
		const { context } = composition();
		const width = context.canvas.width;
		const ctx = surface();
		vi.spyOn(contextHost, "getContext").mockReturnValue(ctx);
		const frames: number[] = [];
		const surfaces = new Set<HTMLCanvasElement>();
		const video = document.createElement("video");
		const pause = vi.spyOn(video, "pause").mockImplementation(() => {});
		const load = vi.spyOn(video, "load").mockImplementation(() => {});
		await replayCanvasHistory({
			context,
			first: 5,
			end: 10,
			sequenceId: "preview",
			render: async ({ context: target, currentTime, sequenceId }) => {
				expect(target.canvas).not.toBe(context.canvas);
				expect(target.ctx).toBe(ctx);
				expect(sequenceId).toBe("preview");
				surfaces.add(target.canvas);
				target.videoCache.set("scratch", video);
				if (!frames.length && currentTime === 5 / 25)
					throw new Error("QCUT_EFFECT_REPLAY_REQUIRED_3");
				frames.push(Math.round(currentTime * 25));
			},
		});
		expect(frames).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
		expect(context.canvas.width).toBe(width);
		expect(context.videoCache.size).toBe(0);
		expect(surfaces.size).toBe(1);
		expect([...surfaces][0].width).toBe(0);
		expect(pause).toHaveBeenCalledOnce();
		expect(load).toHaveBeenCalledOnce();
	});
	it("cancels while rebuilding a long clip before drawing another frame", async () => {
		const { context, controller } = composition();
		vi.spyOn(contextHost, "getContext").mockReturnValue(surface());
		const frames: number[] = [];
		await expect(
			replayCanvasHistory({
				context,
				first: 50,
				end: 200000,
				sequenceId: "export",
				render: async ({ currentTime }) => {
					frames.push(currentTime);
					if (frames.length === 3) controller.abort();
				},
			})
		).rejects.toMatchObject({ name: "AbortError" });
		expect(frames).toEqual([2, 51 / 25, 52 / 25]);
	});
});
