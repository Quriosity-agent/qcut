import { type BrowserWindow, WebContentsView, shell } from "electron";
import { canvasUrl, describeStudio, registerStudio } from "./control.js";
import {
	STUDIO_COMMAND,
	STUDIO_OPEN,
	STUDIO_STATE,
	STUDIO_TOOLBAR_HEIGHT,
	type StudioCommand,
	type StudioState,
} from "./contract.js";
import { STUDIO_HOME, isLoginUrl, isStudioUrl } from "./navigation.js";
import { attachStudioSync } from "./sync-host.js";

const preferences = {
	partition: "persist:qcut-ai-studio",
	sandbox: true,
	contextIsolation: true,
	nodeIntegration: false,
	webSecurity: true,
	webviewTag: false,
};

function loadStudioPage({
	contents,
	url = STUDIO_HOME,
}: {
	contents: Electron.WebContents;
	url?: string;
}) {
	// did-fail-load handles errors and distinguishes superseded navigations.
	void contents.loadURL(url).catch(() => {});
}

// The utility bridge allows 25s, including up to 8s to show the host view.
async function openCanvas({
	contents,
	url,
	onTimeout,
}: {
	contents: Electron.WebContents;
	url: string;
	onTimeout: () => void;
}) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			reject(new Error("AI Studio canvas load timed out"));
			if (contents.isDestroyed()) return;
			// stop() may emit did-stop-loading with a committed but unusable URL.
			onTimeout();
			contents.stop();
		}, 15_000);
	});
	try {
		await Promise.race([contents.loadURL(url), timeout]);
	} finally {
		clearTimeout(timer);
	}
}

function createStudioView() {
	// This is a separate session without the editor preload or its protocol handlers.
	const view = new WebContentsView({ webPreferences: preferences });
	const contents = view.webContents;
	view.setBackgroundColor("#0b0b0b");
	const permissions = new Set(["clipboard-sanitized-write", "fullscreen"]);
	contents.session.setPermissionCheckHandler(
		(_wc, permission, origin) =>
			isStudioUrl({ url: origin }) && permissions.has(permission)
	);
	contents.session.setPermissionRequestHandler(
		(wc, permission, respond, details) =>
			respond(
				wc === contents &&
					details.isMainFrame &&
					isStudioUrl({ url: details.requestingUrl }) &&
					permissions.has(permission)
			)
	);
	contents.on("will-navigate", (event) => {
		if (!isStudioUrl(event)) event.preventDefault();
	});
	contents.on("will-redirect", (event) => {
		if (event.isMainFrame && !isStudioUrl(event)) event.preventDefault();
	});
	contents.setWindowOpenHandler(({ url }) => {
		if (isStudioUrl({ url })) {
			loadStudioPage({ contents, url });
			return { action: "deny" };
		}
		if (!isLoginUrl({ url })) return { action: "deny" };
		return {
			action: "allow",
			overrideBrowserWindowOptions: { webPreferences: preferences },
		};
	});
	contents.on("did-create-window", (popup) => {
		popup.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
		popup.webContents.on("will-navigate", (event) => {
			if (!isLoginUrl(event)) event.preventDefault();
		});
		popup.webContents.on("will-redirect", (event) => {
			if (event.isMainFrame && !isLoginUrl(event)) event.preventDefault();
		});
	});
	return view;
}

