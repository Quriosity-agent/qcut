/**
 * Claude editor integration platform API.
 * Covers media, timeline, transaction, project, export, diagnostics,
 * analyze, events, notifications, navigator, screen recording bridge,
 * UI, state, and project CRUD sub-namespaces.
 *
 * This is the largest API surface — desktop-only in QCut Lite.
 *
 * @module @qcut/platform-core/types/claude-api
 */

// ---------------------------------------------------------------------------
// Claude Media
// ---------------------------------------------------------------------------

export interface PlatformClaudeMediaAPI {
	list(projectId: string): Promise<unknown[]>;
	info(projectId: string, mediaId: string): Promise<unknown>;
	import(projectId: string, source: unknown): Promise<unknown>;
	delete(projectId: string, mediaId: string): Promise<boolean>;
	rename(projectId: string, mediaId: string, newName: string): Promise<unknown>;
	onMediaImported(callback: (data: unknown) => void | Promise<void>): void;
	onMediaDeleted(callback: (data: unknown) => void | Promise<void>): void;
	/** A media file was renamed in the project folder; its id changed with it. */
	onMediaRenamed?(callback: (data: unknown) => void | Promise<void>): void;
	/**
	 * Read again the media files that changed in the project folder; the
	 * callback's answer goes back to the desktop app.
	 */
	onMediaRefresh?(
		callback: (data: unknown) => unknown | Promise<unknown>
	): void;
	/**
	 * The project's media renames that are noted and not settled, as the
	 * desktop app holds them, each with whether the app is at work on it at
	 * this moment (`atWork`).
	 */
	unsettledRenames?(projectId: string): Promise<unknown[]>;
	/**
	 * Has the desktop app drop the note of a rename the editor has settled.
	 * False when the note is kept: the app is at work on the rename, or has
	 * written the note again since the one the editor read (`notedAt`).
	 */
	forgetSettledRename?(request: {
		projectId: string;
		oldId: string;
		newId: string;
		notedAt: number;
	}): Promise<boolean>;
}

// ---------------------------------------------------------------------------
// Claude Timeline
// ---------------------------------------------------------------------------

export interface PlatformClaudeTimelineAPI {
	export(projectId: string, format?: string): Promise<unknown>;
	import(projectId: string, data: unknown, format?: string): Promise<unknown>;
	addElement(projectId: string, element: unknown): Promise<unknown>;
	batchAddElements(projectId: string, elements: unknown[]): Promise<unknown>;
	updateElement(
		projectId: string,
		elementId: string,
		changes: unknown
	): Promise<unknown>;
	batchUpdateElements(projectId: string, updates: unknown[]): Promise<unknown>;
	removeElement(projectId: string, elementId: string): Promise<unknown>;
	batchDeleteElements(
		projectId: string,
		elements: unknown[],
		ripple?: boolean
	): Promise<unknown>;
	deleteRange(projectId: string, request: unknown): Promise<unknown>;
	arrange(projectId: string, request: unknown): Promise<unknown>;
	trackOperation(projectId: string, request: unknown): Promise<unknown>;
	splitElement(
		projectId: string,
		elementId: string,
		splitTime: number,
		mode?: string
	): Promise<unknown>;
	moveElement(
		projectId: string,
		elementId: string,
		toTrackId: string,
		newStartTime: number
	): Promise<unknown>;
	selectElements(projectId: string, elements: unknown[]): Promise<unknown>;
	getSelection(projectId: string): Promise<unknown[]>;
	clearSelection(projectId: string): Promise<unknown>;

