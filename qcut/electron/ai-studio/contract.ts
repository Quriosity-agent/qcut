export const STUDIO_COMMAND = "ai-studio:command";
export const STUDIO_OPEN = "ai-studio:open";
export const STUDIO_STATE = "ai-studio:state";
export const STUDIO_TOOLBAR_HEIGHT = 48;
export const STUDIO_SYNC_PROJECT = "ai-studio:sync-project";
export const STUDIO_SYNC = "ai-studio:sync";
export const STUDIO_SYNC_STATE = "ai-studio:sync-state";
export const STUDIO_CANVASES = "ai-studio:canvases";
export const STUDIO_SYNC_FOLDER = "ai-studio:sync-folder";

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
	toolbarHeight: number;
	onOpen: (callback: () => void) => () => void;
	command: (action: StudioCommand) => void;
	onState: (listener: (state: StudioState) => void) => () => void;
}
