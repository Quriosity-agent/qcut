/**
 * 2026-12-13: the editor's renderer ran out of memory during a CLI command.
 * The main process logged nothing, `editor health` kept answering
 * `status: ok` with `hasWindow: true`, and every later editor command only
 * timed out. The loss is now recorded, reported, and the window reloaded.
 */
import { EventEmitter } from "node:events";
import type * as http from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WatchedWindow } from "../editor-renderer-watch.js";

const electron = vi.hoisted(() => ({ windows: [] as unknown[] }));

vi.mock("electron", () => ({
	app: { getPath: vi.fn(() => "/mock"), getVersion: vi.fn(() => "0.0.1") },
	ipcMain: { handle: vi.fn(), on: vi.fn(), once: vi.fn() },
	BrowserWindow: { getAllWindows: () => electron.windows },
}));

/** A window whose renderer the test can take away and bring back. */
function fakeWindow() {
	const windowEvents = new EventEmitter();
	const contentsEvents = new EventEmitter();
	let crashed = false;
	// What reaches the page: the watcher puts its own check in front of it.
	const sent = vi.fn();
	const typed = vi.fn();
	const win = {
		isDestroyed: () => false,
		on: (event: string, listener: () => void) =>
			windowEvents.on(event, listener),
		webContents: {
			isDestroyed: () => false,
			isCrashed: () => crashed,
			isLoading: () => false,
			send: sent as (channel: string, ...args: unknown[]) => void,
			sendInputEvent: typed as (event: unknown) => void,
			insertText: vi.fn(async (text: string) => {
				typed(text);
			}),
			executeJavaScript: vi.fn(async () => true),
			once: (event: string, listener: () => void) =>
				contentsEvents.once(event, listener),
			on: (event: string, listener: (...args: unknown[]) => void) =>
				contentsEvents.on(event, listener),
			reload: vi.fn(),
		},
	};
	return {
		win: win as unknown as WatchedWindow,
		reload: win.webContents.reload,
		sent,
		typed,
		/** A new renderer process is there; its page has not loaded yet. */
		revive: () => {
			crashed = false;
		},
		/** The page that was to come back did not load. */
		failLoad: ({
			errorCode = -105,
			description = "ERR_NAME_NOT_RESOLVED",
			isMainFrame = true,
		}: {
			errorCode?: number;
			description?: string;
			isMainFrame?: boolean;
		} = {}) => {
			crashed = false;
			contentsEvents.emit(
				"did-fail-load",
				{},
				errorCode,
				description,
				"app://./index.html",
				isMainFrame
			);
		},
		/** The renderer process dies. */
		lose: (details = { reason: "oom", exitCode: 5 }) => {
			crashed = true;
			contentsEvents.emit("render-process-gone", {}, details);
		},
		/** The reloaded page has finished loading. */
		finishLoad: () => {
			crashed = false;
			contentsEvents.emit("did-start-loading");
			contentsEvents.emit("did-finish-load");
		},
		emit: (event: "unresponsive" | "responsive" | "closed") =>
			windowEvents.emit(event),
	};
}

/** The window's page as handlers reach it. */
function pageOf(win: WatchedWindow) {
	return win.webContents as unknown as {
		send: (channel: string, ...args: unknown[]) => void;
		sendInputEvent: (event: unknown) => void;
		insertText: (text: string) => Promise<void>;
	};
}

async function setup() {
	vi.resetModules();
	const watch = await import("../editor-renderer-watch.js");
	const logger = { error: vi.fn(), warn: vi.fn(), log: vi.fn() };
	const scheduled: Array<() => void> = [];
	const clock = { now: Date.parse("2026-12-13T12:08:38.000Z") };
	const loadStartPage = vi.fn();
	const watched = fakeWindow();
	watch.watchEditorRenderer({
		win: watched.win,
		logger,
		loadStartPage,
		now: () => clock.now,
		schedule: (run) => scheduled.push(run),
	});
	return {
		watch,
		logger,
		clock,
		loadStartPage,
		...watched,
		/** Runs what the watcher scheduled (the reload). */
		runScheduled: () => {
			for (const run of scheduled.splice(0)) run();
		},
	};
}

