import {
	app,
	shell,
	type BrowserWindow,
	type IpcMainInvokeEvent,
} from "electron";
import { join } from "node:path";
import { requestMediaImportFromRenderer } from "../claude/handlers/claude-media-renderer-handler.js";
import { getProjectsRootPath } from "../claude/utils/helpers.js";
import {
	STUDIO_CANVASES,
	STUDIO_SYNC,
	STUDIO_SYNC_FOLDER,
	STUDIO_SYNC_PROJECT,
	STUDIO_SYNC_STATE,
	type StudioSyncRequest,
} from "./contract.js";
import { prepareMirror } from "./sync-library.js";
import { createStudioSync, listCanvases } from "./sync-session.js";

export function attachStudioSync({ window }: { window: BrowserWindow }) {
	const host = window.webContents;
	const session = createStudioSync({
		root: getProjectsRootPath,
		settings: join(app.getPath("userData"), "studio-sync"),
		acknowledge: (payload) =>
			requestMediaImportFromRenderer({ payload, win: window }),
		publish: (state) => {
			if (!host.isDestroyed()) host.send(STUDIO_SYNC_STATE, state);
		},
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
	return session.sync;
}