export function attachAiStudio({ window }: { window: BrowserWindow }) {
	const host = window.webContents;
	let view: WebContentsView | undefined;
	let visible = false;
	let status: StudioState["status"] = "loading";
	let opening = false;
	let studioShown: (() => void) | undefined;

	function layout() {
		if (!visible || !view || window.isDestroyed()) return;
		const { width, height } = window.getContentBounds();
		const y = Math.ceil(STUDIO_TOOLBAR_HEIGHT * host.getZoomFactor());
		view.setBounds({ x: 0, y, width, height: Math.max(0, height - y) });
	}

	function publish() {
		if (!visible || !view || host.isDestroyed()) return;
		const history = view.webContents.navigationHistory;
		view.setVisible(status !== "failed");
		host.send(STUDIO_STATE, {
			status,
			canGoBack: history.canGoBack(),
			canGoForward: history.canGoForward(),
		} satisfies StudioState);
	}

	function start() {
		const next = createStudioView();
		const contents = next.webContents;
		view = next;
		status = "loading";
		window.contentView.addChildView(next);
		const update = (value: StudioState["status"]) => {
			if (view !== next) return;
			status = value;
			publish();
		};
		contents.on("did-start-navigation", (event) => {
			// will-navigate cancels off-origin requests after this event.
			if (event.isMainFrame && !event.isSameDocument && isStudioUrl(event))
				update("loading");
		});
		contents.on("did-navigate-in-page", publish);
		contents.on("did-finish-load", () => {
			if (status !== "failed") update("ready");
		});
		contents.on("did-fail-load", (_event, code, _description, _url, main) => {
			// ERR_ABORTED is normal when navigation is superseded or starts a download.
			if (main && code !== -3) update("failed");
		});
		contents.on("did-stop-loading", () => {
			// An aborted redirect or download can leave the prior page in place.
			if (
				view !== next ||
				status !== "loading" ||
				contents.isLoadingMainFrame()
			)
				return;
			update(isStudioUrl({ url: contents.getURL() }) ? "ready" : "failed");
		});
		contents.on("render-process-gone", () => update("failed"));
		loadStudioPage({ contents });
	}

	function show() {
		visible = true;
		if (!view) start();
		view?.webContents.setAudioMuted(false);
		layout();
		publish();
		studioShown?.();
	}

	function dispose() {
		const previous = view;
		view = undefined;
		visible = false;
		if (!previous) return;
		if (!window.isDestroyed()) window.contentView.removeChildView(previous);
		if (!previous.webContents.isDestroyed()) previous.webContents.close();
	}

	function current() {
		return describeStudio({
			visible,
			status: view ? status : "closed",
			url: view?.webContents.getURL() ?? "",
		});
	}

	registerStudio({
		window,
		controller: {
			current,
			sync: attachStudioSync({ window }),
			async open({ cloudProjectId }) {
				const url = cloudProjectId ? canvasUrl({ cloudProjectId }) : undefined;
				if (opening)
					throw new Error("Another Studio navigation is in progress");
				opening = true;
				try {
					if (!visible) {
						await new Promise<void>((resolve, reject) => {
							const timeout = setTimeout(
								() => reject(new Error("AI Studio did not open")),
								8000
							);
							studioShown = () => {
								clearTimeout(timeout);
								resolve();
							};
							host.send(STUDIO_OPEN);
						});
					}
					if (!visible || !view) throw new Error("AI Studio did not open");
					if (url && current().cloudProjectId !== cloudProjectId) {
						const contents = view.webContents;
						await openCanvas({
							contents,
							url,
							onTimeout: () => {
								if (view?.webContents !== contents) return;
								status = "failed";
								publish();
							},
						});
					}
					return current();
				} finally {
					opening = false;
					studioShown = undefined;
				}
			},
		},
	});

	// Scope messages to this window's main frame. The guest never sees this IPC.
	host.ipc.on(STUDIO_COMMAND, (event, action: StudioCommand) => {
		if (event.senderFrame !== host.mainFrame) return;
		if (action === "show") return show();
		if (!view || !visible) return;
		const contents = view.webContents;
		const history = contents.navigationHistory;
		switch (action) {
			case "hide":
				// Preserve unsent prompts and canvas position across project switches.
				visible = false;
				contents.setAudioMuted(true);
				view.setVisible(false);
				host.focus();
				break;
			case "back":
				if (history.canGoBack()) history.goBack();
				break;
			case "forward":
				if (history.canGoForward()) history.goForward();
				break;
			case "reload":
			case "home":
				if (status === "failed") {
					dispose();
					show();
				} else if (action === "home") {
					loadStudioPage({ contents });
				} else {
					contents.reload();
				}
				break;
			case "browser":
				void shell.openExternal(STUDIO_HOME);
				break;
		}
	});
	window.on("resize", layout);
	host.on("zoom-changed", layout);
	host.on("did-start-navigation", (event) => {
		if (event.isMainFrame && !event.isSameDocument) dispose();
	});
	host.on("render-process-gone", dispose);
	window.once("closed", dispose);
}