describe("the editor window's renderer", () => {
	beforeEach(() => {
		electron.windows = [];
	});

	it("is ok while nothing has happened", async () => {
		const { watch } = await setup();
		expect(watch.getEditorRendererState()).toEqual({
			status: "ok",
			crashCount: 0,
		});
		expect(watch.describeUnusableEditorWindow()).toBeUndefined();
	});

	it("logs a lost renderer with its reason and exit code, and reloads the window", async () => {
		const context = await setup();
		context.lose();
		expect(context.logger.error).toHaveBeenCalledWith(
			"[EditorWindow] The editor's renderer process is gone (reason: oom, exit code 5). Reloading the window."
		);
		expect(context.watch.getEditorRendererState()).toEqual({
			status: "crashed",
			crashCount: 1,
			lastCrash: {
				at: "2026-12-13T12:08:38.000Z",
				reason: "oom",
				exitCode: 5,
				recovery: "reloading",
			},
		});
		expect(context.reload).not.toHaveBeenCalled();
		context.runScheduled();
		expect(context.reload).toHaveBeenCalledOnce();
		expect(context.loadStartPage).not.toHaveBeenCalled();

		context.finishLoad();
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "ok",
			crashCount: 1,
			lastCrash: { reason: "oom", exitCode: 5, recovery: "reloaded" },
		});
		expect(context.watch.describeUnusableEditorWindow()).toBeUndefined();
	});

	it("tells later requests the window crashed until it is back", async () => {
		const context = await setup();
		context.lose({ reason: "crashed", exitCode: 5 });
		context.clock.now += 2000;
		expect(
			context.watch.describeUnusableEditorWindow({
				now: () => context.clock.now,
			})
		).toBe(
			"The editor window crashed (reason: crashed, exit code 5) 2 s ago and QCut is reloading it. Retry in a few seconds (restart QCut if this goes on); what the editor had not saved is lost."
		);
		context.runScheduled();
		context.finishLoad();
		expect(context.watch.describeUnusableEditorWindow()).toBeUndefined();
	});

	it("fails a request that is waiting on the renderer the moment it is lost", async () => {
		const context = await setup();
		const waiting = context.watch.failWhenEditorRendererGoes({
			// The renderer would have answered this; now nothing will.
			run: () => new Promise<never>(() => {}),
			doing: "batch-update-elements",
		});
		context.lose();
		await expect(waiting).rejects.toThrow(
			"The editor window crashed (reason: oom, exit code 5) while QCut was handling batch-update-elements. It may be half done: QCut is reloading the window, then read the timeline before retrying."
		);
		expect(
			context.watch.isEditorWindowCrashMessage(
				await waiting.catch((error: Error) => error.message)
			)
		).toBe(true);
	});

	it("leaves requests alone that finish or fail on their own", async () => {
		const context = await setup();
		await expect(
			context.watch.failWhenEditorRendererGoes({
				run: async () => "done",
				doing: "get-timeline",
			})
		).resolves.toBe("done");
		await expect(
			context.watch.failWhenEditorRendererGoes({
				run: async () => {
					throw new Error("Element not found: e1");
				},
				doing: "batch-update-elements",
			})
		).rejects.toThrow("Element not found: e1");
		// One that throws before it waits on anything fails the same way.
		await expect(
			context.watch.failWhenEditorRendererGoes({
				run: () => {
					throw new Error("elements must be an array");
				},
				doing: "batch-add-elements",
			})
		).rejects.toThrow("elements must be an array");
		// A later loss does not touch what already settled.
		context.lose();
	});

	/**
	 * A batch add was waiting on media probes when the renderer died. Its
	 * caller was told to read the timeline and retry; the old request then
	 * went on and added its clips to the reloaded page as well.
	 */
	it("keeps a request it failed from reaching the window that comes back", async () => {
		const context = await setup();
		const { send } = pageOf(context.win);
		let probesDone: () => void = () => {};
		const probes = new Promise<void>((resolve) => {
			probesDone = resolve;
		});
		let wentOn = false;
		const request = context.watch.failWhenEditorRendererGoes({
			run: async () => {
				send("claude:timeline:request", { requestId: "r1" });
				await probes;
				// What is left of the request, after its caller has moved on.
				send("claude:timeline:batchAddElements", { requestId: "r2" });
				send("claude:timeline:batchAddElements", { requestId: "r2b" });
				wentOn = true;
			},
			doing: "batch-add-elements",
		});
		expect(context.sent).toHaveBeenCalledTimes(1);

		context.lose();
		await expect(request).rejects.toThrow("read the timeline before retrying");
		context.runScheduled();
		context.finishLoad();
		expect(context.watch.getEditorRendererState().status).toBe("ok");

		probesDone();
		await vi.waitFor(() => expect(wentOn).toBe(true));
		// Neither message reached the page, and nothing was thrown at a
		// sender that may have nobody to catch it. Said once.
		expect(context.sent).toHaveBeenCalledTimes(1);
		expect(context.logger.warn).toHaveBeenCalledTimes(1);
		expect(context.logger.warn).toHaveBeenCalledWith(
			"[EditorWindow] The editor window crashed (reason: oom, exit code 5) while QCut was handling batch-add-elements; what is left of that request (claude:timeline:batchAddElements) is not sent to the window that came back."
		);

		// The retry, and anything sent outside a request, goes through.
		await context.watch.failWhenEditorRendererGoes({
			run: async () => {
				send("claude:timeline:batchAddElements", { requestId: "r3" });
			},
			doing: "batch-add-elements",
		});
		send("claude:ui:toast", { text: "ok" });
		expect(context.sent.mock.calls.map(([channel]) => channel)).toEqual([
			"claude:timeline:request",
			"claude:timeline:batchAddElements",
			"claude:ui:toast",
		]);
	});

	it("does not count a renderer that exits because its window closes", async () => {
		const context = await setup();
		context.lose({ reason: "clean-exit", exitCode: 0 });
		expect(context.watch.getEditorRendererState()).toEqual({
			status: "ok",
			crashCount: 0,
		});
		expect(context.logger.error).not.toHaveBeenCalled();
		context.runScheduled();
		expect(context.reload).not.toHaveBeenCalled();
	});

	it("loads the start page when the reloaded page crashes again, then stops", async () => {
		const context = await setup();
		context.lose();
		context.runScheduled();
		context.finishLoad();

		// The page that came back takes the renderer down again.
		context.clock.now += 5000;
		context.lose();
		expect(context.logger.error).toHaveBeenLastCalledWith(
			"[EditorWindow] The editor's renderer process is gone (reason: oom, exit code 5). Loading the start page."
		);
		context.runScheduled();
		expect(context.reload).toHaveBeenCalledOnce();
		expect(context.loadStartPage).toHaveBeenCalledOnce();
		context.finishLoad();

		context.clock.now += 5000;
		context.lose();
		context.runScheduled();
		expect(context.reload).toHaveBeenCalledOnce();
		expect(context.loadStartPage).toHaveBeenCalledOnce();
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "crashed",
			crashCount: 3,
			lastCrash: { recovery: "gave-up" },
		});
		expect(context.watch.describeUnusableEditorWindow()).toContain(
			"repeatedly, and QCut stopped reloading it. Restart QCut."
		);
		expect(context.logger.error).toHaveBeenLastCalledWith(
			"[EditorWindow] The editor's renderer process is gone again (reason: oom, exit code 5): 3 times within 60 s. Not reloading the window any more; restart QCut."
		);
	});

	/**
	 * Typing waits between characters. A request that was typing when the
	 * renderer died would go on typing into whatever has the focus in the
	 * window that came back.
	 */
	it("stops a request it failed from typing into the window that comes back", async () => {
		const context = await setup();
		const page = pageOf(context.win);
		let nextCharacter: () => void = () => {};
		const pause = new Promise<void>((resolve) => {
			nextCharacter = resolve;
		});
		let finished = false;
		const typing = context.watch.failWhenEditorRendererGoes({
			run: async () => {
				await page.insertText("a");
				page.sendInputEvent({ type: "keyDown", keyCode: "Tab" });
				await pause;
				await page.insertText("b");
				page.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
				finished = true;
			},
			doing: "pointer:type",
		});
		await vi.waitFor(() => expect(context.typed).toHaveBeenCalledTimes(2));

		context.lose();
		await expect(typing).rejects.toThrow(
			"while QCut was handling pointer:type"
		);
		context.runScheduled();
		context.finishLoad();

		nextCharacter();
		// The request ran to its end; nothing of it reached the page.
		await vi.waitFor(() => expect(finished).toBe(true));
		expect(context.typed).toHaveBeenCalledTimes(2);
		expect(context.logger.warn).toHaveBeenCalledWith(
			"[EditorWindow] The editor window crashed (reason: oom, exit code 5) while QCut was handling pointer:type; what is left of that request (insertText) is not sent to the window that came back."
		);
		// Typing by a request of its own time goes through.
		await context.watch.failWhenEditorRendererGoes({
			run: () => page.insertText("c"),
			doing: "pointer:type",
		});
		expect(context.typed).toHaveBeenLastCalledWith("c");
	});

	/** A project that takes a few minutes to exhaust the renderer each time. */
	it("stops reopening a page that keeps losing the renderer minutes apart", async () => {
		const context = await setup();
		context.lose();
		context.runScheduled();
		context.finishLoad();
		expect(context.reload).toHaveBeenCalledOnce();

		// Past the 60 s that count towards giving up, but not long after.
		for (const _round of [1, 2]) {
			context.clock.now += 3 * 60_000;
			context.lose();
			expect(context.logger.error).toHaveBeenLastCalledWith(
				"[EditorWindow] The editor's renderer process is gone (reason: oom, exit code 5). Loading the start page."
			);
			context.runScheduled();
			context.finishLoad();
		}
		expect(context.reload).toHaveBeenCalledOnce();
		expect(context.loadStartPage).toHaveBeenCalledTimes(2);
		// Each time the window came back and took commands again.
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "ok",
			crashCount: 3,
			lastCrash: { recovery: "reloaded" },
		});
	});

	it("takes commands again after a reload from the menu, once it had given up", async () => {
		const context = await setup();
		for (const _loss of [1, 2, 3]) {
			context.lose();
			context.runScheduled();
			context.clock.now += 1000;
		}
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "crashed",
			lastCrash: { recovery: "gave-up" },
		});

		// The user reloads the window; the page loads.
		context.finishLoad();
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "ok",
			crashCount: 3,
			lastCrash: { recovery: "reloaded" },
		});
		expect(context.watch.describeUnusableEditorWindow()).toBeUndefined();
	});

	it("leaves a page alone that was already reloaded when its own reload comes due", async () => {
		const context = await setup();
		context.lose();
		// Reload from the menu, quicker than the watcher's timer.
		context.finishLoad();
		context.runScheduled();
		expect(context.reload).not.toHaveBeenCalled();
		expect(context.loadStartPage).not.toHaveBeenCalled();
		expect(context.watch.getEditorRendererState().status).toBe("ok");
	});

	it("lets only the latest loss reload the window", async () => {
		const context = await setup();
		context.lose();
		context.clock.now += 100;
		// Lost again before the first reload ran.
		context.lose();
		context.runScheduled();
		expect(context.reload).not.toHaveBeenCalled();
		expect(context.loadStartPage).toHaveBeenCalledOnce();
	});

	it("says so when the window cannot be loaded again", async () => {
		const context = await setup();
		context.lose();
		context.runScheduled();
		// A frame inside the page, and a load another one took over, are
		// not the page failing to come back.
		context.failLoad({ isMainFrame: false });
		context.failLoad({ errorCode: -3, description: "ERR_ABORTED" });
		expect(context.watch.getEditorRendererState()).toMatchObject({
			lastCrash: { recovery: "reloading" },
		});

		context.failLoad();
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "crashed",
			lastCrash: { recovery: "failed" },
		});
		expect(context.logger.error).toHaveBeenLastCalledWith(
			"[EditorWindow] The window could not be loaded again after the renderer was lost; reload it from the View menu or restart QCut:",
			"ERR_NAME_NOT_RESOLVED (-105)"
		);
		expect(context.watch.describeUnusableEditorWindow()).toBe(
			"The editor window crashed (reason: oom, exit code 5) at 2026-12-13T12:08:38.000Z and QCut could not load it again. Reload the window from the View menu, or restart QCut."
		);
		// A reload from the menu that loads brings it back.
		context.finishLoad();
		expect(context.watch.getEditorRendererState().status).toBe("ok");
	});

	it("records a reload that throws as a window that did not come back", async () => {
		const context = await setup();
		vi.mocked(context.reload).mockImplementation(() => {
			throw new Error("Object has been destroyed");
		});
		context.lose();
		context.runScheduled();
		expect(context.watch.getEditorRendererState()).toMatchObject({
			status: "crashed",
			lastCrash: { recovery: "failed" },
		});
	});

	it("reloads again after a crash long after the last one", async () => {
		const context = await setup();
		context.lose();
		context.runScheduled();
		context.finishLoad();
		context.clock.now += 10 * 60_000;
		context.lose();
		context.runScheduled();
		expect(context.reload).toHaveBeenCalledTimes(2);
		expect(context.loadStartPage).not.toHaveBeenCalled();
	});

	it("reports a window that stops responding, and when it answers again", async () => {
		const context = await setup();
		context.emit("unresponsive");
		expect(context.watch.getEditorRendererState()).toEqual({
			status: "unresponsive",
			crashCount: 0,
			unresponsiveSince: "2026-12-13T12:08:38.000Z",
		});
		expect(context.logger.warn).toHaveBeenCalledOnce();
		// Slow is not gone: requests are not failed for it.
		expect(context.watch.describeUnusableEditorWindow()).toBeUndefined();
		context.emit("responsive");
		expect(context.watch.getEditorRendererState().status).toBe("ok");
	});
});

