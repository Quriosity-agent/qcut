import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	saveProject: vi.fn(),
	saveProjectTimeline: vi.fn(),
}));

const activeProject = {
	currentSceneId: "project-scene",
	id: "project-1",
};
const tracks = [
	{
		elements: [],
		id: "track-1",
		name: "Track",
		type: "media" as const,
	},
];

vi.mock("@/lib/storage/storage-service", () => ({
	storageService: {
		saveProject: mocks.saveProject,
		saveProjectTimeline: mocks.saveProjectTimeline,
	},
}));

/** The project the editor has finished loading, as the project store has it. */
const loaded = vi.hoisted(() => ({ projectId: "project-1" as string | null }));

vi.mock("@/stores/project-store", () => ({
	useProjectStore: {
		getState: () => ({ activeProject, loadedProjectId: loaded.projectId }),
	},
}));

vi.mock("@/stores/timeline/timeline-store", () => ({
	useTimelineStore: {
		getState: () => ({ _tracks: tracks }),
	},
}));

vi.mock("@/stores/timeline/scene-store", () => ({
	useSceneStore: {
		getState: () => ({ currentScene: { id: "stale-scene" } }),
	},
}));

import {
	noteTimelineLoadFailed,
	resetTimelineLoadGuard,
} from "@/stores/timeline/timeline-load-guard";
import { useSaveOnVisibilityChange } from "../use-save-on-visibility-change";

describe("visibility save scene authority", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.saveProject.mockResolvedValue(undefined);
		mocks.saveProjectTimeline.mockResolvedValue(undefined);
		Object.defineProperty(document, "visibilityState", {
			configurable: true,
			value: "hidden",
		});
		resetTimelineLoadGuard();
		loaded.projectId = "project-1";
	});

	it("saves to the scene selected by the active project", async () => {
		renderHook(() => useSaveOnVisibilityChange());

		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});

		await waitFor(() => {
			expect(mocks.saveProjectTimeline).toHaveBeenCalledWith({
				projectId: "project-1",
				sceneId: "project-scene",
				tracks,
			});
		});
	});

	it("leaves the stored timeline alone while the project is still being opened", async () => {
		// The project is already the active one, but its timeline has not
		// been read yet: the tracks are the empty ones a load starts from.
		loaded.projectId = null;
		renderHook(() => useSaveOnVisibilityChange());

		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});

		await waitFor(() => {
			expect(mocks.saveProject).toHaveBeenCalledTimes(1);
		});
		expect(mocks.saveProjectTimeline).not.toHaveBeenCalled();
	});

	it("leaves the stored timeline alone when the one on screen failed to load", async () => {
		// The editor shows an empty timeline in place of the one it could not
		// read; hiding the window must not write it over the stored tracks.
		noteTimelineLoadFailed({ projectId: "project-1" });
		renderHook(() => useSaveOnVisibilityChange());

		act(() => {
			document.dispatchEvent(new Event("visibilitychange"));
		});

		// The project's own record is still saved, which is how the save's end
		// is seen here.
		await waitFor(() => {
			expect(mocks.saveProject).toHaveBeenCalledTimes(1);
		});
		expect(mocks.saveProjectTimeline).not.toHaveBeenCalled();
	});
});
