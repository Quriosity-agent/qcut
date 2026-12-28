import { beforeEach, describe, expect, it, vi } from "vitest";

const { media, project } = vi.hoisted(() => ({
	media: {
		isLoading: false,
		mediaItems: [] as Array<{ id: string; name: string; localPath?: string }>,
	},
	project: { loadedProjectId: null as string | null },
}));
vi.mock("@/stores/media/media-store", () => ({
	useMediaStore: { getState: () => media },
}));
vi.mock("@/stores/project-store", () => ({
	useProjectStore: { getState: () => project },
}));

import { readStudioLibrary } from "../studio-library";

describe("readStudioLibrary", () => {
	beforeEach(() => {
		project.loadedProjectId = "project-1";
		media.isLoading = false;
		media.mediaItems = [
			{ id: "a", name: "a.mp4", localPath: "/media/a.mp4" },
			{ id: "b", name: "b.mp4" },
		];
	});

	it("returns only IDs and paths, without removed items", () => {
		expect(readStudioLibrary({ projectId: "project-1" })).toEqual([
			{ id: "a", path: "/media/a.mp4" },
			{ id: "b", path: undefined },
		]);
		media.mediaItems = media.mediaItems.slice(1);
		expect(
			readStudioLibrary({ projectId: "project-1" }).map(({ id }) => id)
		).toEqual(["b"]);
	});

	it("does not report an unloaded library as empty", () => {
		expect(() => readStudioLibrary({ projectId: "project-2" })).toThrow();
		media.isLoading = true;
		expect(() => readStudioLibrary({ projectId: "project-1" })).toThrow();
		media.isLoading = false;
		project.loadedProjectId = null;
		expect(() => readStudioLibrary({ projectId: "project-1" })).toThrow();
	});
});
