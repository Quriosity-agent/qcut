export const STUDIO_COMMAND = "ai-studio:command";
export const STUDIO_OPEN = "ai-studio:open";
export const STUDIO_STATE = "ai-studio:state";
export const STUDIO_TOOLBAR_HEIGHT = 48;
export const STUDIO_SYNC_PROJECT = "ai-studio:sync-project";
export const STUDIO_SYNC = "ai-studio:sync";
export const STUDIO_SYNC_STATE = "ai-studio:sync-state";
export const STUDIO_CANVASES = "ai-studio:canvases";
export const STUDIO_SYNC_FOLDER = "ai-studio:sync-folder";
export const STUDIO_ASSETS = "ai-studio:assets";
export const STUDIO_ASSETS_CHANGED = "ai-studio:assets-changed";
export const STUDIO_LIBRARY = "ai-studio:library";
export const STUDIO_LIBRARY_RESPONSE = "ai-studio:library:response";

/** The local project and canvas whose saved choices changed. */
export interface StudioAssetsScope {
	projectId: string;
	cloudProjectId: string;
}

/** A media item that the open project still lists in the editor. */
export interface StudioLibraryItem {
	id: string;
	path?: string;
}

export const SYNC_ACTIONS = [
	"bind",
	"status",
	"now",
	"pause",
	"resume",
	"unbind",
] as const;

export interface StudioSyncRequest {
	action: (typeof SYNC_ACTIONS)[number];
	projectId: string;
	cloudProjectId?: string;
}

export interface StudioCanvas {
	id: string;
	title: string;
}

export interface StudioSyncState {
	syncId?: string;
	projectId: string;
	cloudProjectId?: string;
	autoSync: boolean;
	status: "unbound" | "syncing" | "ready" | "paused" | "partial" | "error";
	error?: "login" | "install" | "access" | "sync" | "storage";
	title?: string;
	directory?: string;
	lastSync?: string;
	revision?: number;
	downloaded?: number;
	imported?: number;
	media?: number;
	sidecars?: number;
	issues?: number;
}

export type StudioAssetsRequest =
	| {
			action: "list";
			projectId: string;
			cloudProjectId?: string;
			nodeId?: string;
	  }
	| {
			action: "select";
			projectId: string;
			cloudProjectId: string;
			nodeId: string;
			assetId: string;
	  };

export interface StudioSubtitle {
	assetId: string;
	/** Relative to the canvas mirror folder, never an absolute path. */
	file: string;
	role: "source" | "translation" | "unknown";
	language?: string;
	/** The sidecar is present in the mirror with the expected size. */
	available: boolean;
	nodeId?: string;
	runId?: string;
}

export interface StudioAssetVersion {
	assetId: string;
	type: "image" | "video" | "audio";
	category: "generated" | "upload";
	/** ID of the media library item with these exact bytes, null without one. */
	mediaId: string | null;
	mediaName?: string;
	resultIndex?: number;
	runId?: string;
	taskId?: string;
	name?: string;
	label?: string;
	createdAt?: string;
	selected: boolean;
	subtitles: StudioSubtitle[];
}

export interface StudioAssetNode {
	nodeId: string;
	label?: string;
	/** "unavailable" keeps a stale choice visible instead of replacing it. */
	selection:
		| { state: "none" }
		| { state: "selected" | "unavailable"; assetId: string };
	versions: StudioAssetVersion[];
}

export interface StudioAssetList {
	projectId: string;
	cloudProjectId: string;
	/** False until the bound canvas has a local manifest. */
	synced: boolean;
	title?: string;
	revision?: number;
	nodes: StudioAssetNode[];
	/** Media without a node ID. It cannot hold a preference. */
	ungrouped: StudioAssetVersion[];
	unmatchedSubtitles: StudioSubtitle[];
	/** Manifest rows ignored because their metadata is malformed. */
	skipped: number;
	/** The response limit was reached. Filtering by node may show more. */
	truncated: boolean;
}

export type StudioCommand =
	| "show"
	| "hide"
	| "back"
	| "forward"
	| "reload"
	| "home"
	| "browser";

export interface StudioState {
	status: "loading" | "ready" | "failed";
	canGoBack: boolean;
	canGoForward: boolean;
}

export interface StudioContext {
	visible: boolean;
	status: StudioState["status"] | "closed";
	page: "canvas" | "login" | "home" | "other" | "hidden";
	cloudProjectId: string | null;
}

export interface AiStudioAPI {
	setSyncProject: (projectId: string | null) => void;
	sync: (request: StudioSyncRequest) => Promise<StudioSyncState>;
	onSyncState: (listener: (state: StudioSyncState) => void) => () => void;
	listCanvases: () => Promise<StudioCanvas[]>;
	openSyncFolder: (projectId: string) => Promise<void>;
	assets: (request: StudioAssetsRequest) => Promise<StudioAssetList>;
	/** Reports choices saved outside the editor, such as from the CLI. */
	onAssetsChanged: (listener: (scope: StudioAssetsScope) => void) => () => void;
	/** Answers the main process with the items of the open project. */
	onLibraryRequest: (
		callback: (request: { projectId: string }) => StudioLibraryItem[]
	) => () => void;
	toolbarHeight: number;
	onOpen: (callback: () => void) => () => void;
	command: (action: StudioCommand) => void;
	onState: (listener: (state: StudioState) => void) => () => void;
}
