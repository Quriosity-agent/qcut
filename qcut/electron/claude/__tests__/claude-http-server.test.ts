/**
 * Integration tests for the Claude HTTP Server.
 * Uses a real HTTP server on an ephemeral port, with mocked Electron and handler functions.
 *
 * Timeline-specific tests live in claude-http-timeline.test.ts.
 */

import {
	describe,
	it,
	expect,
	vi,
	beforeAll,
	afterAll,
	beforeEach,
} from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be declared before importing the server module
// ---------------------------------------------------------------------------

vi.mock("electron", () => ({
	app: {
		getPath: vi.fn(() => "/mock/Documents"),
		getVersion: vi.fn(() => "1.0.0-test"),
		focus: vi.fn(),
	},
	ipcMain: {
		handle: vi.fn(),
		on: vi.fn(),
		once: vi.fn(),
		removeListener: vi.fn(),
	},
	BrowserWindow: {
		getAllWindows: vi.fn(() => []),
		fromId: vi.fn(() => null),
		fromWebContents: vi.fn(() => null),
	},
}));

vi.mock("electron-log", () => ({
	default: {
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		debug: vi.fn(),
		log: vi.fn(),
	},
	info: vi.fn(),
	warn: vi.fn(),
	error: vi.fn(),
	debug: vi.fn(),
	log: vi.fn(),
}));

vi.mock("../handlers/claude-media-handler.js", () => ({
	listMediaFiles: vi.fn(async () => []),
	getMediaInfo: vi.fn(async () => null),
	importMediaFile: vi.fn(async () => null),
	batchImportMedia: vi.fn(async () => []),
	deleteMediaFile: vi.fn(async () => false),
	renameMediaFile: vi.fn(async () => false),
}));

vi.mock("../handlers/claude-state-handler.js", () => ({
	requestEditorStateSnapshotFromRenderer: vi.fn(async () => ({
		version: 1,
		timestamp: Date.now(),
		state: {
			project: { activeProject: { id: "proj_123" } },
			media: { items: [] },
		},
	})),
}));

vi.mock("../handlers/claude-media-renderer-handler.js", () => ({
	requestMediaImportFromRenderer: vi.fn(async () => undefined),
	requestMediaDeleteFromRenderer: vi.fn(async () => undefined),
	requestMediaRenameFromRenderer: vi.fn(async () => undefined),
	requestMediaRefreshFromRenderer: vi.fn(async () => ({
		checked: 0,
		refreshed: [],
		failed: [],
	})),
}));

vi.mock("../handlers/claude-media-rename.js", () => {
	class MediaNotFoundError extends Error {
		constructor(mediaId: string) {
			super(`Media not found: ${mediaId}`);
			this.name = "MediaNotFoundError";
		}
	}
	return {
		MediaNotFoundError,
		renameMediaFileOnDisk: vi.fn(async ({ mediaId }: { mediaId: string }) => {
			throw new MediaNotFoundError(mediaId);
		}),
		undoMediaRename: vi.fn(async () => undefined),
	};
});

// The app's notes of unsettled renames go into its own store on disk.
vi.mock("../handlers/claude-media-rename-note.js", () => ({
	noteUnsettledMediaRename: vi.fn(async () => undefined),
	forgetUnsettledMediaRename: vi.fn(async () => undefined),
}));

vi.mock("../handlers/claude-media-restricted-metadata.js", () => ({
	persistMediaRestrictedMetadata: vi.fn(async () => undefined),
}));

vi.mock("../handlers/claude-timeline-handler.js", () => ({
	requestAddElementFromRenderer: vi.fn(async () => undefined),
	requestTimelineFromRenderer: vi.fn(),
	requestSplitFromRenderer: vi.fn(),
	requestSelectionFromRenderer: vi.fn(),
	batchAddElements: vi.fn(async () => ({ added: [], failedCount: 0 })),
	batchUpdateElements: vi.fn(async () => ({
		updatedCount: 0,
		failedCount: 0,
		results: [],
	})),
	batchDeleteElements: vi.fn(async () => ({
		deletedCount: 0,
		failedCount: 0,
		results: [],
	})),
	deleteTimelineRange: vi.fn(async () => ({
		deletedElements: 0,
		splitElements: 0,
		totalRemovedDuration: 0,
	})),
	arrangeTimeline: vi.fn(async () => ({ arranged: [] })),
	timelineToMarkdown: vi.fn(() => "# Timeline"),
	markdownToTimeline: vi.fn(() => ({
		name: "Test",
		duration: 0,
		width: 1920,
		height: 1080,
		fps: 30,
		tracks: [],
	})),
	validateTimeline: vi.fn(),
}));

vi.mock("../handlers/claude-transaction-handler.js", () => ({
	beginTransaction: vi.fn(async () => ({
		id: "txn_test_1",
		label: "Test Txn",
		state: "active",
		createdAt: Date.now(),
		updatedAt: Date.now(),
		expiresAt: Date.now() + 30_000,
	})),
	commitTransaction: vi.fn(async () => ({
		transaction: {
			id: "txn_test_1",
			label: "Test Txn",
			state: "committed",
			createdAt: Date.now(),
			updatedAt: Date.now(),
			expiresAt: Date.now() + 30_000,
		},
		historyEntryAdded: true,
	})),
	rollbackTransaction: vi.fn(async () => ({
		transaction: {
			id: "txn_test_1",
			label: "Test Txn",
			state: "rolledBack",
			createdAt: Date.now(),
			updatedAt: Date.now(),
			expiresAt: Date.now() + 30_000,
		},
	})),
	getTransactionStatus: vi.fn(() => null),
	undoTimeline: vi.fn(async () => ({
		applied: true,
		undoCount: 1,
		redoCount: 0,
	})),
	redoTimeline: vi.fn(async () => ({
		applied: true,
		undoCount: 2,
		redoCount: 0,
	})),
	getHistorySummary: vi.fn(async () => ({
		undoCount: 2,
		redoCount: 1,
		entries: [{ label: "Edit", timestamp: 123 }],
	})),
	listTransactions: vi.fn(async () => ({
		active: null,
		recent: [],
		editor: {
			activeTransaction: { id: "txn_orphan", createdAt: 1, expiresAt: 2 },
			orphaned: true,
		},
	})),
}));

vi.mock("../handlers/claude-project-handler.js", () => ({
	getProjectSettings: vi.fn(async () => ({
		name: "Test",
		width: 1920,
		height: 1080,
		fps: 30,
		aspectRatio: "16:9",
		backgroundColor: "#000",
		exportFormat: "mp4",
		exportQuality: "high",
	})),
	updateProjectSettings: vi.fn(async () => {}),
	getProjectStats: vi.fn(async () => ({
		totalDuration: 0,
		mediaCount: { video: 0, audio: 0, image: 0 },
		trackCount: 0,
		elementCount: 0,
		lastModified: Date.now(),
		fileSize: 0,
	})),
	getEmptyStats: vi.fn(() => ({
		totalDuration: 0,
		mediaCount: { video: 0, audio: 0, image: 0 },
		trackCount: 0,
		elementCount: 0,
		lastModified: Date.now(),
		fileSize: 0,
	})),
}));

vi.mock("../handlers/claude-export-handler.js", () => ({
	getExportPresets: vi.fn(() => [
		{
			id: "youtube-1080p",
			name: "YouTube 1080p",
			platform: "youtube",
			width: 1920,
			height: 1080,
			fps: 30,
			bitrate: "8Mbps",
			format: "mp4",
		},
	]),
	getExportRecommendation: vi.fn(() => ({
		preset: {
			id: "youtube-1080p",
			name: "YouTube 1080p",
			platform: "youtube",
			width: 1920,
			height: 1080,
			fps: 30,
			bitrate: "8Mbps",
			format: "mp4",
		},
		warnings: [],
		suggestions: [],
	})),
}));

vi.mock("../handlers/claude-diagnostics-handler.js", () => ({
	analyzeError: vi.fn(() => ({
		errorType: "unknown",
		severity: "medium",
		possibleCauses: [],
		suggestedFixes: [],
		canAutoFix: false,
		systemInfo: {
			platform: "test",
			arch: "x64",
			osVersion: "1.0",
			appVersion: "1.0",
			nodeVersion: "20",
			electronVersion: "30",
			memory: { total: 1, free: 1, used: 0 },
			cpuCount: 4,
		},
	})),
	getSystemInfo: vi.fn(() => ({})),
}));

