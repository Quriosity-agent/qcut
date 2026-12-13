/**
 * When the editor's tracks may be saved as a project's timeline.
 *
 * The tracks on screen are a project's timeline only once that project has
 * been read into the editor. Before that they are something else, and a
 * save (an edit's autosave, the save when the window is hidden, a scene
 * switch, "save project") would write that something over the stored
 * timeline:
 *
 * - While a project is being opened, the editor holds the empty timeline a
 *   load starts from, and the project is already the active one. The
 *   project store's `loadedProjectId` names the project only when its load
 *   has finished.
 * - When reading the timeline failed, the editor shows an empty timeline in
 *   its place for good. That is kept here, by project: the editor holds one
 *   timeline at a time, and after a failed load nothing it holds belongs in
 *   that project, whichever scene a save names. Only a read of that same
 *   project lifts it: the project can come back as the open one without
 *   being read again, when opening another project fails halfway. And when
 *   an open fails, the tracks from before come back, so what they were
 *   comes back with them, either way (`isTimelineUnread` before the open,
 *   `restoreTimelineUnread` in its rollback).
 *
 * Every save of the editor's tracks asks here first.
 *
 * @module stores/timeline/timeline-load-guard
 */

/** What the auto-save status says while a placeholder is on screen. */
export const TIMELINE_NOT_LOADED_STATUS =
	"Not saved: this timeline failed to load";

/** Why the editor's tracks are not a project's timeline. */
export type TimelineSaveRefusal = "project-loading" | "timeline-not-loaded";

/** Projects whose timeline could not be read and has not been read since. */
const unreadProjectIds = new Set<string>();

/** The editor shows a placeholder for this project's timeline. */
export function noteTimelineLoadFailed({
	projectId,
}: {
	projectId: string;
}): void {
	unreadProjectIds.add(projectId);
}

/** This project's timeline was read into the editor. */
export function noteTimelineLoaded({ projectId }: { projectId: string }): void {
	unreadProjectIds.delete(projectId);
}

/**
 * Whether the editor's tracks stand in for `projectId`'s timeline, which
 * could not be read.
 */
export function isTimelineUnread({
	projectId,
}: {
	projectId: string;
}): boolean {
	return unreadProjectIds.has(projectId);
}

/**
 * Puts back what `isTimelineUnread` answered before an open that failed:
 * the editor has the tracks from then again, the project's own or the
 * stand-in, whatever the failed open read or could not read in between.
 */
export function restoreTimelineUnread({
	projectId,
	unread,
}: {
	projectId: string;
	unread: boolean;
}): void {
	if (unread) unreadProjectIds.add(projectId);
	else unreadProjectIds.delete(projectId);
}

/** Test seam: no project is held back. */
export function resetTimelineLoadGuard(): void {
	unreadProjectIds.clear();
}

/**
 * Why the editor's tracks must not be saved as `projectId`'s timeline right
 * now, or null when they are that timeline. `loadedProjectId` is the
 * project store's.
 */
export function timelineSaveRefusal({
	projectId,
	loadedProjectId,
}: {
	projectId: string;
	loadedProjectId: string | null;
}): TimelineSaveRefusal | null {
	if (loadedProjectId !== projectId) return "project-loading";
	if (unreadProjectIds.has(projectId)) return "timeline-not-loaded";
	return null;
}

/** A save that would write something else over a project's stored timeline. */
export class TimelineNotLoadedError extends Error {
	readonly refusal: TimelineSaveRefusal;

	constructor({ refusal }: { refusal: TimelineSaveRefusal }) {
		super(
			refusal === "project-loading"
				? "This project is still being opened: the timeline on screen is not the project's yet, so it is not saved over the stored one."
				: "This project's timeline could not be loaded, so the empty timeline shown in its place is not saved over it. Reopen the project to load it again."
		);
		this.name = "TimelineNotLoadedError";
		this.refusal = refusal;
	}
}

/** Refuses a save of the editor's tracks that are not `projectId`'s timeline. */
export function assertTimelineSaveSafe({
	projectId,
	loadedProjectId,
}: {
	projectId: string;
	loadedProjectId: string | null;
}): void {
	const refusal = timelineSaveRefusal({ projectId, loadedProjectId });
	if (refusal) throw new TimelineNotLoadedError({ refusal });
}
