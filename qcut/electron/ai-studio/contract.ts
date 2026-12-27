export const STUDIO_COMMAND = "ai-studio:command";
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

export interface AiStudioAPI {
	toolbarHeight: number;
	command: (action: StudioCommand) => void;
	onState: (listener: (state: StudioState) => void) => () => void;
}
