import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storageService } from "@/lib/storage/storage-service";
import { useProjectStore } from "@/stores/project-store";
import type { TProject } from "@/types/project";
import type { TimelineTrack } from "@/types/timeline";
import {
	TIMELINE_NOT_LOADED_STATUS,
	resetTimelineLoadGuard,
} from "../timeline-load-guard";
import { clearAutoSaveTimer } from "../timeline-store-autosave";
import { useTimelineStore } from "../timeline-store";

/**
 * A timeline that cannot be read leaves the editor with an empty one in its
 * place. The stored tracks are still intact: nothing the editor does then
 * (an explicit save, an edit's autosave, a save before a copy) may write the
 * empty timeline over them.
 */

const PROJECT = "project-1";
const SCENE = "scene-1";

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

/** An edit, and the autosave it schedules run to its end. */
async function editAndLetAutosaveRun(): Promise<void> {
	vi.useFakeTimers();
	useTimelineStore.getState().addTrack("media");
	await vi.dynamicImportSettled();
	await vi.advanceTimersByTimeAsync(500);
	vi.useRealTimers();
}

describe("a timeline that fails to load", () => {
	beforeEach(() => {
		resetTimelineLoadGuard();
		useProjectStore.setState({
			activeProject: { id: PROJECT, currentSceneId: SCENE } as TProject,
			loadedProjectId: PROJECT,
			isLoading: false,
		});
		vi.spyOn(storageService, "loadProject").mockResolvedValue(null);
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		clearAutoSaveTimer();
		vi.useRealTimers();
		vi.restoreAllMocks();
		resetTimelineLoadGuard();
		useProjectStore.setState({ activeProject: null, loadedProjectId: null });
	});

	it("is never written over by the empty timeline shown in its place", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		vi.spyOn(storageService, "loadProjectTimeline").mockRejectedValue(
			new Error("the timeline record could not be read")
		);

		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(clipIds()).toEqual([]);
		expect(useTimelineStore.getState().autoSaveStatus).toBe(
			TIMELINE_NOT_LOADED_STATUS
		);

		// A scene switch and "save project" go through this one.
		await useTimelineStore
			.getState()
			.saveProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		// Whichever scene the save names, the tracks are not that project's.
		await useTimelineStore
			.getState()
			.saveProjectTimeline({ projectId: PROJECT, sceneId: "scene-2" });
		expect(await useTimelineStore.getState().saveImmediate()).toBe(false);
		await editAndLetAutosaveRun();

		expect(save).not.toHaveBeenCalled();
		expect(useTimelineStore.getState().autoSaveStatus).toBe(
			TIMELINE_NOT_LOADED_STATUS
		);
	});

	it("is not written over when its tracks cannot be made ready either", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		// Read, but not a timeline the editor can take in.
		vi.spyOn(storageService, "loadProjectTimeline").mockResolvedValue([
			{ id: "track-1", name: "Main Track", type: "media", isMain: true },
		] as unknown as TimelineTrack[]);

		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		await editAndLetAutosaveRun();

		expect(save).not.toHaveBeenCalled();
	});

	it("is saved again once it loads", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		const load = vi
			.spyOn(storageService, "loadProjectTimeline")
			.mockRejectedValueOnce(new Error("the timeline record could not be read"))
			.mockResolvedValue(storedTracks());

		const { loadProjectTimeline, saveImmediate } = useTimelineStore.getState();
		await loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(await saveImmediate()).toBe(false);

		// Reopening the project reads it.
		await loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(load).toHaveBeenCalledTimes(2);
		expect(clipIds()).toEqual(["clip-1"]);
		expect(await saveImmediate()).toBe(true);
		expect(save).toHaveBeenCalledTimes(1);
		expect(save.mock.calls[0][0]).toMatchObject({
			projectId: PROJECT,
			sceneId: SCENE,
		});
	});

	/**
	 * Opening a project makes it the active one before its timeline is read;
	 * until then the editor holds the empty timeline the load starts from.
	 */
	it("is not written over while its project is still being opened", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		useTimelineStore.getState().clearTimeline();
		useProjectStore.setState({ loadedProjectId: null, isLoading: true });

		await useTimelineStore
			.getState()
			.saveProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		expect(await useTimelineStore.getState().saveImmediate()).toBe(false);
		expect(save).not.toHaveBeenCalled();
	});

	it("saves an edit made while the project was being opened once it is open", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		vi.spyOn(storageService, "loadProjectTimeline").mockResolvedValue(
			storedTracks()
		);
		// Switching projects in a running app: the project store does not
		// say "loading" then, only that no project is loaded yet.
		useProjectStore.setState({ loadedProjectId: null, isLoading: false });
		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });

		// The load goes on (stickers, skills) and edits the timeline itself.
		vi.useFakeTimers();
		useTimelineStore.getState().addTrack("media");
		await vi.dynamicImportSettled();
		await vi.advanceTimersByTimeAsync(600);
		expect(save).not.toHaveBeenCalled();

		useProjectStore.setState({ loadedProjectId: PROJECT, isLoading: false });
		await vi.advanceTimersByTimeAsync(600);
		expect(save).toHaveBeenCalledTimes(1);
		expect(
			save.mock.calls[0][0].tracks.flatMap((track: TimelineTrack) =>
				track.elements.map((element) => element.id)
			)
		).toEqual(["clip-1"]);
	});

	it("gives up on an edit's save when the project never finishes opening", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		useProjectStore.setState({ loadedProjectId: null, isLoading: false });
		vi.useFakeTimers();
		useTimelineStore.getState().addTrack("media");
		await vi.dynamicImportSettled();
		// It keeps trying for a minute, then lets go.
		await vi.advanceTimersByTimeAsync(30_000);
		expect(useTimelineStore.getState().autoSaveStatus).toBe("Auto-saving...");
		await vi.advanceTimersByTimeAsync(40_000);
		expect(save).not.toHaveBeenCalled();
		expect(useTimelineStore.getState().autoSaveStatus).toBe("Auto-save idle");
		expect(vi.getTimerCount()).toBe(0);
	});

	/**
	 * A's timeline cannot be read. B is opened and its timeline is read, but
	 * a later step of opening B fails, and the project store puts A back as
	 * the open project with the tracks it had: A's placeholder.
	 */
	it("stays held back when another project's timeline loads in between", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		vi.spyOn(storageService, "loadProjectTimeline").mockImplementation(
			async ({ projectId }) => {
				if (projectId === PROJECT) throw new Error("cannot read the timeline");
				return storedTracks();
			}
		);
		const { loadProjectTimeline, restoreTracks, saveImmediate } =
			useTimelineStore.getState();
		await loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });
		const placeholder = useTimelineStore.getState().tracks;

		// Opening B reads its timeline...
		useProjectStore.setState({
			activeProject: { id: "project-2", currentSceneId: "scene-9" } as TProject,
			loadedProjectId: null,
		});
		await loadProjectTimeline({ projectId: "project-2", sceneId: "scene-9" });
		// ... then fails, and A is the open project again.
		useProjectStore.setState({
			activeProject: { id: PROJECT, currentSceneId: SCENE } as TProject,
			loadedProjectId: PROJECT,
		});
		restoreTracks(placeholder);

		expect(await saveImmediate()).toBe(false);
		await editAndLetAutosaveRun();
		expect(save).not.toHaveBeenCalled();
	});

	it("does not hold back another project", async () => {
		const save = vi
			.spyOn(storageService, "saveProjectTimeline")
			.mockResolvedValue();
		vi.spyOn(storageService, "loadProjectTimeline").mockRejectedValue(
			new Error("the timeline record could not be read")
		);
		await useTimelineStore
			.getState()
			.loadProjectTimeline({ projectId: PROJECT, sceneId: SCENE });

		// A new project takes the editor: its timeline is the editor's own.
		useProjectStore.setState({
			activeProject: { id: "project-2", currentSceneId: "scene-9" } as TProject,
			loadedProjectId: "project-2",
		});
		useTimelineStore.getState().clearTimeline();
		expect(await useTimelineStore.getState().saveImmediate()).toBe(true);
		expect(save).toHaveBeenCalledTimes(1);
		expect(save.mock.calls[0][0]).toMatchObject({ projectId: "project-2" });
	});
});
