export const STUDIO_COMMAND = "ai-studio:command";
export const STUDIO_OPEN = "ai-studio:open";
export const STUDIO_STATE = "ai-studio:state";
export const STUDIO_TOOLBAR_HEIGHT = 48;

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
	toolbarHeight: number;
	onOpen: (callback: () => void) => () => void;
	command: (action: StudioCommand) => void;
	onState: (listener: (state: StudioState) => void) => () => void;
}
