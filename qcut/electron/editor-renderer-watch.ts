/**
 * Notices when the editor window's renderer goes away, and brings it back.
 *
 * The renderer is a process of its own. When it dies (out of memory, a
 * crash, a kill) the window and its webContents stay, so a request sent to
 * it would wait for an answer that cannot come, and the window still counts
 * as open. This module records the loss with its reason and exit code,
 * fails what was waiting on the renderer, tells later requests what
 * happened until the window is back, and reloads the window so the app
 * goes on without a restart.
 *
 * Electron types are kept out so a test can drive it with a fake window.
 *
 * @module electron/editor-renderer-watch
 */

import { AsyncLocalStorage } from "node:async_hooks";

/** A crash this soon after another counts towards giving up. */
const CRASH_LOOP_WINDOW_MS = 60_000;
/** Losses within the window after which the window is left as it is. */
const CRASH_LOOP_LIMIT = 3;
/**
 * A loss this soon after another is taken to be the open page's doing: the
 * start page is loaded instead of that page. A project that needs minutes
 * to bring the renderer down is then not opened again without end, which
 * the 60 s window alone would allow.
 */
const SAME_PAGE_RETRY_WINDOW_MS = 10 * 60_000;
const RELOAD_DELAY_MS = 300;
const CRASH_MESSAGE_PREFIX = "The editor window crashed";
/** Chromium's code for a load that another navigation took over. */
const LOAD_ABORTED = -3;

export interface RendererGoneDetails {
	reason: string;
	exitCode: number;
}

/** What the watcher needs of a BrowserWindow. */
export interface WatchedWindow {
	isDestroyed: () => boolean;
	on: {
		(event: "unresponsive", listener: () => void): unknown;
		(event: "responsive", listener: () => void): unknown;
		(event: "closed", listener: () => void): unknown;
	};
	webContents: {
		isDestroyed: () => boolean;
		reload: () => void;
		on: {
			(
				event: "render-process-gone",
				listener: (event: unknown, details: RendererGoneDetails) => void
			): unknown;
			(event: "did-finish-load", listener: () => void): unknown;
			(
				event: "did-fail-load",
				listener: (
					event: unknown,
					errorCode: number,
					errorDescription: string,
					validatedURL: string,
					isMainFrame: boolean
				) => void
			): unknown;
		};
	};
}

export interface EditorRendererCrash {
	/** When the renderer went away, ISO 8601. */
	at: string;
	reason: string;
	exitCode: number;
	/**
	 * What QCut did about it: `reloading` until the window's page is back,
	 * `reloaded` once it is (by QCut or by a reload from the menu),
	 * `gave-up` after repeated crashes, `failed` when the page could not be
	 * loaded again.
	 */
	recovery: "reloading" | "reloaded" | "gave-up" | "failed";
}

export interface EditorRendererState {
	status: "ok" | "crashed" | "unresponsive";
	/** Times the renderer went away since QCut started. */
	crashCount: number;
	lastCrash?: EditorRendererCrash;
	/** Since when the window has not answered the system, ISO 8601. */
	unresponsiveSince?: string;
}

interface Watch {
	crashCount: number;
	recentCrashes: number[];
	/** When the renderer was last lost, on the watcher's clock. */
	lastLossAt?: number;
	lastCrash?: EditorRendererCrash;
	unresponsiveSince?: string;
}

/**
 * A request under way for the editor's renderer. `lost` is the crash that
 * took the renderer it was meant for.
 */
interface RendererRequest {
	doing: string;
	lost?: EditorRendererCrash;
	/** Its first message held back has been logged. */
	heldBackLogged?: boolean;
}

interface WatchOptions {
	win: WatchedWindow;
	logger: {
		error: (...args: unknown[]) => void;
		warn: (...args: unknown[]) => void;
		log: (...args: unknown[]) => void;
	};
	/**
	 * Loads the app's start page: used instead of a plain reload when the
	 * page the window was on crashed again right after being reloaded.
	 */
	loadStartPage: () => void;
	now?: () => number;
	schedule?: (run: () => void, delayMs: number) => unknown;
}

const watches = new WeakMap<object, Watch>();
/** The window most recently put under watch: the editor's main window. */
let current: object | undefined;
const goneListeners = new Set<(crash: EditorRendererCrash) => void>();
/** The request the running code belongs to, across its awaits. */
const requests = new AsyncLocalStorage<RendererRequest>();

function isUsable(crash: EditorRendererCrash | undefined): boolean {
	return !crash || crash.recovery === "reloaded";
}

function describeCrash(crash: EditorRendererCrash): string {
	return `${CRASH_MESSAGE_PREFIX} (reason: ${crash.reason}, exit code ${crash.exitCode})`;
}

/** Whether an error message is this module's report of a crashed window. */
export function isEditorWindowCrashMessage(message: string): boolean {
	return message.startsWith(CRASH_MESSAGE_PREFIX);
}

