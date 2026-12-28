import type { StudioLibraryItem } from "../../../../../electron/ai-studio/contract";
import { useMediaStore } from "@/stores/media/media-store";
import { useProjectStore } from "@/stores/project-store";

/**
 * The media items of the open project, for the desktop's Studio asset links.
 * Throws while they are loading: an item that has not been read yet must not
 * look like one that the user removed.
 */
export function readStudioLibrary({
	projectId,
}: {
	projectId: string;
}): StudioLibraryItem[] {
	const { isLoading, mediaItems } = useMediaStore.getState();
	if (useProjectStore.getState().loadedProjectId !== projectId || isLoading)
		throw new Error("The media library is not ready");
	return mediaItems.map(({ id, localPath }) => ({ id, path: localPath }));
}