	// Event listeners
	/**
	 * `requestId` is echoed by `sendResponse` so main matches the answer; a
	 * `projectId` the editor does not have loaded is read from storage.
	 */
	onRequest(
		callback: (request?: { requestId?: string; projectId?: string }) => void
	): void;
	onApply(callback: (timeline: unknown, replace?: boolean) => void): void;
	onAddElement(callback: (element: unknown) => void): void;
	onBatchAddElements(callback: (data: unknown) => void): void;
	sendBatchAddElementsResponse(requestId: string, result: unknown): void;
	onUpdateElement(callback: (data: unknown) => void): void;
	onBatchUpdateElements(callback: (data: unknown) => void): void;
	sendBatchUpdateElementsResponse(requestId: string, result: unknown): void;
	onRemoveElement(callback: (id: string) => void): void;
	onBatchDeleteElements(callback: (data: unknown) => void): void;
	sendBatchDeleteElementsResponse(requestId: string, result: unknown): void;
	/** Split clips by their shots (one clip or a track) and answer with the result. */
	onShotSplit(
		callback: (data: {
			requestId: string;
			correlationId?: string;
			request: Record<string, unknown>;
		}) => void
	): void;
	sendShotSplitResponse(
		requestId: string,
		result:
			| { ok: true; response: Record<string, unknown> }
			| { ok: false; error: string }
	): void;
	onBeatsMark: (
		callback: (data: { requestId: string; request: unknown }) => void
	) => void;
	sendBeatsMarkResponse: (
		requestId: string,
		result:
			| { ok: true; response: Record<string, unknown> }
			| { ok: false; error: string }
	) => void;
	onSnapToBeats: (
		callback: (data: { requestId: string; request: unknown }) => void
	) => void;
	sendSnapToBeatsResponse: (
		requestId: string,
		result:
			| { ok: true; response: Record<string, unknown> }
			| { ok: false; error: string }
	) => void;
	/** `editing insert-gap` and `timeline snap --to frames`. */
	onTimeEdit: (
		callback: (data: { requestId: string; request: unknown }) => void
	) => void;
	sendTimeEditResponse: (
		requestId: string,
		result:
			| { ok: true; response: Record<string, unknown> }
			| { ok: false; error: string }
	) => void;
	onSplitElement(callback: (data: unknown) => void): void;
	sendSplitResponse(requestId: string, result: unknown): void;
	onExecuteCuts(callback: (data: unknown) => void): void;
	sendExecuteCutsResponse(requestId: string, result: unknown): void;
	onMoveElement(callback: (data: unknown) => void): void;
	onSelectElements(callback: (data: unknown) => void): void;
	onGetSelection(callback: (data: unknown) => void): void;
	sendSelectionResponse(requestId: string, elements: unknown): void;
	onClearSelection(callback: () => void): void;
	onPlayback(callback: (data: { action: string; time?: number }) => void): void;
	onDeleteRange(callback: (data: unknown) => void): void;
	sendDeleteRangeResponse(requestId: string, result: unknown): void;
	onArrange(callback: (data: unknown) => void): void;
	sendArrangeResponse(requestId: string, result: unknown): void;
	onTrackOperation(
		callback: (data: { requestId: string; request: unknown }) => void
	): void;
	sendTrackOperationResponse(requestId: string, result: unknown): void;
	onAudioMixOperation?(
		callback: (data: { requestId: string; request: unknown }) => void
	): void;
	sendAudioMixOperationResponse?(requestId: string, result: unknown): void;
	onLoadSpeech(callback: (data: unknown) => void): void;
	/** `error` instead of a timeline when the request could not be answered. */
	sendResponse(timeline: unknown, requestId?: string, error?: string): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude Transaction
// ---------------------------------------------------------------------------

/** What an undo or redo did to the timeline: counts and the first ten elements. */
export interface PlatformUndoRedoChanges {
	added: number;
	removed: number;
	moved: number;
	/** Elements that kept their place but not their settings (a replaced media, a trim). */
	changed: number;
	elements: Array<{
		elementId: string;
		name?: string;
		change: "added" | "removed" | "moved" | "changed";
		trackId: string;
		startTime: number;
		duration: number;
		/** Where a moved element was before. */
		from?: { trackId: string; startTime: number; duration: number };
		/** For a moved or changed element: the fields that differ. */
		fields?: string[];
	}>;
}

export interface PlatformClaudeTransactionAPI {
	onBegin(
		callback: (data: {
			requestId: string;
			transactionId: string;
			label?: string;
			timeoutMs: number;
			createdAt: number;
			expiresAt: number;
		}) => void
	): void;
	sendBeginResponse(
		requestId: string,
		result: { success: boolean; error?: string; message?: string }
	): void;
	onCommit(
		callback: (data: {
			requestId: string;
			transactionId: string;
			label?: string;
		}) => void
	): void;
	sendCommitResponse(
		requestId: string,
		result: {
			success: boolean;
			error?: string;
			message?: string;
			historyEntryAdded?: boolean;
		}
	): void;
	onRollback(
		callback: (data: {
			requestId: string;
			transactionId: string;
			reason?: string;
			/** End without restoring the timeline (nobody edited under it). */
			discard?: boolean;
		}) => void
	): void;
	sendRollbackResponse(
		requestId: string,
		result: { success: boolean; error?: string; message?: string }
	): void;
	onUndo(callback: (data: { requestId: string }) => void): void;
	sendUndoResponse(
		requestId: string,
		result: {
			applied: boolean;
			undoCount: number;
			redoCount: number;
			label?: string;
			changes?: PlatformUndoRedoChanges;
		}
	): void;
	onRedo(callback: (data: { requestId: string }) => void): void;
	sendRedoResponse(
		requestId: string,
		result: {
			applied: boolean;
			undoCount: number;
			redoCount: number;
			label?: string;
			changes?: PlatformUndoRedoChanges;
		}
	): void;
	onHistory(callback: (data: { requestId: string }) => void): void;
	sendHistoryResponse(
		requestId: string,
		result: {
			undoCount: number;
			redoCount: number;
			entries: Array<{
				label: string;
				timestamp: number;
				transactionId?: string;
			}>;
			redoEntries?: Array<{
				label: string;
				timestamp: number;
				transactionId?: string;
			}>;
			/** The transaction the editor holds open, if any. */
			activeTransaction?: {
				id: string;
				label?: string;
				createdAt: number;
				expiresAt: number;
				projectId?: string;
			} | null;
		}
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude Project
// ---------------------------------------------------------------------------

export interface PlatformClaudeProjectAPI {
	getSettings(projectId: string): Promise<unknown>;
	/** `broadcast: false` writes project.qcut without echoing to the editor. */
	updateSettings(
		projectId: string,
		settings: unknown,
		options?: { broadcast?: boolean }
	): Promise<unknown>;
	getStats(projectId: string): Promise<unknown>;
	onStatsRequest(
		callback: (projectId: string, requestId: string) => void
	): void;
	sendStatsResponse(stats: unknown, requestId: string): void;
	onUpdated(
		callback: (projectId: string, settings: Record<string, unknown>) => void
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude Export
// ---------------------------------------------------------------------------

export interface PlatformClaudeExportAPI {
	getPresets(): Promise<unknown[]>;
	recommend(projectId: string, target?: string): Promise<unknown>;
}

// ---------------------------------------------------------------------------
// Claude Diagnostics
// ---------------------------------------------------------------------------

export interface PlatformClaudeDiagnosticsAPI {
	analyze(error: unknown): Promise<unknown>;
}

// ---------------------------------------------------------------------------
// Claude Analyze
// ---------------------------------------------------------------------------

export interface PlatformClaudeAnalyzeAPI {
	run(projectId: string, options?: Record<string, unknown>): Promise<unknown>;
	models(): Promise<unknown[]>;
	scenes(
		projectId: string,
		options: {
			mediaId: string;
			/** `auto` (default) tries jianying, then onnx, then ffmpeg. */
			engine?: PlatformSceneEngineChoice;
			threshold?: number;
			aiAnalysis?: boolean;
			model?: string;
		}
	): Promise<{
		/** The engine that ran. */
		engine: PlatformSceneEngine;
		requestedEngine?: PlatformSceneEngineChoice;
		fallbacks?: Array<{ engine: PlatformSceneEngine; reason: string }>;
		route?: string;
		durationSeconds?: number;
		scenes: Array<{
			timestamp: number;
			confidence: number;
			description?: string;
			shotType?: "wide" | "medium" | "close-up" | "cutaway" | "unknown";
			transitionType?: "cut" | "dissolve" | "fade" | "unknown";
		}>;
		totalScenes: number;
		averageShotDuration: number;
	}>;
	/** Which scene engines can run on this machine, and the one auto would pick. */
	engines(): Promise<PlatformSceneEnginesStatus>;
}

export type PlatformSceneEngine = "jianying" | "onnx" | "ffmpeg";
export type PlatformSceneEngineChoice = "auto" | PlatformSceneEngine;

export interface PlatformSceneEngineAvailability {
	engine: PlatformSceneEngine;
	available: boolean;
	message: string;
	route?: string;
}

export interface PlatformSceneEnginesStatus {
	engines: PlatformSceneEngineAvailability[];
	preferred: PlatformSceneEngine | null;
}

// ---------------------------------------------------------------------------
// Claude Events
// ---------------------------------------------------------------------------

export interface PlatformClaudeEventsAPI {
	emit(event: Record<string, unknown>): void;
}

// ---------------------------------------------------------------------------
// Claude Notifications
// ---------------------------------------------------------------------------

export interface PlatformClaudeNotificationsAPI {
	enable(sessionId: string): Promise<unknown>;
	disable(): Promise<unknown>;
	status(): Promise<unknown>;
	history(limit?: number): Promise<unknown[]>;
}

// ---------------------------------------------------------------------------
// Claude Navigator
// ---------------------------------------------------------------------------

export interface PlatformClaudeNavigatorAPI {
	onProjectsRequest(callback: (data: { requestId: string }) => void): void;
	sendProjectsResponse(
		requestId: string,
		result: {
			projects: Array<{
				id: string;
				name: string;
				createdAt: string;
				updatedAt: string;
			}>;
			activeProjectId: string | null;
		}
	): void;
	onOpenRequest(
		callback: (data: { requestId: string; projectId: string }) => void
	): void;
	sendOpenResponse(
		requestId: string,
		result: { navigated: boolean; projectId: string; error?: string }
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude Screen Recording Bridge
// ---------------------------------------------------------------------------

export interface PlatformClaudeScreenRecordingBridgeAPI {
	onStartRequest(
		callback: (data: {
			requestId: string;
			options: {
				sourceId?: string;
				fileName?: string;
				captureMode?: string;
				recordingQuality?: string;
			};
		}) => void
	): void;
	sendStartResponse(
		requestId: string,
		result?: {
			sessionId: string;
			sourceId: string;
			sourceName: string;
			filePath: string;
			startedAt: number;
			mimeType: string | null;
			firstChunkAt?: number;
			captureStartedAt?: number;
			readyAt?: number;
			bytesWritten?: number;
			captureWidth?: number;
			captureHeight?: number;
			frameRate?: number;
			videoBitsPerSecond?: number;
			meetsFullHd?: boolean;
			sourceWidth?: number;
			sourceHeight?: number;
			outputWidth?: number;
			outputHeight?: number;
			qualityPreset?: "native" | "1080p" | "1440p" | "2160p";
			captureMode?: "editor" | "preview";
			isUpscaled?: boolean;
		},
		error?: string
	): void;
	onStopRequest(
		callback: (data: {
			requestId: string;
			options: { discard?: boolean };
		}) => void
	): void;
	sendStopResponse(
		requestId: string,
		result?: {
			success: boolean;
			filePath: string | null;
			bytesWritten: number;
			durationMs: number;
			discarded: boolean;
			wallDurationMs?: number;
			firstChunkAt?: number | null;
			chunkCount?: number;
			durationVerified?: boolean;
		},
		error?: string
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude UI
// ---------------------------------------------------------------------------

export interface PlatformClaudeUiAPI {
	onSwitchPanelRequest(
		callback: (data: { requestId: string; panel: string; tab?: string }) => void
	): void;
	sendSwitchPanelResponse(
		requestId: string,
		result?: { switched: boolean; panel: string; group: string },
		error?: string
	): void;
	removeListeners(): void;
}

export type PlatformAgentPointerAction =
	| "hidden"
	| "idle"
	| "move"
	| "hover"
	| "press"
	| "click"
	| "double-click"
	| "right-click"
	| "drag"
	| "scroll";

export interface PlatformAgentPointerVisualState {
	pointerId?: string;
	colorIndex?: number;
	visible: boolean;
	active: boolean;
	action: PlatformAgentPointerAction;
	label: string;
	x: number;
	y: number;
	pressed: boolean;
	dragging: boolean;
	button: "left" | "middle" | "right" | null;
	inputMode: "background" | "foreground" | null;
	pulseId: number;
	sequence: number;
	timestamp: number;
}

export interface PlatformClaudePointerAPI {
	onStateChange(
		callback: (state: PlatformAgentPointerVisualState) => void
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude State
// ---------------------------------------------------------------------------

export interface PlatformClaudeStateAPI {
	onSnapshotRequest(
		callback: (data: { requestId: string; request?: unknown }) => void
	): void;
	sendSnapshotResponse(
		requestId: string,
		result?: unknown,
		error?: string
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Claude Project CRUD
// ---------------------------------------------------------------------------

export interface PlatformClaudeProjectCrudAPI {
	onCreateRequest(
		callback: (data: { requestId: string; name: string }) => void
	): void;
	sendCreateResponse(
		requestId: string,
		result?: { projectId: string; name: string },
		error?: string
	): void;
	onDeleteRequest(
		callback: (data: { requestId: string; projectId: string }) => void
	): void;
	sendDeleteResponse(
		requestId: string,
		result?: { deleted: boolean; projectId: string },
		error?: string
	): void;
	onRenameRequest(
		callback: (data: {
			requestId: string;
			projectId: string;
			name: string;
		}) => void
	): void;
	sendRenameResponse(
		requestId: string,
		result?: { renamed: boolean; projectId: string; name: string },
		error?: string
	): void;
	onDuplicateRequest(
		callback: (data: { requestId: string; projectId: string }) => void
	): void;
	sendDuplicateResponse(
		requestId: string,
		result?: {
			projectId: string;
			name: string;
			sourceProjectId: string;
		},
		error?: string
	): void;
	removeListeners(): void;
}

// ---------------------------------------------------------------------------
// Composite Claude API
// ---------------------------------------------------------------------------

export interface PlatformClaudeAPI {
	media: PlatformClaudeMediaAPI;
	timeline: PlatformClaudeTimelineAPI;
	transaction: PlatformClaudeTransactionAPI;
	project: PlatformClaudeProjectAPI;
	export: PlatformClaudeExportAPI;
	diagnostics: PlatformClaudeDiagnosticsAPI;
	analyze: PlatformClaudeAnalyzeAPI;
	events: PlatformClaudeEventsAPI;
	notifications: PlatformClaudeNotificationsAPI;
	navigator: PlatformClaudeNavigatorAPI;
	screenRecordingBridge: PlatformClaudeScreenRecordingBridgeAPI;
	ui: PlatformClaudeUiAPI;
	pointer: PlatformClaudePointerAPI;
	state: PlatformClaudeStateAPI;
	projectCrud: PlatformClaudeProjectCrudAPI;
}
