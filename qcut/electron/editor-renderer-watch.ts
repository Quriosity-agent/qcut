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

/** A crash this soon after another counts towards giving up. */
const CRASH_LOOP_WINDOW_MS = 60_000;
/** Losses within the window after which the window is left as it is. */
const CRASH_LOOP_LIMIT = 3;
const RELOAD_DELAY_MS = 300;
const CRASH_MESSAGE_PREFIX = "The editor window crashed";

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
	 * `reloaded` once it is, `gave-up` after repeated crashes.
	 */
	recovery: "reloading" | "reloaded" | "gave-up";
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
	lastCrash?: EditorRendererCrash;
	unresponsiveSince?: string;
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
				`[EditorWindow] The editor's renderer process is gone (reason: ${details.reason}, exit code ${details.exitCode}). ${loops > 1 ? "Loading the start page" : "Reloading the window"}.`
			);
			schedule(() => {
				if (win.isDestroyed() || win.webContents.isDestroyed()) return;
				try {
					// The page that was open comes back with a reload. If that
					// page crashed straight away again, the start page is loaded
					// instead, so one project cannot keep the editor down.
					if (loops > 1) loadStartPage();
					else win.webContents.reload();
				} catch (error) {
					logger.error("[EditorWindow] Reloading the window failed:", error);
				}
			}, RELOAD_DELAY_MS);
		}
		for (const listener of [...goneListeners]) listener(crash);
	});

	win.webContents.on("did-finish-load", () => {
		const crash = watch.lastCrash;
		if (crash?.recovery !== "reloading") return;
		crash.recovery = "reloaded";
		logger.log(
			`[EditorWindow] The window is back after the renderer was lost at ${crash.at}.`
		);
	});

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
	const seconds = Math.max(
		0,
		Math.round((now() - Date.parse(crash.at)) / 1000)
	);
	return `${describeCrash(crash)} ${seconds} s ago and QCut is reloading it. Retry in a few seconds (restart QCut if this goes on); what the editor had not saved is lost.`;
}

/**
 * `work`, failed at once when the editor's renderer goes away while it is
 * under way: nothing the renderer was asked can still be answered. `doing`
 * names the work in the error.
 */
export function failWhenEditorRendererGoes<T>({
	work,
	doing,
}: {
	work: Promise<T>;
	doing: string;
}): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const onGone = (crash: EditorRendererCrash) => {
			goneListeners.delete(onGone);
			reject(
				new Error(
					`${describeCrash(crash)} while QCut was handling ${doing}. It may be half done: ${crash.recovery === "gave-up" ? "restart QCut" : "QCut is reloading the window"}, then read the timeline before retrying.`
				)
			);
		};
		goneListeners.add(onGone);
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
