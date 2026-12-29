import type { BrowserWindow, IpcMainInvokeEvent } from "electron";
import { ipcMain } from "electron";
import { ModelAccessError } from "../model-manager/release.js";
import {
	installPrivateFonts,
	PrivateFontOfflineError,
	privateFontPackSummary,
} from "./private-font-pack.js";
import {
	JIANYING_FONT_LAB_INSTALL_CHANNEL,
	type JianyingFontLabInstallResult,
	JIANYING_FONT_LAB_INSPECT_CHANNEL,
	JIANYING_FONT_LAB_LIST_CHANNEL,
	JIANYING_FONT_LAB_LOAD_CHANNEL,
	type JianyingFontLabInspectRequest,
	type JianyingFontLabInspectResult,
	type JianyingFontLabListRequest,
	type JianyingFontLabListResult,
	type JianyingFontLabLoadResult,
} from "./jianying-font-lab-contract.js";
import {
	buildJianyingFontCatalog,
	inspectJianyingFontBytes,
	isValidJianyingFontId,
	readVerifiedJianyingFontBytes,
	summarizeJianyingFontCatalog,
	toJianyingFontLoadResult,
	type JianyingFontCatalog,
	type JianyingFontCatalogEntry,
} from "./jianying-font-lab-catalog.js";

const MAXIMUM_INSPECTION_TEXT_LENGTH = 4096;

export interface JianyingFontLabIPCController {
	dispose: () => void;
}

export interface SetupJianyingFontLabIPCOptions {
	getMainWindow: () => BrowserWindow | null;
	buildCatalog?: () => Promise<JianyingFontCatalog>;
	installFonts?: typeof installPrivateFonts;
	readFontBytes?: ({
		entry,
	}: {
		entry: JianyingFontCatalogEntry;
	}) => Promise<Buffer>;
	inspectFontBytes?: typeof inspectJianyingFontBytes;
}

function assertTrustedMainFrame({
	event,
	mainWindow,
}: {
	event: IpcMainInvokeEvent;
	mainWindow: BrowserWindow | null;
}) {
	if (
		!mainWindow ||
		mainWindow.isDestroyed() ||
		mainWindow.webContents.isDestroyed() ||
		event.sender !== mainWindow.webContents ||
		event.senderFrame === null ||
		event.senderFrame !== mainWindow.webContents.mainFrame
	) {
		throw new Error("字体实验室拒绝了非主窗口请求");
	}
}

function parseListRequest({ request }: { request: unknown }) {
	if (request === undefined) return {} satisfies JianyingFontLabListRequest;
	if (!request || typeof request !== "object") {
		throw new Error("字体实验室列表请求无效");
	}
	const refresh = "refresh" in request ? request.refresh : undefined;
	if (refresh !== undefined && typeof refresh !== "boolean") {
		throw new Error("字体实验室 refresh 参数无效");
	}
	return refresh === undefined
		? ({} satisfies JianyingFontLabListRequest)
		: ({ refresh } satisfies JianyingFontLabListRequest);
}

function parseFontIdRequest({ request }: { request: unknown }) {
	if (!request || typeof request !== "object" || !("fontId" in request)) {
		throw new Error("字体实验室请求缺少字体 ID");
	}
	const fontId = request.fontId;
	if (typeof fontId !== "string" || !isValidJianyingFontId({ fontId })) {
		throw new Error("字体实验室字体 ID 无效");
	}
	return fontId;
}

function parseInspectRequest({ request }: { request: unknown }) {
	const fontId = parseFontIdRequest({ request });
	if (!(request && typeof request === "object" && "text" in request)) {
		throw new Error("字体实验室检查请求缺少文字");
	}
	const text = request.text;
	if (
		typeof text !== "string" ||
		text.length === 0 ||
		text.length > MAXIMUM_INSPECTION_TEXT_LENGTH
	) {
		throw new Error("字体实验室检查文字长度无效");
	}
	return { fontId, text } satisfies JianyingFontLabInspectRequest;
}

function requireCatalogEntry({
	catalog,
	fontId,
}: {
	catalog: JianyingFontCatalog;
	fontId: string;
}) {
	const entry = catalog.entries.find(
		(candidate) => candidate.fontId === fontId
	);
	if (!entry) throw new Error("本机剪映缓存中没有找到该字体");
	return entry;
}

