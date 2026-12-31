import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { TimelineTrack, MediaElement } from "@/types/timeline";
import { RenderCache, projectRenderCache } from "../export-reuse-cache";

const stat = vi.hoisted(() => vi.fn());
vi.mock("@qcut/platform-core", () => ({
	platform: () => ({ files: { getFileInfo: stat } }),
}));
vi.mock("@/stores/ai/effects-store", () => ({
	useEffectsStore: { getState: () => ({ getElementEffects: () => [] }) },
}));
vi.mock("@/stores/stickers-overlay-store", () => ({
	useStickersOverlayStore: {
		getState: () => ({ getStickersForExport: () => [] }),
	},
}));
vi.mock("@/stores/screen-recording-store", () => ({
	hasActiveEnhancements: () => false,
	useScreenRecordingEnhancementStore: { getState: () => ({}) },
}));
import { buildReuseRevisions } from "../export-reuse-revisions";

const asset: MediaItem = {
	id: "camera",
	name: "camera.mp4",
	type: "video",
	localPath: "/test/camera.mp4",
	file: new File([], "camera.mp4"),
};
const first: MediaElement = {
	id: "shot",
	type: "media",
	mediaId: "camera",
	name: "shot",
	duration: 2,
	startTime: 0,
	trimStart: 0,
	trimEnd: 0,
};
async function keys({
	change = {},
	projectId = "project",
}: {
	change?: Partial<MediaElement>;
	projectId?: string;
} = {}) {
	const track: TimelineTrack = {
		id: "track",
		name: "Track",
		type: "media",
		elements: [
			{ ...first, ...change },
			{ ...first, startTime: 3, id: "other" },
		],
	};
	const result = await buildReuseRevisions({
		tracks: [track],
		mediaItems: [asset],
		projectId,
		totalDuration: 5,
		fps: 30,
		settings: {
			frameRate: 30,
			format: "mp4",
			quality: "720p",
			width: 720,
			height: 1280,
			filename: "test.mp4",
		},
	});
	return {
		mix: result?.audioKey,
		first: await result?.pictureKey?.({
			first: 0,
			count: 60,
			duration: 2_000_000,
		}),
		last: await result?.pictureKey?.({
			first: 90,
			count: 60,
			duration: 2_000_000,
		}),
	};
}

describe("incremental export", () => {
	beforeEach(() => {
		vi.stubGlobal("crypto", webcrypto);
		stat.mockResolvedValue({ size: 300, modifiedAt: 200, changedAt: 100 });
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});
	it("invalidates only the changed picture section or the automation graph", async () => {
		const original = await keys();
		expect(original.first).toBeTruthy();
		expect(original.last).not.toEqual(original.first);
		const mix = await keys({ change: { volume: 0.5 } });
		expect(mix).toEqual({ ...original, mix: expect.any(String) });
		expect(mix.mix).not.toBe(original.mix);
		const color = await keys({ change: { opacity: 0.5 } });
		expect(color.first).not.toBe(original.first);
		expect(color.last).toBe(original.last);
		expect(color.mix).toBe(original.mix);
		const retimed = await keys({ change: { playbackRate: 1.25 } });
		expect(retimed.first).not.toBe(original.first);
		expect(retimed.mix).not.toBe(original.mix);
	});
	it("rejects another project, replaced files and inaccessible local sources", async () => {
		const original = await keys();
		const other = await keys({ projectId: "other" });
		expect(other.first).not.toBe(original.first);
		expect(other.mix).not.toBe(original.mix);
		stat.mockResolvedValue({ size: 300, modifiedAt: 200, changedAt: 101 });
		const replaced = await keys();
		expect(replaced.last).not.toBe(original.last);
		expect(replaced.mix).not.toBe(original.mix);
		stat.mockRejectedValue(new Error("offline"));
		expect(await keys()).toEqual({
			mix: undefined,
			first: undefined,
			last: undefined,
		});
	});
	it("bounds memory, expires entries and clears on a project switch", () => {
		vi.useFakeTimers();
		const cache = new RenderCache({ limit: 100 });
		const audio = { length: 8, numberOfChannels: 2 } as AudioBuffer;
		cache.write({ key: "first", audio });
		cache.write({ key: "second", audio });
		expect(cache.read({ key: "first" })).toBeUndefined();
		expect(cache.read({ key: "second" })?.audio).toBe(audio);
		vi.advanceTimersByTime(300_001);
		expect(cache.read({ key: "second" })).toBeUndefined();
		projectRenderCache({ projectId: "p1" }).write({ key: "mix", audio });
		expect(
			projectRenderCache({ projectId: "p2" }).read({ key: "mix" })
		).toBeUndefined();
	});
});