/**
 * The ways a request acts on the window's page, and what each answers when
 * it is held back: a message, an input event (a key, a click), typed text.
 * `insertText` is awaited by its callers, so it answers with a promise.
 */
const PAGE_DISPATCH: ReadonlyArray<{
	method: string;
	heldBack: () => unknown;
}> = [
	{ method: "send", heldBack: () => undefined },
	{ method: "sendInputEvent", heldBack: () => undefined },
	{ method: "insertText", heldBack: () => Promise.resolve() },
];

/**
 * A request that was failed because the renderer went away can still be
 * running here: it was waiting on a file, a probe or the pause between two
 * key presses, not on the renderer. What it does afterwards would reach
 * the page that came back, after its caller was told to read the timeline
 * and retry: the same clips added twice, or text typed into whatever has
 * the focus now. So what such a request sends, clicks or types is held
 * back, whichever handler does it.
 *
 * Held back, not thrown: the sender can be a timer or an event callback of
 * that request, where nothing would catch the error. A handler that waits
 * for the page's answer runs into its own timeout and ends there.
 */
function holdBackLostRequests({
	win,
	logger,
}: Pick<WatchOptions, "win" | "logger">): void {
	const contents = win.webContents as unknown as Record<string, unknown>;
	for (const { method, heldBack } of PAGE_DISPATCH) {
		const dispatch = contents[method];
		if (typeof dispatch !== "function") continue;
		contents[method] = (...args: unknown[]) => {
			const request = requests.getStore();
			if (!request?.lost) return dispatch.apply(contents, args);
			if (!request.heldBackLogged) {
				request.heldBackLogged = true;
				// A message is named by its channel.
				const what =
					method === "send" && typeof args[0] === "string" ? args[0] : method;
				logger.warn(
					`[EditorWindow] ${describeCrash(request.lost)} while QCut was handling ${request.doing}; what is left of that request (${what}) is not sent to the window that came back.`
				);
			}
			return heldBack();
		};
	}
}

/**
 * Starts watching `win`. Called once per window, when it is created.
 */
export function watchEditorRenderer({
	win,
	logger,
	loadStartPage,
	now = Date.now,
	schedule = setTimeout,
}: WatchOptions): void {
	const watch: Watch = { crashCount: 0, recentCrashes: [] };
	watches.set(win, watch);
	current = win;
	holdBackLostRequests({ win, logger });

	/** The page did not come back: said once, and kept as the state. */
	const recoveryFailed = (crash: EditorRendererCrash, why: unknown) => {
		crash.recovery = "failed";
		logger.error(
			"[EditorWindow] The window could not be loaded again after the renderer was lost; reload it from the View menu or restart QCut:",
			why
		);
	};

	win.webContents.on("render-process-gone", (_event, details) => {
		// A renderer that exits because its window is closing is not a loss.
		if (details.reason === "clean-exit") return;
		const at = now();
		watch.crashCount += 1;
		watch.recentCrashes = [
			...watch.recentCrashes.filter((time) => at - time < CRASH_LOOP_WINDOW_MS),
			at,
		];
		const loops = watch.recentCrashes.length;
		const soonAfterAnother =
			watch.lastLossAt !== undefined &&
			at - watch.lastLossAt < SAME_PAGE_RETRY_WINDOW_MS;
		watch.lastLossAt = at;
		const crash: EditorRendererCrash = {
			at: new Date(at).toISOString(),
			reason: details.reason,
			exitCode: details.exitCode,
			recovery: loops >= CRASH_LOOP_LIMIT ? "gave-up" : "reloading",
		};
		watch.lastCrash = crash;
		watch.unresponsiveSince = undefined;
		if (crash.recovery === "gave-up") {
			logger.error(
				`[EditorWindow] The editor's renderer process is gone again (reason: ${details.reason}, exit code ${details.exitCode}): ${loops} times within ${CRASH_LOOP_WINDOW_MS / 1000} s. Not reloading the window any more; restart QCut.`
			);
		} else {
			logger.error(
				`[EditorWindow] The editor's renderer process is gone (reason: ${details.reason}, exit code ${details.exitCode}). ${soonAfterAnother ? "Loading the start page" : "Reloading the window"}.`
			);
			schedule(() => {
				if (win.isDestroyed() || win.webContents.isDestroyed()) return;
				// Not this loss's turn any more: the page is already back (a
				// reload from the menu was quicker), or the renderer was lost
				// again and that loss has its own reload.
				if (watch.lastCrash !== crash || crash.recovery !== "reloading") {
					return;
				}
				try {
					// The page that was open comes back with a reload. If the
					// renderer was lost not long before, the start page is
					// loaded instead, so one project cannot keep the editor down.
					if (soonAfterAnother) loadStartPage();
					else win.webContents.reload();
				} catch (error) {
					recoveryFailed(crash, error);
				}
			}, RELOAD_DELAY_MS);
		}
		for (const listener of [...goneListeners]) listener(crash);
	});

	win.webContents.on("did-finish-load", () => {
		// A page finished loading, so a renderer is there again: by QCut's
		// reload, or by one from the menu after QCut gave up or failed.
		const crash = watch.lastCrash;
		if (!crash || crash.recovery === "reloaded") return;
		crash.recovery = "reloaded";
		logger.log(
			`[EditorWindow] The window is back after the renderer was lost at ${crash.at}.`
		);
	});

	win.webContents.on(
		"did-fail-load",
		(_event, errorCode, errorDescription, _url, isMainFrame) => {
			// The load that was to bring the page back did not finish, so
			// `did-finish-load` will not come. An aborted load was taken over
			// by another one, which reports for itself.
			const crash = watch.lastCrash;
			if (!isMainFrame || errorCode === LOAD_ABORTED) return;
			if (crash?.recovery !== "reloading") return;
			recoveryFailed(crash, `${errorDescription} (${errorCode})`);
		}
	);

	win.on("unresponsive", () => {
		watch.unresponsiveSince = new Date(now()).toISOString();
		logger.warn(
			"[EditorWindow] The editor window stopped responding; requests to it wait until it answers again."
		);
	});
	win.on("responsive", () => {
		if (!watch.unresponsiveSince) return;
		logger.log(
			`[EditorWindow] The editor window responds again (it had not since ${watch.unresponsiveSince}).`
		);
		watch.unresponsiveSince = undefined;
	});
	win.on("closed", () => {
		if (current === win) current = undefined;
	});
}

