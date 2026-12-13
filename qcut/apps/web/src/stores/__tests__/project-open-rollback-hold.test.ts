import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@qcut/platform-core", async (importOriginal) => ({
	...(await importOriginal<typeof import("@qcut/platform-core")>()),
	platform: () => ({}),
}));

import { storageService } from "@/lib/storage/storage-service";
import { getMediaStore } from "@/stores/media/media-store-loader";
import { useProjectStore } from "@/stores/project-store";
import { useStickersOverlayStore } from "@/stores/stickers-overlay-store";
import { useSceneStore } from "@/stores/timeline/scene-store";
import { resetTimelineLoadGuard } from "@/stores/timeline/timeline-load-guard";
import { clearAutoSaveTimer } from "@/stores/timeline/timeline-store-autosave";
import { useTimelineStore } from "@/stores/timeline/timeline-store";
import type { TProject } from "@/types/project";
import type { TimelineTrack } from "@/types/timeline";

/**
 * Opening a project that fails halfway puts back what the editor held
 * before. When that was the empty timeline shown for one that could not be
 * read, it must come back as exactly that: not saveable. Run on the real
 * project and timeline stores.
 */

const PROJECT: TProject = {
	id: "project-1",
	name: "Trailer",
	thumbnail: "",
	createdAt: new Date("2026-12-01T00:00:00Z"),
	updatedAt: new Date("2026-12-01T00:00:00Z"),
	scenes: [
		{
			id: "scene-1",
			name: "Main scene",
			isMain: true,
			createdAt: new Date("2026-12-01T00:00:00Z"),
			updatedAt: new Date("2026-12-01T00:00:00Z"),
		},
	],
	currentSceneId: "scene-1",
	backgroundColor: "#000000",
	backgroundType: "color",
	blurIntensity: 8,
	bookmarks: [],
	fps: 30,
	canvasSize: { width: 1920, height: 1080 },
	canvasMode: "preset",
} as TProject;

function storedTracks(): TimelineTrack[] {
	return [
		{
			id: "track-1",
			name: "Main Track",
			type: "media",
			isMain: true,
			elements: [
				{
					id: "clip-1",
					name: "clip-1",
					type: "media",
					mediaId: "media-1",
					startTime: 0,
					duration: 4,
					trimStart: 0,
					trimEnd: 0,
				},
			],
		},
	];
}

function clipIds(): string[] {
	return useTimelineStore
		.getState()
		.tracks.flatMap((track) => track.elements.map((element) => element.id));
}

describe("an open that fails after it read the timeline", () => {
	const loadStickers = vi.fn(async (_projectId: string) => {});

	beforeEach(async () => {
		resetTimelineLoadGuard();
		loadStickers.mockReset();
		loadStickers.mockResolvedValue(undefined);
		const { useMediaStore } = await getMediaStore();
		useMediaStore.setState({
			clearAllMedia: vi.fn(),
			loadProjectMedia: vi.fn(async () => {}),
			restoreMediaItems: vi.fn(),
		});
		useSceneStore.setState({
			clearScenes: vi.fn(),
			initializeProjectScenes: vi.fn(async () => {}),
		});
		useStickersOverlayStore.setState({
			clearAllStickers: vi.fn(),
			loadFromProject: loadStickers,
		});
		useProjectStore.setState({
			activeProject: null,
			loadedProjectId: null,
			isInitialized: true,
		});
		useTimelineStore.getState().clearTimeline();
		vi.spyOn(storageService, "loadProject").mockResolvedValue(PROJECT);
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		clearAutoSaveTimer();
		vi.useRealTimers();
		vi.restoreAllMocks();
		resetTimelineLoadGuard();
		useProjectStore.setState({ activeProject: null, loadedProjectId: null });
	});

	it("does not make the placeholder it puts back saveable", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		const read = vi
			.spyOn(storageService, "loadProjectTimeline")
			.mockRejectedValueOnce(new Error("the timeline record could not be read"))
			.mockResolvedValue(storedTracks());
		const { loadProject } = useProjectStore.getState();

		// The project opens with an empty timeline in place of its own.
		await loadProject(PROJECT.id);
		expect(useProjectStore.getState().loadedProjectId).toBe(PROJECT.id);
		expect(clipIds()).toEqual([]);

		// Opened again: this time the timeline is read, and a later step fails.
		loadStickers.mockRejectedValueOnce(new Error("stickers could not be read"));
		await expect(loadProject(PROJECT.id)).rejects.toThrow(
			"stickers could not be read"
		);
		expect(read).toHaveBeenCalledTimes(2);
		// The editor is back where it was: the project, with the placeholder.
		expect(useProjectStore.getState().loadedProjectId).toBe(PROJECT.id);
		expect(clipIds()).toEqual([]);

		expect(await useTimelineStore.getState().saveImmediate()).toBe(false);
		await useTimelineStore
			.getState()
			.saveProjectTimeline({ projectId: PROJECT.id, sceneId: "scene-1" });
		expect(save).not.toHaveBeenCalled();

		// An open that goes through reads the timeline and lifts the hold.
		await loadProject(PROJECT.id);
		expect(clipIds()).toEqual(["clip-1"]);
		expect(await useTimelineStore.getState().saveImmediate()).toBe(true);
		expect(save).toHaveBeenCalledTimes(1);
	});

	it("leaves a project saveable whose earlier timeline was read", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		vi.spyOn(storageService, "loadProjectTimeline").mockResolvedValue(
			storedTracks()
		);
		const { loadProject } = useProjectStore.getState();
		await loadProject(PROJECT.id);

		loadStickers.mockRejectedValueOnce(new Error("stickers could not be read"));
		await expect(loadProject(PROJECT.id)).rejects.toThrow();
		// The tracks put back are the project's own.
		expect(clipIds()).toEqual(["clip-1"]);
		expect(await useTimelineStore.getState().saveImmediate()).toBe(true);
		expect(save).toHaveBeenCalledTimes(1);
	});

	it("leaves it saveable when the failed open could not read the timeline either", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		const read = vi
			.spyOn(storageService, "loadProjectTimeline")
			.mockResolvedValue(storedTracks());
		const { loadProject } = useProjectStore.getState();
		await loadProject(PROJECT.id);

		// Opened again: the timeline cannot be read this time, and then the
		// open fails. The tracks from the first open come back.
		read.mockRejectedValueOnce(
			new Error("the timeline record could not be read")
		);
		loadStickers.mockRejectedValueOnce(new Error("stickers could not be read"));
		await expect(loadProject(PROJECT.id)).rejects.toThrow();
		expect(clipIds()).toEqual(["clip-1"]);

		// They are the project's timeline, so they are saved as before.
		expect(await useTimelineStore.getState().saveImmediate()).toBe(true);
		expect(save).toHaveBeenCalledTimes(1);
		expect(save.mock.calls[0][0].tracks[0].elements).toHaveLength(1);
	});
});
