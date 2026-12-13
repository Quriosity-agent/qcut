/**
 * A project whose timeline the editor could not load, and so must not save.
 *
 * When reading a project's timeline fails, the editor shows an empty
 * timeline in its place. The stored tracks are still intact, and saving the
 * empty one (an edit's autosave, the save when the window is hidden, a
 * scene switch) would write it over them. Every save of that project's
 * timeline from the editor is therefore refused until a timeline loads.
 *
 * Kept by project, not by scene: the editor holds one timeline at a time,
 * and after a failed load nothing it holds belongs in that project,
 * whichever scene a save names.
 *
 * @module stores/timeline/timeline-load-guard
 */

/** What the auto-save status says while a placeholder is on screen. */
export const TIMELINE_NOT_LOADED_STATUS =
	"Not saved: this timeline failed to load";

let unreadProjectId: string | null = null;

/** The editor shows a placeholder for this project's timeline. */
export function noteTimelineLoadFailed({
	projectId,
}: {
	projectId: string;
}): void {
	unreadProjectId = projectId;
}

/** A timeline was read into the editor: what it holds is real again. */
export function noteTimelineLoaded(): void {
	unreadProjectId = null;
}

/**
 * Whether the editor's tracks are a placeholder for `projectId`'s timeline,
 * which a save would write over the stored one.
 */
export function isTimelinePlaceholder({
	projectId,
}: {
	projectId: string;
}): boolean {
	return unreadProjectId === projectId;
}

/** A save that would write a placeholder over a timeline that did not load. */
export class TimelineNotLoadedError extends Error {
	constructor() {
		super(
			"This project's timeline could not be loaded, so the empty timeline shown in its place is not saved over it. Reopen the project to load it again."
		);
		this.name = "TimelineNotLoadedError";
	}
}

/** Refuses a save of the editor's tracks into a project that did not load. */
export function assertTimelineSaveSafe({
	projectId,
}: {
	projectId: string;
}): void {
	if (isTimelinePlaceholder({ projectId })) throw new TimelineNotLoadedError();
}