describe("editor commands and a crashed window", () => {
	beforeEach(() => {
		electron.windows = [];
	});

	it("fail at once from ensureMainWindow, and run again once the window is back", async () => {
		const context = await setup();
		const { ensureMainWindow, getMainWindowState } = await import(
			"../main-window-recovery.js"
		);
		electron.windows = [context.win];
		expect(await ensureMainWindow()).toBe(context.win);

		context.lose();
		await expect(ensureMainWindow()).rejects.toThrow(
			/^The editor window crashed \(reason: oom, exit code 5\) \d+ s ago and QCut is reloading it\./
		);
		expect(getMainWindowState()).toMatchObject({
			hasWindow: true,
			count: 1,
			renderer: { status: "crashed", crashCount: 1 },
		});

		context.runScheduled();
		context.finishLoad();
		expect(await ensureMainWindow()).toBe(context.win);
		expect(getMainWindowState().renderer).toMatchObject({
			status: "ok",
			lastCrash: { recovery: "reloaded" },
		});
	});

	it("are refused by the window check while the renderer is gone", async () => {
		const context = await setup();
		const { assertRendererWindowReady } = await import(
			"../claude/utils/renderer-ipc-guard.js"
		);
		const win = context.win as unknown as Parameters<
			typeof assertRendererWindowReady
		>[0]["win"];
		expect(() =>
			assertRendererWindowReady({ win, action: "timeline request" })
		).not.toThrow();
		context.lose();
		expect(() =>
			assertRendererWindowReady({ win, action: "timeline request" })
		).toThrow(/^The editor window crashed \(reason: oom, exit code 5\)/);

		// A new renderer process is there, but its page is still loading: a
		// request would wait out its timeout, so it is refused the same way.
		context.runScheduled();
		context.revive();
		expect(() =>
			assertRendererWindowReady({ win, action: "timeline request" })
		).toThrow(/QCut is reloading it\. Retry in a few seconds/);
		context.finishLoad();
		expect(() =>
			assertRendererWindowReady({ win, action: "timeline request" })
		).not.toThrow();
	});

	it("keep the crash as the reason when the open project cannot be confirmed", async () => {
		const { assertProjectIsOpen } = await import(
			"../claude/http/claude-http-project-scope.js"
		);
		const crashed =
			"The editor window crashed (reason: oom, exit code 5) 1 s ago and QCut is reloading it.";
		await expect(
			assertProjectIsOpen({
				accessor: {
					requestStateSnapshot: async () => {
						throw new Error(crashed);
					},
				},
				projectId: "p1",
			})
		).rejects.toMatchObject({ status: 503, message: crashed });
		await expect(
			assertProjectIsOpen({
				accessor: {
					requestStateSnapshot: async () => {
						throw new Error("Renderer timed out");
					},
				},
				projectId: "p1",
			})
		).rejects.toMatchObject({
			status: 503,
			message:
				"No active editor project could be confirmed. Try again after QCut finishes loading.",
		});
	});
});

