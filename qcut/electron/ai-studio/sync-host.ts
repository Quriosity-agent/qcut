import {
	app,
	shell,
	type BrowserWindow,
	type IpcMainInvokeEvent,
} from "electron";
import { join } from "node:path";
import { requestMediaImportFromRenderer } from "../claude/handlers/claude-media-renderer-handler.js";
import { requestRendererMutation } from "../claude/handlers/claude-renderer-mutation-handler.js";
import { getProjectsRootPath } from "../claude/utils/helpers.js";
import { createStudioAssets } from "./asset-library.js";
import { parseAssetsRequest } from "./asset-request.js";
import {
	STUDIO_ASSETS,
	STUDIO_ASSETS_CHANGED,
	STUDIO_CANVASES,
	STUDIO_LIBRARY,
	STUDIO_LIBRARY_RESPONSE,
	STUDIO_SYNC,
	STUDIO_SYNC_FOLDER,
	STUDIO_SYNC_PROJECT,
	STUDIO_SYNC_STATE,
	type StudioAssetsRequest,
	type StudioAssetsScope,
	type StudioSyncRequest,
} from "./contract.js";
import { prepareMirror } from "./sync-library.js";
import { createStudioSync, listCanvases } from "./sync-session.js";

const LIBRARY_TIMEOUT_MS = 5000;

export function attachStudioSync({ window }: { window: BrowserWindow }) {
	const host = window.webContents;
	const settings = join(app.getPath("userData"), "studio-sync");
	const session = createStudioSync({
		root: getProjectsRootPath,
		settings,
		acknowledge: (payload) =>
			requestMediaImportFromRenderer({ payload, win: window }),
		publish: (state) => {
			if (!host.isDestroyed()) host.send(STUDIO_SYNC_STATE, state);
		},
	});
	const assets = createStudioAssets({
		root: getProjectsRootPath,
		settings,
		binding: ({ projectId }) =>
			session.sync({ action: "status", projectId }).cloudProjectId,
		library: ({ projectId }) =>
			requestRendererMutation({
				channel: STUDIO_LIBRARY,
				payload: { projectId },
				requestIdPrefix: "studio",
				responseChannel: STUDIO_LIBRARY_RESPONSE,
				timeoutMessage: "Renderer media library check timed out.",
				timeoutMs: LIBRARY_TIMEOUT_MS,
				win: window,
			}),
	});
	const check = (event: IpcMainInvokeEvent) => {
		if (event.senderFrame !== host.mainFrame)
			throw new Error("Expected the QCut editor");
	};
	host.ipc.on(STUDIO_SYNC_PROJECT, (event, projectId: string | null) => {
		if (event.senderFrame === host.mainFrame) session.select(projectId);
	});
	host.ipc.handle(STUDIO_SYNC, (event, request: StudioSyncRequest) => {
		check(event);
		return session.sync(request);
	});
	host.ipc.handle(STUDIO_ASSETS, (event, request: unknown) => {
		check(event);
		return assets(parseAssetsRequest(request));
	});
	host.ipc.handle(STUDIO_CANVASES, (event) => {
		check(event);
		return listCanvases();
	});
	host.ipc.handle(STUDIO_SYNC_FOLDER, async (event, projectId: string) => {
		check(event);
		const { cloudProjectId } = session.sync({ action: "status", projectId });
		if (!cloudProjectId) throw new Error("No bound canvas");
		const { directory } = await prepareMirror({
			root: getProjectsRootPath(),
			projectId,
			cloudProjectId,
		});
		if (await shell.openPath(directory))
			throw new Error("Cannot open Studio folder");
	});
	const stop = () => session.select(null);
	host.on("did-start-navigation", (event) => {
		if (event.isMainFrame && !event.isSameDocument) stop();
	});
	host.on("render-process-gone", stop);
	window.once("closed", stop);
	// Used outside the editor. Its own choices use the IPC handler above and
	// update the open dialog from the response, so they need no event.
	async function externalAssets(request: StudioAssetsRequest) {
		const list = await assets(request);
		if (request.action === "select" && !host.isDestroyed()) {
			const { projectId, cloudProjectId } = list;
			const scope: StudioAssetsScope = { projectId, cloudProjectId };
			host.send(STUDIO_ASSETS_CHANGED, scope);
		}
		return list;
	}
	return { sync: session.sync, assets: externalAssets };
}