vi.mock(
	"../claude-suggest-handler.js",
	() => ({
		suggestCuts: vi.fn(async () => ({ suggestions: [] })),
	}),
	{ virtual: true }
);

vi.mock("../handlers/claude-range-handler.js", () => ({
	executeDeleteRange: vi.fn(async () => ({
		deletedElements: 0,
		splitElements: 0,
		totalRemovedDuration: 0,
	})),
	validateRangeDeleteRequest: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Import the server and mocked electron after mocks
// ---------------------------------------------------------------------------

import {
	startClaudeHTTPServer,
	stopClaudeHTTPServer,
} from "../http/claude-http-server";
import {
	MEDIA_IMPORT_HTTP_TIMEOUT_MS,
	UTILITY_BRIDGE_MARGIN_MS,
} from "../handlers/claude-media-deadlines.js";
import { BrowserWindow } from "electron";
import * as timelineHandler from "../handlers/claude-timeline-handler.js";
import * as transactionHandler from "../handlers/claude-transaction-handler.js";
import * as projectHandler from "../handlers/claude-project-handler.js";
import * as mediaHandler from "../handlers/claude-media-handler.js";
import * as stateHandler from "../handlers/claude-state-handler.js";
import * as mediaRendererHandler from "../handlers/claude-media-renderer-handler.js";
import * as mediaRename from "../handlers/claude-media-rename.js";
import * as mediaRenameNote from "../handlers/claude-media-rename-note.js";
import * as mediaRestrictedMetadata from "../handlers/claude-media-restricted-metadata.js";
import { notificationBridge } from "../notification-bridge";
import { createFetch, createMockWindow } from "./claude-http-test-helpers";
import {
	recordConsoleEntry,
	resetConsoleCaptureForTests,
} from "../handlers/claude-console-handler.js";

// ---------------------------------------------------------------------------
// Server lifecycle
// ---------------------------------------------------------------------------

let serverPort: number;
const fetch = createFetch(() => serverPort);

function createPointerWindow({
	executeJavaScript = vi.fn(),
}: {
	executeJavaScript?: ReturnType<typeof vi.fn>;
} = {}) {
	const sendInputEvent = vi.fn();
	const focus = vi.fn();
	const sendCommand = vi.fn(
		async (_method: string, _params: Record<string, unknown>) => ({})
	);
	let debuggerAttached = false;
	// Focus lands a moment after it is asked for, as it does on macOS.
	let focused = false;
	const mockWindow = {
		isDestroyed: () => false,
		isVisible: () => true,
		isFocused: () => focused,
		isMinimized: () => false,
		focus,
		once: (event: string, listener: () => void) => {
			if (event !== "focus") return;
			setTimeout(() => {
				focused = true;
				listener();
			}, 0);
		},
		removeListener: vi.fn(),
		show: vi.fn(),
		showInactive: vi.fn(),
		restore: vi.fn(),
		getContentSize: () => [1200, 800],
		webContents: {
			backgroundThrottling: true,
			isDestroyed: () => false,
			isDevToolsOpened: () => false,
			send: vi.fn(),
			sendInputEvent,
			executeJavaScript,
			debugger: {
				isAttached: () => debuggerAttached,
				attach: vi.fn(() => {
					debuggerAttached = true;
				}),
				detach: vi.fn(() => {
					debuggerAttached = false;
				}),
				sendCommand,
			},
		},
	} as unknown as Electron.BrowserWindow;
	return { focus, mockWindow, sendCommand, sendInputEvent };
}

beforeAll(async () => {
	serverPort = 18_765 + Math.floor(Math.random() * 1000);
	process.env.QCUT_API_PORT = String(serverPort);
	delete process.env.QCUT_API_TOKEN;

	startClaudeHTTPServer(serverPort);
	await new Promise((resolve) => setTimeout(resolve, 100));
});

afterAll(() => {
	stopClaudeHTTPServer();
	delete process.env.QCUT_API_PORT;
});

// ---------------------------------------------------------------------------
// Tests — Transaction, Health, Capabilities, CORS, Media, Export, Project,
//          Diagnostics, MCP, Notifications, misc, Auth
// ---------------------------------------------------------------------------

describe("Claude HTTP Server", () => {
	beforeEach(() => {
		notificationBridge.resetForTests();
		resetConsoleCaptureForTests();
		vi.mocked(mediaRendererHandler.requestMediaImportFromRenderer).mockReset();
		vi.mocked(
			mediaRendererHandler.requestMediaImportFromRenderer
		).mockResolvedValue(undefined);
		vi.mocked(mediaRendererHandler.requestMediaDeleteFromRenderer).mockReset();
		vi.mocked(
			mediaRendererHandler.requestMediaDeleteFromRenderer
		).mockResolvedValue(undefined);
		vi.mocked(
			mediaRestrictedMetadata.persistMediaRestrictedMetadata
		).mockReset();
		vi.mocked(
			mediaRestrictedMetadata.persistMediaRestrictedMetadata
		).mockResolvedValue(undefined);
		vi.mocked(mediaHandler.getMediaInfo).mockReset();
		vi.mocked(mediaHandler.getMediaInfo).mockResolvedValue(null);
		vi.mocked(mediaHandler.deleteMediaFile).mockReset();
		vi.mocked(mediaHandler.deleteMediaFile).mockResolvedValue(false);
		vi.mocked(mediaHandler.renameMediaFile).mockReset();
		vi.mocked(mediaHandler.renameMediaFile).mockResolvedValue(false);
		vi.mocked(mediaRendererHandler.requestMediaRenameFromRenderer).mockReset();
		vi.mocked(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).mockResolvedValue(undefined);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockReset();
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockImplementation(
			async ({ mediaId }) => {
				throw new mediaRename.MediaNotFoundError(mediaId);
			}
		);
		vi.mocked(mediaRename.undoMediaRename).mockReset();
		vi.mocked(mediaRename.undoMediaRename).mockResolvedValue(undefined);
		vi.mocked(BrowserWindow.getAllWindows).mockReset();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([]);
		vi.mocked(
			stateHandler.requestEditorStateSnapshotFromRenderer
		).mockResolvedValue({
			version: 1,
			timestamp: Date.now(),
			state: {
				project: { activeProject: { id: "proj_123" } },
				media: { items: [] },
			},
		});
	});

	// -- Transactions -------------------------------------------------------

	it("POST /api/claude/transaction/begin returns transactionId", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/transaction/begin", {
			method: "POST",
			body: JSON.stringify({ label: "Batch add" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.transactionId).toBe("txn_test_1");
		expect(transactionHandler.beginTransaction).toHaveBeenCalled();
	});

	it("POST /api/claude/transaction/begin passes the caller's time limit on", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);
		vi.mocked(transactionHandler.beginTransaction).mockClear();

		const res = await fetch("/api/claude/transaction/begin", {
			method: "POST",
			body: JSON.stringify({ label: "Apply", timeoutMs: 240_000 }),
		});

		expect(res.status).toBe(200);
		expect(transactionHandler.beginTransaction).toHaveBeenCalledWith(
			expect.objectContaining({
				request: { label: "Apply", timeoutMs: 240_000 },
			})
		);
	});

	it("POST /api/claude/transaction/begin refuses a time limit that is not a duration", async () => {
		vi.mocked(transactionHandler.beginTransaction).mockClear();
		for (const timeoutMs of ["60000", 0, -5]) {
			const res = await fetch("/api/claude/transaction/begin", {
				method: "POST",
				body: JSON.stringify({ timeoutMs }),
			});
			expect(res.status).toBe(400);
			expect(res.body.error).toContain("timeoutMs");
		}
		expect(transactionHandler.beginTransaction).not.toHaveBeenCalled();
	});

	it("POST /api/claude/transaction/:id/commit proxies to handler", async () => {
		const res = await fetch("/api/claude/transaction/txn_test_1/commit", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.historyEntryAdded).toBe(true);
		expect(transactionHandler.commitTransaction).toHaveBeenCalledWith({
			transactionId: "txn_test_1",
		});
	});

	it("GET /api/claude/transaction lists the editor's orphaned transaction", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/transaction");

		expect(res.status).toBe(200);
		expect(res.body.data.editor).toEqual({
			activeTransaction: { id: "txn_orphan", createdAt: 1, expiresAt: 2 },
			orphaned: true,
		});
		expect(transactionHandler.listTransactions).toHaveBeenCalledWith({
			win: mockWindow,
		});
	});

	it("POST /api/claude/transaction/:id/rollback passes the window for orphans", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/transaction/txn_orphan/rollback", {
			method: "POST",
			body: JSON.stringify({ reason: "stuck" }),
		});

		expect(res.status).toBe(200);
		expect(transactionHandler.rollbackTransaction).toHaveBeenCalledWith({
			transactionId: "txn_orphan",
			reason: "stuck",
			win: mockWindow,
		});
	});

	it("POST /api/claude/undo proxies to handler", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/undo", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.applied).toBe(true);
		expect(transactionHandler.undoTimeline).toHaveBeenCalled();
	});

	it("GET /api/claude/history returns history summary", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/history");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.undoCount).toBe(2);
		expect(Array.isArray(res.body.data.entries)).toBe(true);
		expect(transactionHandler.getHistorySummary).toHaveBeenCalled();
	});

	// -- Import -------------------------------------------------------------

	it("POST /api/claude/timeline/:projectId/import rejects malformed markdown", async () => {
		const send = vi.fn();
		const mockWindow = createMockWindow(send);
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);
		vi.mocked(timelineHandler.markdownToTimeline).mockImplementationOnce(() => {
			throw new Error("Invalid timeline markdown: No tracks found");
		});

		const res = await fetch("/api/claude/timeline/proj_123/import", {
			method: "POST",
			body: JSON.stringify({
				format: "md",
				data: "# Not a timeline\n\nSome text.",
			}),
		});

		expect(res.status).toBe(400);
		expect(res.body.success).toBe(false);
		expect(res.body.error).toContain("No tracks found");
	});

	// -- Health, Capabilities, Commands -------------------------------------

	it("GET /api/claude/health returns status ok", async () => {
		const res = await fetch("/api/claude/health");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.status).toBe("ok");
		expect(res.body.data.version).toBe("1.0.0-test");
		expect(res.body.data.appVersion).toBe("1.0.0-test");
		expect(res.body.data.apiVersion).toBeTypeOf("string");
		expect(res.body.data.protocolVersion).toBeTypeOf("string");
		expect(Array.isArray(res.body.data.capabilities)).toBe(true);
		expect(res.body.data.capabilities.length).toBeGreaterThan(0);
		expect(res.body.data.capabilities[0]).toHaveProperty("name");
		expect(res.body.data.capabilities[0]).toHaveProperty("version");
		expect(res.body.data.uptime).toBeTypeOf("number");
		expect(res.headers["access-control-allow-origin"]).toBe("*");
	});

	it("GET /api/claude/health says when the editor window is closed", async () => {
		const res = await fetch("/api/claude/health");

		expect(res.status).toBe(200);
		expect(res.body.data.window).toEqual({
			hasWindow: false,
			count: 0,
			note: "QCut's window is closed; editor commands reopen it.",
			// No renderer process was lost (editor-renderer-watch.test.ts).
			renderer: { status: "ok", crashCount: 0 },
		});
	});

	it("GET /api/claude/health?deep=1 returns deep health report", async () => {
		const res = await fetch("/api/claude/health?deep=1");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.status).toBe("ok");
		expect(typeof res.body.data.deepStatus).toBe("string");
		expect(res.body.data.deepChecks).toBeDefined();
		expect(res.body.data.deepChecks.summary).toBeDefined();
		expect(res.body.data.deepChecks.checks.ipcMainReady).toBeDefined();
		expect(res.body.data.deepChecks.checks.rendererResponders).toBeDefined();
		expect(res.body.data.deepChecks.checks.utilityMainBridge).toBeDefined();
		expect(
			res.body.data.deepChecks.checks.autoEditApplyCutsProbe
		).toBeDefined();
	});

	it("GET /api/claude/capabilities returns capability manifest", async () => {
		const res = await fetch("/api/claude/capabilities");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.apiVersion).toBe("1.3.0");
		expect(res.body.data.protocolVersion).toBeTypeOf("string");
		expect(res.body.data.appVersion).toBe("1.0.0-test");
		expect(Array.isArray(res.body.data.capabilities)).toBe(true);
		expect(
			res.body.data.capabilities.some(
				(cap: { name: string }) => cap.name === "state.health"
			)
		).toBe(true);
		const pointerCapability = res.body.data.capabilities.find(
			(cap: { name: string }) => cap.name === "state.pointer"
		);
		expect(pointerCapability).toMatchObject({
			version: "1.6.0",
			since: "1.2.0",
		});
	});

	it("GET /api/claude/capabilities/:name checks support and version", async () => {
		const supported = await fetch("/api/claude/capabilities/state.health");
		expect(supported.status).toBe(200);
		expect(supported.body.success).toBe(true);
		expect(supported.body.data.supported).toBe(true);
		expect(supported.body.data.version).toBeTypeOf("string");
		expect(supported.body.data.since).toBeTypeOf("string");

		const unsupported = await fetch(
			"/api/claude/capabilities/state.health?minVersion=99.0.0"
		);
		expect(unsupported.status).toBe(200);
		expect(unsupported.body.success).toBe(true);
		expect(unsupported.body.data.supported).toBe(false);
		expect(unsupported.body.data.version).toBeTypeOf("string");
	});

	it("GET /api/claude/commands/registry returns command metadata", async () => {
		const res = await fetch("/api/claude/commands/registry");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.apiVersion).toBeTypeOf("string");
		expect(res.body.data.count).toBeGreaterThan(0);
		expect(Array.isArray(res.body.data.commands)).toBe(true);
		expect(
			res.body.data.commands.some(
				(cmd: { name: string }) => cmd.name === "editor:health"
			)
		).toBe(true);
		expect(
			res.body.data.commands.some(
				(cmd: { name: string }) => cmd.name === "editor:snapshot"
			)
		).toBe(true);
		expect(
			res.body.data.commands.some(
				(cmd: { name: string }) => cmd.name === "editor:pointer:drag"
			)
		).toBe(true);
		const snapshotCommand = res.body.data.commands.find(
			(cmd: { name: string }) => cmd.name === "editor:snapshot"
		);
		expect(snapshotCommand.paramsSchema.properties).toHaveProperty("maxNodes");
		expect(snapshotCommand.paramsSchema.properties).not.toHaveProperty(
			"maxElements"
		);
		expect(res.body.data.commands[0]).toHaveProperty("paramsSchema");
		expect(res.body.data.commands[0]).toHaveProperty("requiredCapability");
	});

	it("allows optional named cursor and window scope on input actions and sequences", async () => {
		const res = await fetch("/api/claude/commands/registry");
		for (const action of [
			"move",
			"hover",
			"click",
			"double-click",
			"right-click",
			"drag",
			"scroll",
			"hide",
			"sequence",
		]) {
			const command = res.body.data.commands.find(
				({ name }: { name: string }) => name === "editor:pointer:" + action
			);
			expect(command?.paramsSchema.properties, action).toMatchObject({
				pointerId: { type: "string" },
				windowId: { type: "integer" },
			});
			if (action === "click") {
				expect(command.paramsSchema.properties).toMatchObject({
					durationMs: { type: "number" },
					holdMs: { type: "number" },
				});
			} else {
				expect(command.paramsSchema.properties).not.toHaveProperty("holdMs");
			}
			expect(command.paramsSchema.required ?? []).toEqual(
				action === "sequence" ? ["actions"] : []
			);
		}
	});

	it("publishes the swarm CLI payload separately from single-pointer targets", async () => {
		const res = await fetch("/api/claude/commands/registry");
		const swarm = res.body.data.commands.find(
			({ name }: { name: string }) => name === "editor:pointer:swarm"
		);
		expect(swarm).toMatchObject({
			requiredCapability: "state.pointer",
			paramsSchema: {
				required: ["data"],
				additionalProperties: false,
				properties: {
					data: {
						type: "string",
						description: expect.stringMatching(/pointerId.*@file/),
					},
					windowId: { type: "integer" },
					durationMs: { type: "number" },
					host: { type: "string" },
				},
			},
		});
		for (const field of ["foreground", "pointerId", "ref", "x", "y"]) {
			expect(swarm.paramsSchema.properties).not.toHaveProperty(field);
		}
	});

	// -- CORS, Media, Export, Project, Diagnostics, MCP ---------------------

	it("responds to CORS preflight OPTIONS requests", async () => {
		const res = await fetch("/api/claude/project/proj_123/settings", {
			method: "OPTIONS",
		});

		expect(res.status).toBe(204);
		expect(res.headers["access-control-allow-methods"]).toContain("OPTIONS");
	});

	it("GET /api/claude/media/:projectId returns media list", async () => {
		const res = await fetch("/api/claude/media/proj_123");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(Array.isArray(res.body.data)).toBe(true);
	});

	it("POST /api/claude/media/:projectId/import validates source", async () => {
		const res = await fetch("/api/claude/media/proj_123/import", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(400);
		expect(res.body.success).toBe(false);
		expect(res.body.error).toContain("source");
	});

	// N15 (2026-10-28 trailer report): a batch import answered once the files
	// were copied; the editor loaded them on the first add, and the second
	// add timed out.
	it("POST /api/claude/media/:projectId/batch-import answers once the editor has the files", async () => {
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
			createMockWindow(),
		]);
		const card = (n: number) => ({
			id: `media_card${n}`,
			name: `card${n}.mov`,
			type: "video" as const,
			path: `/mock/project/media/card${n}.mov`,
			size: 100 * n,
			createdAt: 1,
			modifiedAt: 1,
		});
		vi.mocked(mediaHandler.batchImportMedia).mockResolvedValueOnce([
			{ index: 0, success: true, mediaFile: card(1) },
			{ index: 1, success: true, mediaFile: card(2) },
		]);

		const res = await fetch("/api/claude/media/proj_123/batch-import", {
			method: "POST",
			body: JSON.stringify({
				items: [{ path: "/cards/card1.mov" }, { path: "/cards/card2.mov" }],
			}),
		});

		expect(res.status).toBe(200);
		expect(
			mediaRendererHandler.requestMediaImportFromRenderer
		).toHaveBeenCalledTimes(2);
		expect(
			mediaRendererHandler.requestMediaImportFromRenderer
		).toHaveBeenNthCalledWith(2, {
			payload: {
				id: "media_card2",
				name: "card2.mov",
				path: "/mock/project/media/card2.mov",
				projectId: "proj_123",
				size: 200,
				type: "video",
			},
			win: expect.anything(),
		});
		expect(
			res.body.data.map(
				(result: { editorReady?: boolean }) => result.editorReady
			)
		).toEqual([true, true]);
	});

	it.each([
		[35_000, true],
		[MEDIA_IMPORT_HTTP_TIMEOUT_MS - UTILITY_BRIDGE_MARGIN_MS, false],
	] as const)("batch import after a %i ms copy returns editorReady=%s within the HTTP budget", async (copyMs, editorReady) => {
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
			createMockWindow(),
		]);
		let now = Date.now();
		const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
		vi.mocked(mediaHandler.batchImportMedia).mockImplementationOnce(
			async () => {
				now += copyMs;
				return [
					{
						index: 0,
						success: true,
						mediaFile: {
							id: "media_card1",
							name: "card1.mov",
							type: "video" as const,
							path: "/mock/project/media/card1.mov",
							size: 100,
							createdAt: 1,
							modifiedAt: 1,
						},
					},
				];
			}
		);
		vi.mocked(
			mediaRendererHandler.requestMediaImportFromRenderer
		).mockImplementationOnce(() =>
			editorReady ? Promise.resolve() : new Promise(() => {})
		);
		try {
			const res = await fetch("/api/claude/media/proj_123/batch-import", {
				method: "POST",
				body: JSON.stringify({ items: [{ path: "/cards/card1.mov" }] }),
			});

			expect(res.status).toBe(200);
			expect(
				mediaRendererHandler.requestMediaImportFromRenderer
			).toHaveBeenCalledTimes(1);
			expect(res.body.data[0]).toMatchObject({ editorReady });
		} finally {
			clock.mockRestore();
		}
	});

	it("POST /api/claude/media/:projectId/import forwards Sticker Lab metadata", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.importMediaFile).mockResolvedValueOnce({
			id: "media_sticker_1",
			name: "7134619769205951784.gif",
			type: "image",
			path: "/mock/project/media/7134619769205951784.gif",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});
		const metadata = {
			source: "sticker-lab",
			animatedSticker: true,
			referenceOnly: true,
			usage: "internal-reference-only",
			redistribution: "prohibited",
			batchId: "jianying-2026-08-23-batch-18-v2",
			itemId: "7134619769205951784",
			checksumSha256: "a".repeat(64),
		};
		const res = await fetch("/api/claude/media/proj_123/import", {
			method: "POST",
			body: JSON.stringify({ source: "/mock/sticker.gif", metadata }),
		});

		expect(res.status).toBe(200);
		expect(
			mediaRendererHandler.requestMediaImportFromRenderer
		).toHaveBeenCalledWith({
			payload: {
				projectId: "proj_123",
				path: "/mock/project/media/7134619769205951784.gif",
				name: "7134619769205951784.gif",
				id: "media_sticker_1",
				metadata,
				type: "image",
				size: 512,
			},
			win: mockWindow,
		});
		expect(
			mediaRestrictedMetadata.persistMediaRestrictedMetadata
		).toHaveBeenCalledWith({
			mediaId: "media_sticker_1",
			metadata,
			projectId: "proj_123",
		});
	});

	it("rolls back renderer and disk media when renderer persistence fails", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.importMediaFile).mockResolvedValueOnce({
			id: "media_sticker_failed",
			name: "failed.gif",
			type: "image",
			path: "/mock/project/media/failed.gif",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});
		vi.mocked(
			mediaRendererHandler.requestMediaImportFromRenderer
		).mockRejectedValueOnce(new Error("IndexedDB write failed"));
		vi.mocked(mediaHandler.deleteMediaFile).mockResolvedValueOnce(true);

		const res = await fetch("/api/claude/media/proj_123/import", {
			method: "POST",
			body: JSON.stringify({
				source: "/mock/sticker.gif",
				metadata: {
					source: "sticker-lab",
					animatedSticker: true,
					referenceOnly: true,
					usage: "internal-reference-only",
					redistribution: "prohibited",
					batchId: "jianying-2026-08-23-batch-18-v2",
					itemId: "7134619769205951784",
					checksumSha256: "a".repeat(64),
				},
			}),
		});

		expect(res.status).toBe(500);
		expect(
			mediaRendererHandler.requestMediaDeleteFromRenderer
		).toHaveBeenCalledWith({
			payload: {
				mediaId: "media_sticker_failed",
				projectId: "proj_123",
			},
			win: mockWindow,
		});
		expect(mediaHandler.deleteMediaFile).toHaveBeenCalledWith(
			"proj_123",
			"media_sticker_failed"
		);
	});

	it("rolls back disk media when restricted metadata persistence fails", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.importMediaFile).mockResolvedValueOnce({
			id: "media_sticker_metadata_failed",
			name: "failed.gif",
			type: "image",
			path: "/mock/project/media/failed.gif",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});
		vi.mocked(
			mediaRestrictedMetadata.persistMediaRestrictedMetadata
		).mockRejectedValueOnce(new Error("sidecar write failed"));
		vi.mocked(mediaHandler.deleteMediaFile).mockResolvedValueOnce(true);

		const res = await fetch("/api/claude/media/proj_123/import", {
			method: "POST",
			body: JSON.stringify({
				source: "/mock/sticker.gif",
				metadata: {
					source: "sticker-lab",
					animatedSticker: true,
					referenceOnly: true,
					usage: "internal-reference-only",
					redistribution: "prohibited",
					batchId: "jianying-2026-08-23-batch-18-v2",
					itemId: "7134619769205951784",
					checksumSha256: "a".repeat(64),
				},
			}),
		});

		expect(res.status).toBe(500);
		expect(
			mediaRendererHandler.requestMediaImportFromRenderer
		).not.toHaveBeenCalled();
		expect(mediaHandler.deleteMediaFile).toHaveBeenCalledWith(
			"proj_123",
			"media_sticker_metadata_failed"
		);
	});

	it("DELETE /api/claude/media/:projectId/:mediaId removes renderer media", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.getMediaInfo).mockResolvedValueOnce({
			id: "media_sticker_1",
			name: "reference.gif",
			path: "/mock/project/media/reference.gif",
			type: "image",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});
		vi.mocked(mediaHandler.deleteMediaFile).mockResolvedValueOnce(true);

		const res = await fetch("/api/claude/media/proj_123/media_sticker_1", {
			method: "DELETE",
		});

		expect(res.status).toBe(200);
		expect(
			mediaRendererHandler.requestMediaDeleteFromRenderer
		).toHaveBeenCalledWith({
			payload: {
				mediaId: "media_sticker_1",
				projectId: "proj_123",
			},
			win: mockWindow,
		});
		expect(
			vi.mocked(mediaRendererHandler.requestMediaDeleteFromRenderer).mock
				.invocationCallOrder[0]
		).toBeLessThan(
			vi.mocked(mediaHandler.deleteMediaFile).mock.invocationCallOrder[0] ?? 0
		);
	});

	it("keeps the disk file when renderer media deletion is rejected", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.getMediaInfo).mockResolvedValueOnce({
			id: "media_sticker_1",
			name: "reference.gif",
			path: "/mock/project/media/reference.gif",
			type: "image",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});
		vi.mocked(
			mediaRendererHandler.requestMediaDeleteFromRenderer
		).mockRejectedValueOnce(new Error("IndexedDB delete failed"));

		const res = await fetch("/api/claude/media/proj_123/media_sticker_1", {
			method: "DELETE",
		});

		expect(res.status).toBe(409);
		expect(res.body.error).toContain("IndexedDB delete failed");
		expect(mediaHandler.deleteMediaFile).not.toHaveBeenCalled();
	});

	it("reports a recoverable error when disk deletion fails after renderer ACK", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaHandler.getMediaInfo).mockResolvedValueOnce({
			id: "media_sticker_1",
			name: "reference.gif",
			path: "/mock/project/media/reference.gif",
			type: "image",
			size: 512,
			createdAt: 1,
			modifiedAt: 1,
		});

		const res = await fetch("/api/claude/media/proj_123/media_sticker_1", {
			method: "DELETE",
		});

		expect(res.status).toBe(500);
		expect(res.body.error).toContain("remains on disk");
		expect(
			mediaRendererHandler.requestMediaDeleteFromRenderer
		).toHaveBeenCalledOnce();
		expect(mediaHandler.deleteMediaFile).toHaveBeenCalledOnce();
	});

	it("POST /api/claude/media/:projectId/import rejects incomplete metadata", async () => {
		const res = await fetch("/api/claude/media/proj_123/import", {
			method: "POST",
			body: JSON.stringify({
				source: "/mock/sticker.gif",
				metadata: { source: "sticker-lab", referenceOnly: true },
			}),
		});

		expect(res.status).toBe(400);
		expect(res.body.error).toContain("metadata");
	});

	it("POST /api/claude/media/:projectId/import rejects an inactive project", async () => {
		vi.mocked(mediaHandler.importMediaFile).mockClear();
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const res = await fetch("/api/claude/media/project-other/import", {
			method: "POST",
			body: JSON.stringify({ source: "/mock/sticker.gif" }),
		});

		expect(res.status).toBe(409);
		expect(res.body.error).toContain("proj_123");
		expect(mediaHandler.importMediaFile).not.toHaveBeenCalled();
	});

	it("PATCH /api/claude/media/:projectId/:mediaId/rename rejects an inactive project", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(
			stateHandler.requestEditorStateSnapshotFromRenderer
		).mockResolvedValueOnce({
			version: 1,
			timestamp: Date.now(),
			state: {
				project: { activeProject: { id: "proj_open" } },
				media: { items: [] },
			},
		});

		const res = await fetch(
			"/api/claude/media/proj_other/media_sticker_1/rename",
			{
				method: "PATCH",
				body: JSON.stringify({ newName: "renamed.gif" }),
			}
		);

		expect(res.status).toBe(409);
		expect(res.body.error).toContain("proj_open");
		expect(mediaRename.renameMediaFileOnDisk).not.toHaveBeenCalled();
	});

	const RENAMED = {
		previous: {
			id: "media_old",
			name: "shake.mp4",
			path: "/mock/project/media/shake.mp4",
		},
		id: "media_new",
		name: "shake_v2.mp4",
		path: "/mock/project/media/shake_v2.mp4",
	};

	it("a media rename has the editor re-key its item and repoint the clips", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockResolvedValueOnce(RENAMED);

		const res = await fetch("/api/claude/media/proj_123/media_old/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake_v2" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.data).toEqual({
			renamed: true,
			id: "media_new",
			name: "shake_v2.mp4",
			previousId: "media_old",
			previousName: "shake.mp4",
		});
		expect(mediaRename.renameMediaFileOnDisk).toHaveBeenCalledWith({
			projectId: "proj_123",
			mediaId: "media_old",
			newName: "shake_v2",
			// The rename is noted before the file is moved.
			beforeMove: expect.any(Function),
			notMoved: expect.any(Function),
		});
		expect(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).toHaveBeenCalledWith({
			payload: {
				projectId: "proj_123",
				mediaId: "media_old",
				newMediaId: "media_new",
				newName: "shake_v2.mp4",
				newPath: "/mock/project/media/shake_v2.mp4",
			},
			win: mockWindow,
		});
		expect(mediaRename.undoMediaRename).not.toHaveBeenCalled();
	});

	it("passes on a rename that must land on the exact name or not at all", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockRejectedValueOnce(
			new Error("shake.mp4 is already taken in the project's media folder")
		);

		const res = await fetch("/api/claude/media/proj_123/media_new/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake.mp4", exactName: true }),
		});

		expect(mediaRename.renameMediaFileOnDisk).toHaveBeenCalledWith({
			projectId: "proj_123",
			mediaId: "media_new",
			newName: "shake.mp4",
			exactName: true,
			beforeMove: expect.any(Function),
			notMoved: expect.any(Function),
		});
		expect(res.status).toBe(500);
		expect(res.body.error).toContain("already taken");
		expect(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).not.toHaveBeenCalled();
	});

	it("puts the file back when the editor cannot follow the rename", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockResolvedValueOnce(RENAMED);
		vi.mocked(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).mockRejectedValueOnce(new Error("Quota exceeded"));

		const res = await fetch("/api/claude/media/proj_123/media_old/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake_v2" }),
		});

		expect(res.status).toBe(409);
		expect(res.body.error).toContain("Quota exceeded");
		expect(mediaRename.undoMediaRename).toHaveBeenCalledWith({
			projectId: "proj_123",
			renamed: RENAMED,
		});
	});

	/**
	 * The editor is on the old id and the file keeps the new name: the
	 * clips would be on an id no file has. The editor is asked to follow
	 * the file, and the rename stands when it does.
	 */
	it("has the editor follow a file that could not be put back", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockResolvedValueOnce(RENAMED);
		vi.mocked(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).mockRejectedValueOnce(new Error("Quota exceeded"));
		vi.mocked(mediaRename.undoMediaRename).mockRejectedValueOnce(
			new Error("shake.mp4 was taken again")
		);

		const res = await fetch("/api/claude/media/proj_123/media_old/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake_v2" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.data).toMatchObject({
			renamed: true,
			id: "media_new",
			name: "shake_v2.mp4",
			previousId: "media_old",
		});
		expect(res.body.data.warning).toContain("shake.mp4 was taken again");
		expect(res.body.data.warning).toContain("the rename stands");
		expect(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).toHaveBeenLastCalledWith(
			expect.objectContaining({
				payload: expect.objectContaining({
					mediaId: "media_old",
					newMediaId: "media_new",
					newPath: RENAMED.path,
					settles: true,
				}),
			})
		);
		// Noted while it was open, and no longer.
		expect(mediaRenameNote.noteUnsettledMediaRename).toHaveBeenCalledWith({
			projectId: "proj_123",
			renamed: RENAMED,
			stage: "stays",
			by: expect.any(String),
		});
		expect(mediaRenameNote.forgetUnsettledMediaRename).toHaveBeenCalledWith({
			projectId: "proj_123",
			renamed: RENAMED,
			by: expect.any(String),
		});
	});

	it("says so when the file could not be put back and the editor does not follow it", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockResolvedValueOnce(RENAMED);
		vi.mocked(mediaRendererHandler.requestMediaRenameFromRenderer)
			.mockRejectedValueOnce(new Error("Quota exceeded"))
			.mockRejectedValueOnce(new Error("Quota exceeded"));
		vi.mocked(mediaRename.undoMediaRename).mockRejectedValueOnce(
			new Error("shake.mp4 was taken again")
		);
		vi.mocked(mediaRenameNote.forgetUnsettledMediaRename).mockClear();

		const res = await fetch("/api/claude/media/proj_123/media_old/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake_v2" }),
		});

		expect(res.status).toBe(500);
		expect(res.body.error).toContain("stays renamed to shake_v2.mp4");
		expect(res.body.error).toContain("shake.mp4 was taken again");
		expect(res.body.error).toContain(
			"did not confirm that it follows the renamed file"
		);
		expect(res.body.error).toContain("when the project is next opened");
		expect(mediaRenameNote.forgetUnsettledMediaRename).not.toHaveBeenCalled();
	});

	it("does not trouble the editor when the file already has that name", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(mediaRename.renameMediaFileOnDisk).mockResolvedValueOnce({
			previous: RENAMED.previous,
			...RENAMED.previous,
		});

		const res = await fetch("/api/claude/media/proj_123/media_old/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "shake.mp4" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.data).toMatchObject({ renamed: false, id: "media_old" });
		expect(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).not.toHaveBeenCalled();
	});

	it("POST /api/claude/media/:projectId/refresh has the editor read changed files again", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		const refreshed = {
			checked: 197,
			refreshed: [{ id: "media_shake", name: "shake.mp4" }],
			failed: [],
		};
		vi.mocked(
			mediaRendererHandler.requestMediaRefreshFromRenderer
		).mockResolvedValueOnce(refreshed);

		const res = await fetch("/api/claude/media/proj_123/refresh", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(200);
		expect(res.body.data).toEqual(refreshed);
		expect(
			mediaRendererHandler.requestMediaRefreshFromRenderer
		).toHaveBeenCalledWith({
			payload: { projectId: "proj_123" },
			win: mockWindow,
		});

		// Only the open project has copies in the editor to bring up to date.
		vi.mocked(
			stateHandler.requestEditorStateSnapshotFromRenderer
		).mockResolvedValueOnce({
			version: 1,
			timestamp: Date.now(),
			state: {
				project: { activeProject: { id: "proj_open" } },
				media: { items: [] },
			},
		});
		const other = await fetch("/api/claude/media/proj_other/refresh", {
			method: "POST",
			body: JSON.stringify({}),
		});
		expect(other.status).toBe(409);
	});

	it("answers 404 to a rename or a lookup of media that is not in the project", async () => {
		const mockWindow = createMockWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const rename = await fetch("/api/claude/media/proj_123/media_gone/rename", {
			method: "PATCH",
			body: JSON.stringify({ newName: "anything.mp4" }),
		});
		expect(rename.status).toBe(404);
		expect(rename.body.error).toContain("Media not found: media_gone");
		expect(
			mediaRendererHandler.requestMediaRenameFromRenderer
		).not.toHaveBeenCalled();

		// It used to answer 200 with no data, which reads as "found, and empty".
		const info = await fetch("/api/claude/media/proj_123/media_gone");
		expect(info.status).toBe(404);
		expect(info.body.error).toContain("Media not found: media_gone");
	});

	it("GET /api/claude/export/presets returns preset list", async () => {
		const res = await fetch("/api/claude/export/presets");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(Array.isArray(res.body.data)).toBe(true);
		expect(res.body.data.length).toBeGreaterThan(0);
	});

	it("GET /api/claude/project/:projectId/settings returns settings", async () => {
		const res = await fetch("/api/claude/project/proj_123/settings");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.name).toBe("Test");
		expect(res.body.data.width).toBe(1920);
	});

	it("PATCH project settings broadcasts normalized canvas dimensions", async () => {
		const send = vi.fn();
		const mockWindow = createMockWindow(send);
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		vi.mocked(projectHandler.getProjectSettings).mockResolvedValueOnce({
			name: "Test",
			width: 405,
			height: 720,
			fps: 30,
			aspectRatio: "9:16",
			backgroundColor: "#000",
			exportFormat: "mp4",
			exportQuality: "high",
		});

		const res = await fetch("/api/claude/project/proj_123/settings", {
			method: "PATCH",
			body: JSON.stringify({ aspectRatio: "9:16" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(send).toHaveBeenCalledWith(
			"claude:project:updated",
			"proj_123",
			expect.objectContaining({
				width: 405,
				height: 720,
				aspectRatio: "9:16",
			})
		);
	});

	it("GET /api/claude/project/:projectId/stats returns empty stats when no window", async () => {
		const res = await fetch("/api/claude/project/proj_123/stats");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.totalDuration).toBe(0);
	});

	it("GET /api/claude/export/:projectId/recommend/:target returns recommendation", async () => {
		const res = await fetch("/api/claude/export/proj_123/recommend/tiktok");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.preset).toBeDefined();
	});

	it("GET /api/claude/console returns filtered console messages", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		recordConsoleEntry({
			level: "warn",
			message: "Heads up",
			timestamp: Date.now() - 5_000,
		});
		recordConsoleEntry({
			level: "error",
			message: "Boom",
			timestamp: Date.now(),
		});

		try {
			const res = await fetch("/api/claude/console?level=error&limit=5", {
				headers: { Authorization: "Bearer test-secret-token" },
			});

			expect(res.status).toBe(200);
			expect(res.body.success).toBe(true);
			expect(res.body.data.count).toBe(1);
			expect(res.body.data.messages[0].message).toBe("Boom");
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});

	it("DELETE /api/claude/console clears the console buffer", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		recordConsoleEntry({
			level: "error",
			message: "clear me",
			timestamp: Date.now(),
		});

		try {
			const res = await fetch("/api/claude/console", {
				method: "DELETE",
				headers: { Authorization: "Bearer test-secret-token" },
				body: JSON.stringify({}),
			});

			expect(res.status).toBe(200);
			expect(res.body.success).toBe(true);
			expect(res.body.data.clearedCount).toBe(1);

			const after = await fetch("/api/claude/console", {
				headers: { Authorization: "Bearer test-secret-token" },
			});
			expect(after.body.data.count).toBe(0);
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});

	it("GET /api/claude/snapshot returns the renderer accessibility snapshot", async () => {
		const executeJavaScript = vi.fn(async () => ({
			version: 1,
			timestamp: 123,
			interactiveOnly: true,
			maxDepth: 2,
			elements: [
				{
					ref: "@e1",
					parentRef: null,
					depth: 0,
					actionable: true,
					role: "button",
					tagName: "button",
					name: "Export",
					textPreview: "Export",
					testId: "export-button",
					placeholder: null,
					value: null,
					disabled: false,
					checked: null,
					selected: null,
					expanded: null,
					bounds: { x: 10, y: 20, width: 80, height: 32 },
				},
			],
			summary: {
				total: 1,
				actionable: 1,
			},
		}));
		const mockWindow = {
			webContents: {
				send: vi.fn(),
				executeJavaScript,
			},
		} as unknown as Electron.BrowserWindow;
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/snapshot?interactive=1&depth=2");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.summary.total).toBe(1);
		expect(res.body.data.elements[0].ref).toBe("@e1");
		expect(executeJavaScript).toHaveBeenCalledTimes(1);
		const [script] = executeJavaScript.mock.calls[0] ?? [];
		expect(script).toContain("const interactiveOnly = true;");
		expect(script).toContain("const maxDepth = 2;");
		expect(script).toContain(
			'const SNAPSHOT_STATE_KEY = "__qcutSnapshotState";'
		);
		expect(script).toContain("const assignStableRef = (element, usedRefs) =>");
	});

	it("GET /api/claude/snapshot rejects invalid depth queries", async () => {
		const res = await fetch("/api/claude/snapshot?depth=-1");

		expect(res.status).toBe(400);
		expect(res.body.success).toBe(false);
		expect(res.body.error).toContain("depth");
	});

	it("POST /api/claude/snapshot/click proxies click-by-ref requests", async () => {
		const executeJavaScript = vi.fn(async () => ({
			ref: "@e1",
			x: 50,
			y: 36,
			bounds: { x: 10, y: 20, width: 80, height: 32 },
			tagName: "button",
			role: "button",
			name: "Export",
			value: null,
			disabled: false,
		}));
		const { focus, mockWindow, sendCommand, sendInputEvent } =
			createPointerWindow({ executeJavaScript });
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const res = await fetch("/api/claude/snapshot/click", {
			method: "POST",
			body: JSON.stringify({ ref: "@e1" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.action).toBe("click");
		expect(res.body.data.ref).toBe("@e1");
		const [script] = executeJavaScript.mock.calls[0] ?? [];
		expect(script).toContain('const targetRef = "@e1";');
		expect(script).toContain("const stableKey = state.keyByRef[targetRef];");
		expect(sendInputEvent).not.toHaveBeenCalled();
		expect(sendCommand.mock.calls.map(([, params]) => params.type)).toEqual([
			"mouseMoved",
			"mousePressed",
			"mouseReleased",
		]);
		expect(focus).not.toHaveBeenCalled();

		await fetch("/api/claude/pointer/hide", {
			method: "POST",
			body: JSON.stringify({}),
		});
	});

	it("rejects numeric fill text before dispatching the first batch click", async () => {
		const { mockWindow, sendCommand, sendInputEvent } = createPointerWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		const res = await fetch("/api/claude/pointer/batch", {
			method: "POST",
			body: JSON.stringify({
				steps: [
					{ action: "click", x: 12, y: 15 },
					{ action: "fill", x: 1, y: 2, text: 4 },
				],
			}),
		});
		expect(res.status).toBe(400);
		expect(res.body.error).toBe(
			"Pointer batch step 2 must be a click or a fill with string text."
		);
		expect(sendCommand).not.toHaveBeenCalled();
		expect(sendInputEvent).not.toHaveBeenCalled();
	});

	it("does not route a batch for a missing window to the current window", async () => {
		const { mockWindow, sendCommand, sendInputEvent } = createPointerWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);
		const res = await fetch("/api/claude/pointer/batch", {
			method: "POST",
			body: JSON.stringify({
				windowId: 99,
				steps: [{ action: "click", x: 12, y: 15 }],
			}),
		});
		expect(res.status).toBe(404);
		expect(res.body.error).toContain("No QCut window with id 99");
		expect(sendCommand).not.toHaveBeenCalled();
		expect(sendInputEvent).not.toHaveBeenCalled();
	});

	it("lists windows and routes pointer requests to a window id", async () => {
		const first = createPointerWindow();
		const second = createPointerWindow();
		const describe = (
			mock: ReturnType<typeof createPointerWindow>["mockWindow"],
			id: number,
			title: string
		) =>
			Object.assign(mock, {
				id,
				getTitle: () => title,
				isMinimized: () => false,
				getContentBounds: () => ({
					x: id * 10,
					y: 0,
					width: 1200,
					height: 800,
				}),
			});
		describe(first.mockWindow, 1, "QCut");
		describe(second.mockWindow, 2, "Filter Lab");
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
			first.mockWindow,
			second.mockWindow,
		]);
		const browserWindow = BrowserWindow as unknown as {
			fromId?: (id: number) => unknown;
		};
		const previousFromId = browserWindow.fromId;
		browserWindow.fromId = (id: number) =>
			id === 2 ? second.mockWindow : id === 1 ? first.mockWindow : null;
		try {
			const windows = await fetch("/api/claude/windows");
			const click = await fetch("/api/claude/pointer/click", {
				method: "POST",
				body: JSON.stringify({ x: 120, y: 160, windowId: 2 }),
			});
			const missing = await fetch("/api/claude/pointer/click", {
				method: "POST",
				body: JSON.stringify({ x: 120, y: 160, windowId: 99 }),
			});

			expect(windows.status).toBe(200);
			expect(windows.body.data).toEqual({
				count: 2,
				windows: [
					expect.objectContaining({ id: 1, title: "QCut", main: true }),
					expect.objectContaining({ id: 2, title: "Filter Lab", main: false }),
				],
			});
			expect(click.status).toBe(200);
			expect(second.sendCommand).toHaveBeenCalled();
			expect(first.sendCommand).not.toHaveBeenCalled();
			expect(missing.status).toBe(404);

			const focused = await fetch("/api/claude/windows/focus", {
				method: "POST",
				body: JSON.stringify({ windowId: 2 }),
			});
			expect(focused.status).toBe(200);
			// Described once the focus has landed, not as it was when asked.
			expect(focused.body.data).toEqual({
				window: expect.objectContaining({
					id: 2,
					title: "Filter Lab",
					focused: true,
				}),
				restored: false,
			});
			expect(second.focus).toHaveBeenCalledTimes(1);
			expect(first.focus).not.toHaveBeenCalled();

			const byDefault = await fetch("/api/claude/windows/focus", {
				method: "POST",
				body: JSON.stringify({}),
			});
			expect(byDefault.body.data.window).toEqual(
				expect.objectContaining({ id: 1, main: true })
			);
			expect(first.focus).toHaveBeenCalledTimes(1);

			const unknown = await fetch("/api/claude/windows/focus", {
				method: "POST",
				body: JSON.stringify({ windowId: 99 }),
			});
			expect(unknown.status).toBe(404);
			const malformed = await fetch("/api/claude/windows/focus", {
				method: "POST",
				body: JSON.stringify({ windowId: "front" }),
			});
			expect(malformed.status).toBe(400);
		} finally {
			browserWindow.fromId = previousFromId;
		}
	});

	it("serves timeline ruler labels from the renderer", async () => {
		const executeJavaScript = vi.fn(async () => ({
			action: "ruler-labels",
			count: 2,
			labels: [
				{ time: 0, x: 240, y: 760, width: 10, height: 10 },
				{ time: 5, x: 490, y: 760, width: 10, height: 10 },
			],
		}));
		const { mockWindow } = createPointerWindow({ executeJavaScript });
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const res = await fetch("/api/claude/pointer/ruler-labels");

		expect(res.status).toBe(200);
		expect(res.body.data).toEqual(
			expect.objectContaining({ action: "ruler-labels", count: 2 })
		);
		expect(String(executeJavaScript.mock.calls[0]?.[0])).toContain(
			"ruler-labels"
		);
	});

	it("drops files and types key events through the pointer routes", async () => {
		const { mockWindow, sendCommand } = createPointerWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const drop = await fetch("/api/claude/pointer/drop-files", {
			method: "POST",
			body: JSON.stringify({ x: 300, y: 200, files: ["/tmp/still.png"] }),
		});
		const typed = await fetch("/api/claude/keyboard/type", {
			method: "POST",
			body: JSON.stringify({ text: "ok", keyEvents: true }),
		});
		const invalid = await fetch("/api/claude/pointer/drop-files", {
			method: "POST",
			body: JSON.stringify({ x: 300, y: 200, files: [] }),
		});

		expect(drop.status).toBe(200);
		expect(drop.body.data).toEqual(
			expect.objectContaining({
				action: "drop-files",
				dnd: expect.objectContaining({ fileCount: 1 }),
			})
		);
		expect(
			sendCommand.mock.calls
				.filter(([method]) => method === "Input.dispatchDragEvent")
				.map(([, params]) => params.type)
		).toEqual(["dragEnter", "dragOver", "drop"]);
		expect(typed.status).toBe(200);
		expect(typed.body.data).toEqual(
			expect.objectContaining({ method: "key-events", characterCount: 2 })
		);
		expect(invalid.status).toBe(400);
	});

	it("pointer routes use background CDP input without focusing QCut", async () => {
		const { focus, mockWindow, sendCommand, sendInputEvent } =
			createPointerWindow();
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow]);

		const click = await fetch("/api/claude/pointer/click", {
			method: "POST",
			body: JSON.stringify({ x: 120, y: 160 }),
		});
		const drag = await fetch("/api/claude/pointer/drag", {
			method: "POST",
			body: JSON.stringify({
				from: { x: 120, y: 600 },
				to: { x: 620, y: 600 },
			}),
		});
		const scroll = await fetch("/api/claude/pointer/scroll", {
			method: "POST",
			body: JSON.stringify({ x: 620, y: 400, deltaY: 320 }),
		});

		expect(click.status).toBe(200);
		expect(click.body.data).toEqual(
			expect.objectContaining({
				action: "click",
				input: "cdp-dispatch-mouse-event",
				inputMode: "background",
				windowFocused: false,
				x: 120,
				y: 160,
			})
		);
		expect(drag.status).toBe(200);
		expect(scroll.status).toBe(200);
		expect(scroll.body.data).toEqual(
			expect.objectContaining({ action: "scroll", deltaY: 320 })
		);
		expect(sendCommand.mock.calls.map(([, params]) => params.type)).toEqual(
			expect.arrayContaining([
				"mousePressed",
				"mouseReleased",
				"mouseMoved",
				"mouseWheel",
			])
		);
		expect(sendInputEvent).not.toHaveBeenCalled();
		expect(focus).not.toHaveBeenCalled();

		const hide = await fetch("/api/claude/pointer/hide", {
			method: "POST",
			body: JSON.stringify({}),
		});
		expect(hide.status).toBe(200);
		expect(hide.body.data.visible).toBe(false);
	});

	it("POST /api/claude/snapshot/fill proxies fill-by-ref requests", async () => {
		const executeJavaScript = vi.fn(async () => ({
			action: "fill",
			ref: "@e2",
			tagName: "input",
			role: "textbox",
			name: "Project name",
			value: "Updated title",
		}));
		const mockWindow = {
			webContents: {
				send: vi.fn(),
				executeJavaScript,
			},
		} as unknown as Electron.BrowserWindow;
		vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([mockWindow]);

		const res = await fetch("/api/claude/snapshot/fill", {
			method: "POST",
			body: JSON.stringify({ ref: "@e2", value: "Updated title" }),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.action).toBe("fill");
		expect(res.body.data.value).toBe("Updated title");
		const [script] = executeJavaScript.mock.calls[0] ?? [];
		expect(script).toContain('const targetRef = "@e2";');
		expect(script).toContain('const nextValue = "Updated title";');
		expect(script).toContain("const stableKey = state.keyByRef[targetRef];");
	});

	it("POST /api/claude/snapshot/click requires ref", async () => {
		const res = await fetch("/api/claude/snapshot/click", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(400);
		expect(res.body.success).toBe(false);
		expect(res.body.error).toContain("ref");
	});

	it("POST /api/claude/diagnostics/analyze requires message", async () => {
		const res = await fetch("/api/claude/diagnostics/analyze", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(400);
		expect(res.body.error).toContain("message");
	});

	it("POST /api/claude/diagnostics/analyze with valid input", async () => {
		const res = await fetch("/api/claude/diagnostics/analyze", {
			method: "POST",
			body: JSON.stringify({
				message: "ENOENT: no such file",
				context: "media import",
				timestamp: Date.now(),
			}),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.errorType).toBeDefined();
	});

	it("POST /api/claude/mcp/app validates html payload", async () => {
		const res = await fetch("/api/claude/mcp/app", {
			method: "POST",
			body: JSON.stringify({ toolName: "configure-media" }),
		});

		expect(res.status).toBe(400);
		expect(res.body.error).toContain("html");
	});

	it("POST /api/claude/mcp/app accepts valid payload", async () => {
		const res = await fetch("/api/claude/mcp/app", {
			method: "POST",
			body: JSON.stringify({
				toolName: "configure-media",
				html: "<html><body>Test</body></html>",
			}),
		});

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data.forwarded).toBe(false);
	});

	// -- Notifications ------------------------------------------------------

	it("GET /api/claude/notifications/status returns initial disabled state", async () => {
		const res = await fetch("/api/claude/notifications/status");

		expect(res.status).toBe(200);
		expect(res.body.success).toBe(true);
		expect(res.body.data).toEqual({
			enabled: false,
			sessionId: null,
		});
	});

	it("POST /api/claude/notifications/enable validates sessionId", async () => {
		const res = await fetch("/api/claude/notifications/enable", {
			method: "POST",
			body: JSON.stringify({}),
		});

		expect(res.status).toBe(400);
		expect(res.body.success).toBe(false);
		expect(res.body.error).toContain("sessionId");
	});

	it("notification routes support enable/disable/history flow", async () => {
		const enableRes = await fetch("/api/claude/notifications/enable", {
			method: "POST",
			body: JSON.stringify({ sessionId: "pty-test-1" }),
		});
		expect(enableRes.status).toBe(200);
		expect(enableRes.body.data).toEqual({
			enabled: true,
			sessionId: "pty-test-1",
		});

		const statusRes = await fetch("/api/claude/notifications/status");
		expect(statusRes.status).toBe(200);
		expect(statusRes.body.data.enabled).toBe(true);
		expect(statusRes.body.data.sessionId).toBe("pty-test-1");

		const historyRes = await fetch("/api/claude/notifications/history?limit=5");
		expect(historyRes.status).toBe(200);
		expect(historyRes.body.success).toBe(true);
		expect(Array.isArray(historyRes.body.data)).toBe(true);

		const disableRes = await fetch("/api/claude/notifications/disable", {
			method: "POST",
			body: JSON.stringify({}),
		});
		expect(disableRes.status).toBe(200);
		expect(disableRes.body.data).toEqual({
			enabled: false,
			sessionId: null,
		});
	});

	// -- Misc ---------------------------------------------------------------

	it("returns 404 for unknown routes", async () => {
		const res = await fetch("/api/claude/nonexistent");

		expect(res.status).toBe(404);
		expect(res.body.success).toBe(false);
	});

	it("all responses include timestamp", async () => {
		const res = await fetch("/api/claude/health");

		expect(res.body.timestamp).toBeTypeOf("number");
		expect(res.body.timestamp).toBeGreaterThan(0);
	});
});

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

describe("Claude HTTP Server - Auth", () => {
	it("accepts requests without token when QCUT_API_TOKEN is not set", async () => {
		delete process.env.QCUT_API_TOKEN;
		const res = await fetch("/api/claude/health");
		expect(res.status).toBe(200);
	});

	it("rejects console routes when QCUT_API_TOKEN is not configured", async () => {
		delete process.env.QCUT_API_TOKEN;
		recordConsoleEntry({
			level: "error",
			message: "Boom",
			timestamp: Date.now(),
		});

		const res = await fetch("/api/claude/console");
		expect(res.status).toBe(403);
		expect(res.body.error).toContain("QCUT_API_TOKEN");
	});

	it("rejects requests without auth token when QCUT_API_TOKEN is set", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		try {
			const res = await fetch("/api/claude/health");
			expect(res.status).toBe(401);
			expect(res.body.error).toBe("Unauthorized");
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});

	it("accepts requests with valid auth token", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		try {
			const res = await fetch("/api/claude/health", {
				headers: { Authorization: "Bearer test-secret-token" },
			});
			expect(res.status).toBe(200);
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});

	it("accepts console routes with a valid auth token", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		resetConsoleCaptureForTests();
		recordConsoleEntry({
			level: "error",
			message: "Boom",
			timestamp: Date.now(),
		});
		try {
			const res = await fetch("/api/claude/console", {
				headers: { Authorization: "Bearer test-secret-token" },
			});
			expect(res.status).toBe(200);
			expect(res.body.data.count).toBe(1);
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});

	it("rejects requests with wrong auth token", async () => {
		process.env.QCUT_API_TOKEN = "test-secret-token";
		try {
			const res = await fetch("/api/claude/health", {
				headers: { Authorization: "Bearer wrong-token" },
			});
			expect(res.status).toBe(401);
		} finally {
			delete process.env.QCUT_API_TOKEN;
		}
	});
});
