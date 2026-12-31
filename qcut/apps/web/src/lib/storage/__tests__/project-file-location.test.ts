import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockProject } from "@/test/fixtures/project-data";
import { StorageService } from "../storage-service";

function desktop() {
	const storage = {
		list: vi.fn().mockResolvedValue([]),
		save: vi.fn().mockResolvedValue(true),
		projectFilePath: vi.fn(async (key: string) => `/projects/${key}.json`),
	};
	const getFileInfo = vi.fn().mockResolvedValue({ isFile: true });
	vi.stubGlobal("electronAPI", { storage, getFileInfo });
	return { service: new StorageService(), storage, getFileInfo };
}

afterEach(() => vi.unstubAllGlobals());

describe("project info save location", () => {
	it("reveals the same namespaced record that was written", async () => {
		const { service, storage, getFileInfo } = desktop();
		const project = createMockProject({ id: "my-project" });
		await service.saveProject({ project });
		const file = await service.getProjectFilePath({ projectId: project.id });
		const key = storage.save.mock.calls[0][0];
		expect(key).toBe("video-editor-projects_projects_my-project");
		expect(storage.projectFilePath).toHaveBeenCalledWith(key);
		expect(getFileInfo).toHaveBeenCalledWith(file);
		expect(file).toBe(`/projects/${key}.json`);
	});

	it.each([
		null,
		{ isFile: false },
	])("hides missing or non-file locations (%j)", async (info) => {
		const { service, getFileInfo } = desktop();
		getFileInfo.mockResolvedValue(info);
		expect(
			await service.getProjectFilePath({ projectId: "missing" })
		).toBeNull();
	});

	it("does not fabricate a path on an older desktop", async () => {
		const { service, storage, getFileInfo } = desktop();
		vi.stubGlobal("electronAPI", {
			storage: { list: storage.list },
			getFileInfo,
		});
		expect(await service.getProjectFilePath({ projectId: "old" })).toBeNull();
		expect(getFileInfo).not.toHaveBeenCalled();
	});
});
