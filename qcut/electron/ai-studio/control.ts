import type { BrowserWindow } from "electron";
import {
	SYNC_ACTIONS,
	type StudioAssetList,
	type StudioAssetsRequest,
	type StudioContext,
	type StudioSyncRequest,
	type StudioSyncState,
} from "./contract.js";
import { isStudioUrl, STUDIO_HOME } from "./navigation.js";

export function isCloudProjectId(value: unknown): value is string {
	return (
		typeof value === "string" &&
		/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)
	);
}

export function isLocalProjectId(value: unknown): value is string {
	return typeof value === "string" && /^[\w-]{1,128}$/.test(value);
}

export function parseSyncRequest(value: unknown): StudioSyncRequest {
	const { action, projectId, cloudProjectId } = (value ??
		{}) as StudioSyncRequest;
	if (!SYNC_ACTIONS.includes(action))
		throw new Error("Invalid Studio sync action");
	if (!isLocalProjectId(projectId))
		throw new Error("Expected a local --project-id");
	if (
		(action === "bind" || cloudProjectId !== undefined) &&
		!isCloudProjectId(cloudProjectId)
	)
		throw new Error("Expected a --cloud-project-id UUID");
	return { action, projectId, cloudProjectId: cloudProjectId?.toLowerCase() };
}

export function canvasUrl({ cloudProjectId }: { cloudProjectId: string }) {
	if (!isCloudProjectId(cloudProjectId))
		throw new Error("Invalid cloud project ID");
	return new URL(`/projects/${cloudProjectId}/canvas`, STUDIO_HOME).href;
}

// Never return a guest URL, query, fragment or a previously hidden canvas.
export function describeStudio({
	visible,
	status,
	url,
}: Pick<StudioContext, "visible" | "status"> & { url: string }): StudioContext {
	const empty = { visible, status, cloudProjectId: null };
	if (!visible) return { ...empty, page: "hidden" };
	if (status !== "ready" || !isStudioUrl({ url }))
		return { ...empty, page: "other" };
	const path = new URL(url).pathname;
	const id = /^\/projects\/([^/]+)\/canvas\/?$/.exec(path)?.[1];
	if (isCloudProjectId(id))
		return { visible, status, page: "canvas", cloudProjectId: id };
	return {
		...empty,
		page: path === "/login" ? "login" : path === "/home" ? "home" : "other",
	};
}

interface StudioController {
	current(): StudioContext;
	open(options: { cloudProjectId?: string }): Promise<StudioContext>;
	sync(request: StudioSyncRequest): StudioSyncState;
	assets(request: StudioAssetsRequest): Promise<StudioAssetList>;
}

// BrowserWindow.getAllWindows()[0] may be a sign-in popup, not the editor.
const controllers = new WeakMap<BrowserWindow, StudioController>();

export function registerStudio({
	window,
	controller,
}: {
	window: BrowserWindow;
	controller: StudioController;
}) {
	controllers.set(window, controller);
}

export function findStudio({ windows }: { windows: BrowserWindow[] }) {
	for (const window of windows) {
		const studio = controllers.get(window);
		if (studio) return studio;
	}
	throw new Error("AI Studio requires the desktop editor");
}
