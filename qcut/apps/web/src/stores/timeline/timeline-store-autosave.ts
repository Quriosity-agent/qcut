/**
 * Timeline Store Auto-save Helpers
 *
 * Debounced auto-save infrastructure with cross-project guards.
 * Uses dependency injection for store access.
 *
 * @module stores/timeline-store-autosave
 */

import type { TimelineTrack } from "@/types/timeline";
import {
	sortTracksByOrder,
	ensureMainTrack,
	reconcileTimelineTransitions,
} from "@/types/timeline";
import { storageService } from "@/lib/storage/storage-service";
import {
	handleError,
	ErrorCategory,
	ErrorSeverity,
} from "@/lib/debug/error-handler";
import { debugLog } from "@/lib/debug/debug-config";
import type { StoreGet, StoreSet } from "./timeline-store-operations";
import { getTimelineElementDuration } from "@/lib/timeline";
import {
	TIMELINE_NOT_LOADED_STATUS,
	timelineSaveRefusal,
} from "./timeline-load-guard";

// Module-level timer for debounced auto-save
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
/** How soon an autosave held back by a project still loading is tried again. */
const LOADING_RETRY_MS = 250;
/** A minute of retries: a load that takes longer has stalled. */
const LOADING_RETRY_LIMIT = 240;

/**
 * Returns the auto-save timer reference for external cancellation (e.g., saveImmediate).
 */
export function getAutoSaveTimer(): ReturnType<typeof setTimeout> | null {
	return autoSaveTimer;
}

/** Cancels any pending debounced auto-save timer. */
export function clearAutoSaveTimer(): void {
	if (autoSaveTimer) {
		clearTimeout(autoSaveTimer);
		autoSaveTimer = null;
	}
}

/**
 * Creates auto-save closure helpers for the timeline store.
 */
export function createAutoSaveHelpers(get: StoreGet, set: StoreSet) {
	const updateTracks = (newTracks: TimelineTrack[]) => {
		const reconciledTracks = reconcileTimelineTransitions({
			tracks: newTracks,
			getElementDuration: ({ element }) =>
				getTimelineElementDuration({ element }),
		});
		const tracksWithMain = ensureMainTrack(reconciledTracks);
		const sortedTracks = sortTracksByOrder(tracksWithMain);
		const selectedTransition = get().selectedTransition;
		const transitionStillExists = selectedTransition
			? sortedTracks.some(
					(track) =>
						track.id === selectedTransition.trackId &&
						track.transitions?.some(
							(transition) => transition.id === selectedTransition.transitionId
						)
				)
			: false;
		set({
			_tracks: sortedTracks,
			tracks: sortedTracks,
			selectedTransition: transitionStillExists ? selectedTransition : null,
		});
	};

	const autoSaveTimelineGuarded = async (
		scheduledProjectId: string,
		attempt = 0
	) => {
		try {
			const { useProjectStore } = await import("../project-store");
			const { activeProject, loadedProjectId } = useProjectStore.getState();

			// Guard: Skip save if project changed since scheduling
			if (!activeProject || activeProject.id !== scheduledProjectId) {
				debugLog(
					`[TimelineStore] Skipping auto-save: project changed (scheduled: ${scheduledProjectId}, current: ${activeProject?.id})`
				);
				set({
					isAutoSaving: false,
					autoSaveStatus: "Auto-save idle",
				});
				return;
			}

			// The tracks are not this project's timeline: they stand in for one
			// that failed to load, or the project is still being opened. Saving
			// them would write over the stored timeline.
			const refusal = timelineSaveRefusal({
				projectId: activeProject.id,
				loadedProjectId,
			});
			if (refusal === "project-loading" && attempt < LOADING_RETRY_LIMIT) {
				// An edit made while the project was still opening, by the load
				// itself (a legacy sticker moved onto the timeline) or by the
				// user once the timeline was there, is saved when the project
				// is open, without waiting for another edit.
				autoSaveTimer = setTimeout(
					() => autoSaveTimelineGuarded(scheduledProjectId, attempt + 1),
					LOADING_RETRY_MS
				);
				return;
			}
			if (refusal) {
				set({
					isAutoSaving: false,
					autoSaveStatus:
						refusal === "timeline-not-loaded"
							? TIMELINE_NOT_LOADED_STATUS
							: "Auto-save idle",
				});
				return;
			}

			try {
				await storageService.saveProjectTimeline({
					projectId: activeProject.id,
					tracks: get()._tracks,
					sceneId: activeProject.currentSceneId,
				});
				set({
					isAutoSaving: false,
					autoSaveStatus: "Auto-saved",
					lastAutoSaveAt: Date.now(),
				});
				// Only edits schedule this save, so the project changed now.
				try {
					await useProjectStore
						.getState()
						.markProjectContentChanged(activeProject.id);
				} catch (error) {
					// The timeline is saved; its time stamp is not worth failing for.
					debugLog("[TimelineStore] Project change time not recorded", error);
				}
			} catch (error) {
				set({
					isAutoSaving: false,
					autoSaveStatus: "Auto-save failed",
				});
				handleError(error, {
					operation: "Auto-save Timeline",
					category: ErrorCategory.STORAGE,
					severity: ErrorSeverity.LOW,
					showToast: false,
					metadata: {
						projectId: activeProject.id,
						trackCount: get()._tracks.length,
					},
				});
			}
		} catch (error) {
			set({
				isAutoSaving: false,
				autoSaveStatus: "Auto-save failed",
			});
			handleError(error, {
				operation: "Access Project Store",
				category: ErrorCategory.STORAGE,
				severity: ErrorSeverity.LOW,
				showToast: false,
				metadata: {
					operation: "timeline-autosave",
				},
			});
		}
	};

	const autoSaveTimeline = async () => {
		const { useProjectStore } = await import("../project-store");
		const projectId = useProjectStore.getState().activeProject?.id;
		if (projectId) {
			await autoSaveTimelineGuarded(projectId);
		}
	};

	const updateTracksAndSave = async (newTracks: TimelineTrack[]) => {
		updateTracks(newTracks);

		// Capture projectId at schedule time (not at save time)
		const { useProjectStore } = await import("../project-store");
		const scheduledProjectId = useProjectStore.getState().activeProject?.id;

		if (!scheduledProjectId) {
			// No active project, skip auto-save
			return;
		}

		// Auto-save in background with debouncing
		set({
			isAutoSaving: true,
			autoSaveStatus: "Auto-saving...",
		});

		// Cancel previous timer to prevent race conditions and stale saves
		if (autoSaveTimer) {
			clearTimeout(autoSaveTimer);
		}
		autoSaveTimer = setTimeout(
			() => autoSaveTimelineGuarded(scheduledProjectId),
			50
		);
	};

	return { updateTracks, autoSaveTimeline, updateTracksAndSave };
}