/** The state of `win`'s renderer, or of the editor's main window. */
export function getEditorRendererState({
	win = current,
}: {
	win?: object;
} = {}): EditorRendererState {
	const watch = win ? watches.get(win) : undefined;
	if (!watch) return { status: "ok", crashCount: 0 };
	return {
		status: isUsable(watch.lastCrash)
			? watch.unresponsiveSince
				? "unresponsive"
				: "ok"
			: "crashed",
		crashCount: watch.crashCount,
		...(watch.lastCrash ? { lastCrash: { ...watch.lastCrash } } : {}),
		...(watch.unresponsiveSince
			? { unresponsiveSince: watch.unresponsiveSince }
			: {}),
	};
}

/**
 * Why `win` cannot take a request right now, or undefined when it can: its
 * renderer is gone and the window is not back yet.
 */
export function describeUnusableEditorWindow({
	win = current,
	now = Date.now,
}: {
	win?: object;
	now?: () => number;
} = {}): string | undefined {
	const crash = win ? watches.get(win)?.lastCrash : undefined;
	if (!crash || isUsable(crash)) return;
	if (crash.recovery === "gave-up") {
		return `${describeCrash(crash)} at ${crash.at}, repeatedly, and QCut stopped reloading it. Restart QCut.`;
	}
	if (crash.recovery === "failed") {
		return `${describeCrash(crash)} at ${crash.at} and QCut could not load it again. Reload the window from the View menu, or restart QCut.`;
	}
	const seconds = Math.max(
		0,
		Math.round((now() - Date.parse(crash.at)) / 1000)
	);
	return `${describeCrash(crash)} ${seconds} s ago and QCut is reloading it. Retry in a few seconds (restart QCut if this goes on); what the editor had not saved is lost.`;
}

/**
 * What `run` does, failed at once when the editor's renderer goes away
 * while it is under way: nothing the renderer was asked can still be
 * answered. `doing` names the work in the error.
 *
 * `run` may still be going when its caller has been told so. From then on
 * nothing it sends or types reaches the window (see `holdBackLostRequests`),
 * so "read the timeline, then retry" stays true for the caller.
 */
export function failWhenEditorRendererGoes<T>({
	run,
	doing,
}: {
	run: () => Promise<T>;
	doing: string;
}): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const request: RendererRequest = { doing };
		const onGone = (crash: EditorRendererCrash) => {
			goneListeners.delete(onGone);
			request.lost = crash;
			reject(
				new Error(
					`${describeCrash(crash)} while QCut was handling ${doing}. It may be half done: ${crash.recovery === "gave-up" ? "restart QCut" : "QCut is reloading the window"}, then read the timeline before retrying.`
				)
			);
		};
		goneListeners.add(onGone);
		let work: Promise<T>;
		try {
			work = requests.run(request, run);
		} catch (error) {
			goneListeners.delete(onGone);
			reject(error);
			return;
		}
		work.then(
			(value) => {
				goneListeners.delete(onGone);
				resolve(value);
			},
			(error) => {
				goneListeners.delete(onGone);
				reject(error);
			}
		);
	});
}