describe("editor health", () => {
	async function health(window: unknown): Promise<Record<string, unknown>> {
		const { createRouter } = await import("../claude/utils/http-router.js");
		const { registerMetaRoutes } = await import(
			"../claude/http/claude-http-meta-routes.js"
		);
		const router = createRouter();
		registerMetaRoutes({
			router,
			getAppVersion: () => "2026.12.13",
			getWindowState: async () => window as never,
		});
		const req = new EventEmitter() as http.IncomingMessage;
		req.method = "GET";
		req.url = "/api/claude/health";
		req.headers = {};
		process.nextTick(() => req.emit("end"));
		let body = "";
		const res = {
			headersSent: false,
			writableEnded: false,
			writeHead() {
				res.headersSent = true;
			},
			end(text?: string) {
				body = text ?? "";
				res.writableEnded = true;
			},
		};
		await router.handle(req, res as unknown as http.ServerResponse);
		return JSON.parse(body).data;
	}

	it("says the editor window crashed instead of ok", async () => {
		const context = await setup();
		const { getMainWindowState } = await import("../main-window-recovery.js");
		electron.windows = [context.win];
		expect(await health(getMainWindowState())).toMatchObject({
			status: "ok",
			window: { hasWindow: true, renderer: { status: "ok", crashCount: 0 } },
		});

		context.lose();
		const crashed = await health(getMainWindowState());
		expect(crashed.status).toBe("degraded");
		expect(crashed.window).toMatchObject({
			hasWindow: true,
			note: "The editor window crashed (reason: oom, exit code 5) at 2026-12-13T12:08:38.000Z. QCut is reloading it; editor commands fail until it is back.",
			renderer: {
				status: "crashed",
				crashCount: 1,
				lastCrash: { reason: "oom", exitCode: 5, recovery: "reloading" },
			},
		});

		context.runScheduled();
		context.finishLoad();
		const back = await health(getMainWindowState());
		expect(back.status).toBe("ok");
		expect(back.window).toMatchObject({
			renderer: { status: "ok", lastCrash: { recovery: "reloaded" } },
		});
		expect(back.window).not.toHaveProperty("note");
	});

	it("says when the window could not be loaded again", async () => {
		const context = await setup();
		const { getMainWindowState } = await import("../main-window-recovery.js");
		electron.windows = [context.win];
		context.lose();
		context.runScheduled();
		context.failLoad();

		const failed = await health(getMainWindowState());
		expect(failed.status).toBe("degraded");
		expect(failed.window).toMatchObject({
			note: "The editor window crashed (reason: oom, exit code 5) at 2026-12-13T12:08:38.000Z and QCut could not load it again. Reload the window from the View menu, or restart QCut.",
			renderer: { status: "crashed", lastCrash: { recovery: "failed" } },
		});
	});

	it("says when the window has stopped responding", async () => {
		const context = await setup();
		const { getMainWindowState } = await import("../main-window-recovery.js");
		electron.windows = [context.win];
		context.emit("unresponsive");
		const answer = await health(getMainWindowState());
		expect(answer.status).toBe("degraded");
		expect((answer.window as { note: string }).note).toBe(
			"The editor window has not responded since 2026-12-13T12:08:38.000Z; editor commands wait until it does."
		);
	});
});