export function setupJianyingFontLabIPC({
	getMainWindow,
	buildCatalog = () => buildJianyingFontCatalog(),
	readFontBytes = readVerifiedJianyingFontBytes,
	inspectFontBytes = inspectJianyingFontBytes,
	installFonts = installPrivateFonts,
}: SetupJianyingFontLabIPCOptions): JianyingFontLabIPCController {
	let catalogPromise: Promise<JianyingFontCatalog> | null = null;
	let installing: Promise<JianyingFontLabInstallResult> | null = null;
	const lifetime = new AbortController();
	const install = async (): Promise<JianyingFontLabInstallResult> => {
		try {
			const result = await installFonts({ signal: lifetime.signal });
			return { ok: true, ...result };
		} catch (error) {
			if (error instanceof ModelAccessError)
				return { ok: false, reason: "access" };
			const code = (error as NodeJS.ErrnoException | null)?.code;
			if (
				code === "ENOSPC" ||
				code === "EACCES" ||
				code === "EROFS" ||
				code === "EPERM"
			)
				return { ok: false, reason: "storage" };
			if (error instanceof PrivateFontOfflineError)
				return { ok: false, reason: "offline" };
			return { ok: false, reason: "verification" };
		}
	};
	const readCatalog = ({ refresh }: { refresh: boolean }) => {
		if (!catalogPromise || refresh) catalogPromise = buildCatalog();
		return catalogPromise;
	};

	ipcMain.removeHandler(JIANYING_FONT_LAB_INSTALL_CHANNEL);
	ipcMain.handle(
		JIANYING_FONT_LAB_INSTALL_CHANNEL,
		async (event, ...args: unknown[]) => {
			assertTrustedMainFrame({ event, mainWindow: getMainWindow() });
			if (args.length) throw new Error("字体安装不接受外部参数");
			installing ??= install().finally(() => {
				// A failed verification can invalidate a previously readable font.
				catalogPromise = null;
				installing = null;
			});
			return installing;
		}
	);
	ipcMain.removeHandler(JIANYING_FONT_LAB_LIST_CHANNEL);
	ipcMain.removeHandler(JIANYING_FONT_LAB_LOAD_CHANNEL);
	ipcMain.removeHandler(JIANYING_FONT_LAB_INSPECT_CHANNEL);
	ipcMain.handle(
		JIANYING_FONT_LAB_LIST_CHANNEL,
		async (event, request: unknown): Promise<JianyingFontLabListResult> => {
			assertTrustedMainFrame({ event, mainWindow: getMainWindow() });
			const { refresh = false } = parseListRequest({ request });
			const catalog = await readCatalog({ refresh });
			return {
				...summarizeJianyingFontCatalog({ catalog }),
				privatePack: await privateFontPackSummary({ entries: catalog.entries }),
			};
		}
	);
	ipcMain.handle(
		JIANYING_FONT_LAB_LOAD_CHANNEL,
		async (event, request: unknown): Promise<JianyingFontLabLoadResult> => {
			assertTrustedMainFrame({ event, mainWindow: getMainWindow() });
			const fontId = parseFontIdRequest({ request });
			const catalog = await readCatalog({ refresh: false });
			const entry = requireCatalogEntry({ catalog, fontId });
			const bytes = await readFontBytes({ entry });
			return toJianyingFontLoadResult({ entry, bytes });
		}
	);
	ipcMain.handle(
		JIANYING_FONT_LAB_INSPECT_CHANNEL,
		async (event, request: unknown): Promise<JianyingFontLabInspectResult> => {
			assertTrustedMainFrame({ event, mainWindow: getMainWindow() });
			const { fontId, text } = parseInspectRequest({ request });
			const catalog = await readCatalog({ refresh: false });
			const entry = requireCatalogEntry({ catalog, fontId });
			const bytes = await readFontBytes({ entry });
			return inspectFontBytes({ entry, bytes, text });
		}
	);

	return {
		dispose: () => {
			lifetime.abort();
			ipcMain.removeHandler(JIANYING_FONT_LAB_INSTALL_CHANNEL);
			catalogPromise = null;
			ipcMain.removeHandler(JIANYING_FONT_LAB_LIST_CHANNEL);
			ipcMain.removeHandler(JIANYING_FONT_LAB_LOAD_CHANNEL);
			ipcMain.removeHandler(JIANYING_FONT_LAB_INSPECT_CHANNEL);
		},
	};
}
