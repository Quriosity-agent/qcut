import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseCliArgs } from "../native-pipeline/cli/cli.js";
import {
	handleKeyboardCommand,
	handlePointerCommand,
	handleWindowsCommand,
	runPointerSequence,
	waitForEditorUi,
} from "../native-pipeline/cli/cli-handlers-pointer.js";
import { parseSessionLine } from "../native-pipeline/cli/cli-runner/session.js";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";

const BACKGROUND_POINTER_REQUIREMENT = {
	name: "state.pointer",
	minVersion: "1.1.0",
	feature: "Background pointer input",
	remediation:
		"Update QCut. Editors advertising state.pointer 1.0.0 can retry with --foreground.",
} as const;

const HTML5_DRAG_REQUIREMENT = {
	name: "state.pointer",
	minVersion: "1.2.0",
	feature: "HTML5 drag-and-drop",
	remediation:
		"Update QCut, or retry with --dnd auto so older editors fall back to a mouse drag.",
} as const;

function makeOptions({
	command,
	values = {},
}: {
	command: string;
	values?: Partial<CLIRunOptions>;
}): CLIRunOptions {
	return {
		command,
		outputDir: "./output",
		json: true,
		verbose: false,
		quiet: false,
		saveIntermediates: false,
		...values,
	};
}

function createClient() {
	const post = vi.fn(async () => ({ ok: true }));
	const requireCapability = vi.fn(async () => undefined);
	return {
		client: { post, requireCapability } as unknown as EditorApiClient,
		post,
		requireCapability,
	};
}

describe("editor pointer CLI handlers", () => {
	it("waits using a bounded interactive snapshot", async () => {
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@e7",
					name: "Ready to export",
					textPreview: "Ready to export",
					value: null,
				},
			],
		}));
		const client = { get } as unknown as EditorApiClient;
		const result = await waitForEditorUi({
			client,
			options: { text: "Ready", timeoutMs: 100 },
		});

		expect(result.success).toBe(true);
		expect(get).toHaveBeenCalledWith("/api/claude/snapshot", {
			interactive: "true",
			depth: "32",
			maxNodes: "8000",
			maxBytes: String(1024 * 1024),
		});
	});

	it("requires value waits to identify their input", async () => {
		const client = { get: vi.fn() } as unknown as EditorApiClient;
		const result = await waitForEditorUi({
			client,
			options: { value: "" },
		});

		expect(result.success).toBe(false);
		expect(result.error).toContain("require --ref");
	});

	it("parses one-shot and session pointer coordinates", () => {
		const oneShot = parseCliArgs([
			"editor:pointer:drag",
			"--from-ref",
			"@e12",
			"--to-x",
			"700",
			"--to-y",
			"0",
			"--foreground",
			"--force",
			"--duration-ms",
			"800",
			"--steps",
			"32",
		]);
		const session = parseSessionLine(
			"editor:pointer:scroll --x 0 --y 500 --delta-y -400",
			{ json: true }
		);

		expect(oneShot).toEqual(
			expect.objectContaining({
				fromRef: "@e12",
				toX: 700,
				toY: 0,
				foreground: true,
				force: true,
				durationMs: 800,
				steps: 32,
			})
		);
		expect(session).toEqual(
			expect.objectContaining({
				command: "editor:pointer:scroll",
				x: 0,
				y: 500,
				deltaY: -400,
			})
		);
	});

	it.each([
		"move",
		"hover",
		"click",
		"double-click",
		"right-click",
	])("routes pointer %s by snapshot ref", async (action) => {
		const { client, post, requireCapability } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: `editor:pointer:${action}`,
				values: { ref: "@e12" },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(`/api/claude/pointer/${action}`, {
			ref: "@e12",
			inputMode: "background",
		});
		expect(requireCapability).toHaveBeenCalledWith(
			BACKGROUND_POINTER_REQUIREMENT
		);
	});

	it("routes coordinate drag endpoints without losing zero coordinates", async () => {
		const { client, post, requireCapability } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: { fromX: 0, fromY: 700, toX: 800, toY: 700 },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/drag", {
			from: { x: 0, y: 700 },
			to: { x: 800, y: 700 },
			inputMode: "background",
			via: undefined,
			holdMs: 120,
			durationMs: 450,
			steps: 24,
			releaseDelayMs: 100,
		});
		expect(requireCapability).toHaveBeenCalledWith(
			BACKGROUND_POINTER_REQUIREMENT
		);
	});

	it("passes the HTML5 drag mode through and requires the newer pointer capability", async () => {
		const { client, post, requireCapability } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: { fromX: 0, fromY: 700, toX: 800, toY: 700, dnd: "html5" },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({ dnd: "html5", inputMode: "background" })
		);
		expect(requireCapability).toHaveBeenCalledWith(
			BACKGROUND_POINTER_REQUIREMENT
		);
		expect(requireCapability).toHaveBeenCalledWith(HTML5_DRAG_REQUIREMENT);
	});

	it("rejects invalid or foreground HTML5 drag modes before sending a request", async () => {
		const { client, post } = createClient();
		const invalid = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: { fromX: 0, fromY: 700, toX: 800, toY: 700, dnd: "native" },
			}),
		});
		expect(invalid.success).toBe(false);
		expect(invalid.error).toContain("--dnd must be one of");

		const foreground = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					fromX: 0,
					fromY: 700,
					toX: 800,
					toY: 700,
					dnd: "html5",
					foreground: true,
				},
			}),
		});
		expect(foreground.success).toBe(false);
		expect(foreground.error).toContain("--foreground");
		expect(post).not.toHaveBeenCalled();
	});

	it("parses --dnd for one-shot drags", () => {
		expect(
			parseCliArgs([
				"editor:pointer:drag",
				"--from-ref",
				"@e12",
				"--to-ref",
				"@e27",
				"--dnd",
				"html5",
			])
		).toEqual(expect.objectContaining({ dnd: "html5" }));
	});

	it("passes modifiers, buttons, and click counts through pointer clicks", async () => {
		const { client, post } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: {
					ref: "@e12",
					modifiers: "shift, cmd",
					button: "middle",
					clickCount: 3,
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@e12",
			inputMode: "background",
			modifiers: ["shift", "cmd"],
			button: "middle",
			clickCount: 3,
		});
	});

	it("rejects buttons and click counts on actions that cannot use them", async () => {
		const { client, post } = createClient();
		const hover = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:hover",
				values: { ref: "@e12", button: "middle" },
			}),
		});
		const rightClick = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:right-click",
				values: { ref: "@e12", clickCount: 2 },
			}),
		});
		const badButton = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { ref: "@e12", button: "back" },
			}),
		});

		expect(hover.success).toBe(false);
		expect(hover.error).toContain("--button only applies");
		expect(rightClick.success).toBe(false);
		expect(rightClick.error).toContain("--click-count only applies");
		expect(badButton.success).toBe(false);
		expect(badButton.error).toContain("--button must be one of");
		expect(post).not.toHaveBeenCalled();
	});

	it("passes buttons and modifiers through drags and modifiers through scrolls", async () => {
		const { client, post } = createClient();
		await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					fromX: 0,
					fromY: 700,
					toX: 800,
					toY: 700,
					button: "right",
					modifiers: "alt",
				},
			}),
		});
		await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:scroll",
				values: { x: 640, y: 360, deltaY: -120, modifiers: "ctrl" },
			}),
		});

		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({ button: "right", modifiers: ["alt"] })
		);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/scroll",
			expect.objectContaining({ deltaY: -120, modifiers: ["ctrl"] })
		);
	});

	it("reads pointer state and hit-tests a target without dispatching input", async () => {
		const get = vi.fn(async (path: string) => {
			if (path === "/api/claude/pointer/state") {
				return { visible: true, x: 10, y: 20, action: "idle" };
			}
			return {
				elements: [
					{
						ref: "@e12",
						bounds: { x: 100, y: 200, width: 40, height: 20 },
					},
				],
			};
		});
		const post = vi.fn(async () => ({
			action: "hit-test",
			hit: true,
			element: { testId: "timeline-element" },
		}));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const state = await handlePointerCommand({
			client,
			options: makeOptions({ command: "editor:pointer:state" }),
		});
		const hit = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:hit-test",
				values: { ref: "@e12" },
			}),
		});
		const hitByCoordinates = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:hit-test",
				values: { x: 388, y: 879 },
			}),
		});

		expect(state.success).toBe(true);
		expect(state.data).toEqual(expect.objectContaining({ action: "idle" }));
		expect(hit.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hit-test", {
			x: 120,
			y: 210,
		});
		expect(hitByCoordinates.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hit-test", {
			x: 388,
			y: 879,
		});
	});

	it("rejects a malformed --click-count instead of treating it as omitted", async () => {
		const oneShot = parseCliArgs([
			"editor:pointer:click",
			"--ref",
			"@e12",
			"--click-count",
			"nope",
		]);
		expect(Number.isNaN(oneShot.clickCount)).toBe(true);
		const session = parseSessionLine(
			"editor:pointer:click --ref @e12 --click-count nope",
			makeOptions({ command: "editor:pointer:click", values: {} })
		);
		expect(Number.isNaN(session?.clickCount)).toBe(true);
		expect(
			parseCliArgs(["editor:pointer:click", "--ref", "@e12"]).clickCount
		).toBeUndefined();

		const { client } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { ref: "@e12", clickCount: Number.NaN },
			}),
		});
		expect(result.success).toBe(false);
		expect(result.error).toContain("--click-count must be 1, 2, or 3");
	});

	it("forwards --drag-start-timeout-ms to the drag request and rejects negatives", async () => {
		const { client, post } = createClient();
		const forwarded = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					fromX: 10,
					fromY: 20,
					toX: 30,
					toY: 40,
					dragStartTimeoutMs: 50,
				},
			}),
		});
		expect(forwarded.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({ dragStartTimeoutMs: 50 })
		);

		const rejected = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					fromX: 10,
					fromY: 20,
					toX: 30,
					toY: 40,
					dragStartTimeoutMs: -1,
				},
			}),
		});
		expect(rejected.success).toBe(false);
		expect(rejected.error).toContain("--drag-start-timeout-ms");
	});

	it("parses --drag-start-timeout-ms for one-shot and session drags", () => {
		expect(
			parseCliArgs([
				"editor:pointer:drag",
				"--from-ref",
				"@e1",
				"--to-ref",
				"@e2",
				"--drag-start-timeout-ms",
				"50",
			]).dragStartTimeoutMs
		).toBe(50);
		expect(
			parseSessionLine(
				"editor:pointer:drag --from-ref @e1 --to-ref @e2 --drag-start-timeout-ms 75",
				makeOptions({ command: "editor:pointer:drag", values: {} })
			)?.dragStartTimeoutMs
		).toBe(75);
	});

	it("parses --modifiers, --button, and --click-count for one-shot pointer commands", () => {
		expect(
			parseCliArgs([
				"editor:pointer:click",
				"--ref",
				"@e12",
				"--modifiers",
				"shift,cmd",
				"--button",
				"middle",
				"--click-count",
				"3",
			])
		).toEqual(
			expect.objectContaining({
				modifiers: "shift,cmd",
				button: "middle",
				clickCount: 3,
			})
		);
	});

	it("drops local files on a target and requires the HTML5 capability", async () => {
		const directory = mkdtempSync(join(tmpdir(), "qcut-drop-files-"));
		const stillPath = join(directory, "still.png");
		writeFileSync(stillPath, "png");
		try {
			const { client, post, requireCapability } = createClient();
			const result = await handlePointerCommand({
				client,
				options: makeOptions({
					command: "editor:pointer:drop-files",
					values: { x: 300, y: 200, files: `${stillPath}, ` },
				}),
			});
			expect(result.success).toBe(true);
			expect(post).toHaveBeenCalledWith("/api/claude/pointer/drop-files", {
				x: 300,
				y: 200,
				files: [stillPath],
				inputMode: "background",
			});
			expect(requireCapability).toHaveBeenCalledWith(HTML5_DRAG_REQUIREMENT);

			const missing = await handlePointerCommand({
				client,
				options: makeOptions({
					command: "editor:pointer:drop-files",
					values: { x: 300, y: 200, files: join(directory, "nope.png") },
				}),
			});
			expect(missing.success).toBe(false);
			expect(missing.error).toContain("Dropped file not found");

			const foreground = await handlePointerCommand({
				client,
				options: makeOptions({
					command: "editor:pointer:drop-files",
					values: { x: 300, y: 200, files: stillPath, foreground: true },
				}),
			});
			expect(foreground.success).toBe(false);
			expect(foreground.error).toContain("--foreground");
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it("resolves semantic, normalized, and ref waypoints in --via", async () => {
		const get = vi.fn(async () => ({
			viewport: { width: 1200, height: 800 },
			elements: [],
		}));
		const post = vi.fn(async () => ({ action: "drag" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					fromX: 0,
					fromY: 700,
					toX: 800,
					toY: 700,
					via: JSON.stringify([
						{ normalizedX: 0.5, normalizedY: 0.25 },
						{ ref: "@e3" },
						{ x: 10, y: 20 },
					]),
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({
				via: [{ x: 600, y: 200 }, { ref: "@e3" }, { x: 10, y: 20 }],
			})
		);
	});

	it("passes --key-events through keyboard type", async () => {
		const { client, post } = createClient();
		await handleKeyboardCommand({
			client,
			options: makeOptions({
				command: "editor:keyboard:type",
				values: { text: "hi", keyEvents: true },
			}),
		});
		expect(post).toHaveBeenCalledWith("/api/claude/keyboard/type", {
			text: "hi",
			intervalMs: undefined,
			inputMode: "background",
			keyEvents: true,
		});
	});

	it("keeps pointer flags in session mode", () => {
		const session = parseSessionLine(
			"editor:pointer:drag --from-ref @e1 --to-ref @e2 --dnd html5 --modifiers shift --button right --steps 12 --hold-ms 50 --no-verify --foreground",
			{ json: true }
		);
		expect(session).toEqual(
			expect.objectContaining({
				command: "editor:pointer:drag",
				fromRef: "@e1",
				toRef: "@e2",
				dnd: "html5",
				modifiers: "shift",
				button: "right",
				steps: 12,
				holdMs: 50,
				verify: false,
				foreground: true,
			})
		);
		const typed = parseSessionLine(
			"editor:keyboard:type --text hello --key-events --interval-ms 20",
			{ json: true }
		);
		expect(typed).toEqual(
			expect.objectContaining({
				keyEvents: true,
				intervalMs: 20,
				text: "hello",
			})
		);
		const drop = parseSessionLine(
			"editor:pointer:drop-files --files ./a.png,./b.mp4 --target panel.media --click-count 2",
			{ json: true }
		);
		expect(drop).toEqual(
			expect.objectContaining({
				files: "./a.png,./b.mp4",
				target: "panel.media",
				clickCount: 2,
			})
		);
	});

	it("scopes pointer, keyboard, and probe requests to --window-id", async () => {
		const get = vi.fn(async () => ({ visible: true, x: 1, y: 2 }));
		const post = vi.fn(async () => ({ ok: true }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { ref: "@e12", windowId: 2 },
			}),
		});
		await handleKeyboardCommand({
			client,
			options: makeOptions({
				command: "editor:keyboard:press",
				values: { keys: "Enter", windowId: 2 },
			}),
		});
		await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:hit-test",
				values: { x: 5, y: 6, windowId: 2 },
			}),
		});
		await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:state",
				values: { windowId: 2 },
			}),
		});

		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/click",
			expect.objectContaining({ ref: "@e12", windowId: 2 })
		);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/keyboard/press",
			expect.objectContaining({ keys: ["Enter"], windowId: 2 })
		);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hit-test", {
			x: 5,
			y: 6,
			windowId: 2,
		});
		expect(get).toHaveBeenCalledWith("/api/claude/pointer/state", {
			windowId: "2",
		});
	});

	it("lists windows and parses --window-id in one-shot and session modes", async () => {
		const get = vi.fn(async () => ({ count: 1, windows: [{ id: 1 }] }));
		const client = { get } as unknown as EditorApiClient;
		const result = await handleWindowsCommand({
			client,
			options: { command: "editor:windows" },
		});
		expect(result.success).toBe(true);
		expect(get).toHaveBeenCalledWith("/api/claude/windows");
		expect(
			parseCliArgs(["editor:pointer:click", "--ref", "@e1", "--window-id", "3"])
		).toEqual(expect.objectContaining({ windowId: 3 }));
		expect(
			parseSessionLine("editor:pointer:hit-test --x 1 --y 2 --window-id 4", {
				json: true,
			})
		).toEqual(expect.objectContaining({ windowId: 4 }));
	});

	/** 问题 12 (2026-11-14): `editor windows` showed `focused: false` and nothing could raise it. */
	it("brings a window to the front with editor windows focus", async () => {
		const post = vi.fn(async () => ({
			window: { id: 2, focused: true },
			restored: false,
		}));
		const client = { post } as unknown as EditorApiClient;

		const first = await handleWindowsCommand({
			client,
			options: parseCliArgs(["editor", "windows", "focus"]),
		});
		expect(first).toEqual({
			success: true,
			data: { window: { id: 2, focused: true }, restored: false },
		});
		expect(post).toHaveBeenLastCalledWith("/api/claude/windows/focus", {});

		await handleWindowsCommand({
			client,
			options: parseCliArgs(["editor:windows:focus", "--window-id", "2"]),
		});
		expect(post).toHaveBeenLastCalledWith("/api/claude/windows/focus", {
			windowId: 2,
		});

		// An id that was given but cannot be one is not "the first window".
		post.mockClear();
		for (const windowId of [0, -1, 1.5]) {
			const refused = await handleWindowsCommand({
				client,
				options: { command: "editor:windows:focus", windowId },
			});
			expect(refused.success).toBe(false);
			expect(refused.error).toContain("--window-id must be a positive whole");
		}
		// Text that is not a number survives both parsers as NaN and is
		// refused the same way; an omitted id is still "the first window".
		const oneShot = parseCliArgs([
			"editor",
			"windows",
			"focus",
			"--window-id",
			"nope",
		]);
		expect(oneShot.windowId).toBeNaN();
		const inSession = parseSessionLine(
			"editor:windows:focus --window-id nope",
			{
				json: true,
			}
		);
		expect(inSession.windowId).toBeNaN();
		for (const options of [oneShot, inSession]) {
			const refused = await handleWindowsCommand({ client, options });
			expect(refused.success).toBe(false);
			expect(refused.error).toContain("--window-id must be a positive whole");
		}
		expect(post).not.toHaveBeenCalled();
		expect(
			parseSessionLine("editor:windows:focus", { json: true }).windowId
		).toBeUndefined();

		const unknown = await handleWindowsCommand({
			client,
			options: { command: "editor:windows:raise" },
		});
		expect(unknown.success).toBe(false);
		expect(unknown.error).toContain("Unknown windows action: raise");
	});

	it("drags flattened interactive list items by semantic index", async () => {
		const before = [
			{
				ref: "@e1",
				parentRef: null,
				role: "button",
				tagName: "button",
				name: "Reorder Main",
				testId: "timeline-track-reorder",
				bounds: { x: 10, y: 100, width: 24, height: 24 },
			},
			{
				ref: "@e2",
				parentRef: null,
				role: "button",
				tagName: "button",
				name: "Reorder Titles",
				testId: "timeline-track-reorder",
				bounds: { x: 10, y: 130, width: 24, height: 24 },
			},
		];
		const after = [
			{
				...before[1],
				ref: "@e1",
				bounds: { x: 10, y: 100, width: 24, height: 24 },
			},
			{
				...before[0],
				ref: "@e2",
				bounds: { x: 10, y: 130, width: 24, height: 24 },
			},
		];
		const get = vi
			.fn()
			.mockResolvedValueOnce({ elements: before })
			.mockResolvedValueOnce({ elements: after });
		const post = vi.fn(async () => ({ action: "drag" }));
		const requireCapability = vi.fn(async () => undefined);
		const client = {
			get,
			post,
			requireCapability,
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: { fromRef: "@e2", toIndex: 0, verify: true },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({
				from: { ref: "@e2" },
				to: { x: 22, y: 104.8 },
			})
		);
	});

	it("excludes distant lookalike controls from a flattened list", async () => {
		const taskButton = {
			ref: "@task",
			parentRef: null,
			role: "button",
			tagName: "button",
			name: "Task center",
			testId: null,
			bounds: { x: 12, y: 10, width: 28, height: 28 },
		};
		const tracks = ["Main", "Titles", "Probe"].map((name, index) => ({
			ref: `@track-${index}`,
			parentRef: null,
			role: "button",
			tagName: "button",
			name: `Reorder ${name}`,
			testId: null,
			bounds: { x: 10, y: 100 + index * 30, width: 24, height: 24 },
		}));
		const after = [
			taskButton,
			{ ...tracks[0], ref: "@after-main", bounds: { ...tracks[0].bounds } },
			{ ...tracks[2], ref: "@after-probe", bounds: { ...tracks[1].bounds } },
			{ ...tracks[1], ref: "@after-titles", bounds: { ...tracks[2].bounds } },
		];
		const get = vi
			.fn()
			.mockResolvedValueOnce({ elements: [taskButton, ...tracks] })
			.mockResolvedValueOnce({ elements: after });
		const post = vi.fn(async () => ({ action: "drag" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: { fromRef: "@track-2", toIndex: 1, verify: true },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({ to: { x: 22, y: 134.8 } })
		);
	});

	it("routes keyboard chords and typed text", async () => {
		const { client, post } = createClient();
		const press = await handleKeyboardCommand({
			client,
			options: makeOptions({
				command: "editor:keyboard:press",
				values: { keys: "META,A", intervalMs: 25 },
			}),
		});
		const type = await handleKeyboardCommand({
			client,
			options: makeOptions({
				command: "editor:keyboard:type",
				values: { text: "QCut automation", intervalMs: 10 },
			}),
		});

		expect(press.success).toBe(true);
		expect(type.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/keyboard/press", {
			keys: ["META", "A"],
			intervalMs: 25,
			inputMode: "background",
		});
		expect(post).toHaveBeenCalledWith("/api/claude/keyboard/type", {
			text: "QCut automation",
			intervalMs: 10,
			inputMode: "background",
		});
	});

	it("executes a pointer and keyboard action sequence in order", async () => {
		const { client, post } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: {
					actions: JSON.stringify([
						{ action: "click", ref: "@e1" },
						{ action: "press", keys: ["META", "A"] },
						{ action: "type", text: "replacement" },
					]),
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(result.data).toEqual(expect.objectContaining({ actionCount: 3 }));
		expect(post.mock.calls.map(([url]) => url)).toEqual([
			"/api/claude/pointer/click",
			"/api/claude/keyboard/press",
			"/api/claude/keyboard/type",
		]);
	});

	it("waits for sequence postconditions after dispatching the action", async () => {
		const callOrder: string[] = [];
		let clicked = false;
		const post = vi.fn(async () => {
			callOrder.push("click");
			clicked = true;
			return { action: "click" };
		});
		const get = vi.fn(async () => {
			callOrder.push("snapshot");
			return {
				elements: clicked
					? [
							{
								ref: "@ready",
								testId: "animation-panel",
								bounds: { x: 10, y: 10, width: 100, height: 30 },
							},
						]
					: [],
			};
		});
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: {
					actions: JSON.stringify([
						{
							action: "click",
							ref: "@text-animation",
							waitFor: "testid:animation-panel",
						},
					]),
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(callOrder).toEqual(["click", "snapshot"]);
	});

	it("hides the pointer in a sequence and writes a default labeled event track", async () => {
		const tempDir = mkdtempSync(join(tmpdir(), "qcut-pointer-sequence-"));
		const recordingPath = join(tempDir, "promo.mp4");
		const expectedTrackPath = join(tempDir, "promo.pointer.json");
		const post = vi.fn(async (url: string) => {
			if (url.endsWith("/start")) return { captureStartedAt: Date.now() };
			if (url.endsWith("/stop")) return { filePath: recordingPath };
			if (url.endsWith("/hide")) return { action: "hidden", visible: false };
			throw new Error(`Unexpected POST ${url}`);
		});
		const client = { post } as unknown as EditorApiClient;

		try {
			const result = await handlePointerCommand({
				client,
				options: makeOptions({
					command: "editor:pointer:sequence",
					values: {
						actions: JSON.stringify([
							{
								action: "hide",
								label: "Clean outro",
								chapter: "outro",
							},
						]),
						record: recordingPath,
					},
				}),
			});
			const data = result.data as { eventTrack?: string };
			const track = JSON.parse(readFileSync(expectedTrackPath, "utf8"));

			expect(result.success).toBe(true);
			expect(data.eventTrack).toBe(expectedTrackPath);
			expect(track.events[0]).toEqual(
				expect.objectContaining({
					action: "hide",
					label: "Clean outro",
					chapter: "outro",
					success: true,
				})
			);
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});

	it("scopes sequence value waits to the most recently clicked ref", async () => {
		const post = vi.fn(async () => ({ ok: true }));
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@input",
					name: "Search",
					value: "QCut",
					bounds: { x: 10, y: 10, width: 100, height: 30 },
				},
			],
		}));
		const client = {
			post,
			get,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: {
					actions: JSON.stringify([
						{ action: "click", ref: "@input" },
						{ action: "type", text: "QCut" },
						{ action: "wait", value: "QCut" },
					]),
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(get).toHaveBeenCalled();
	});

	it("routes wheel deltas at an optional target", async () => {
		const { client, post, requireCapability } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:scroll",
				values: { ref: "@e20", deltaY: 400 },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/scroll", {
			ref: "@e20",
			inputMode: "background",
			deltaY: 400,
		});
		expect(requireCapability).toHaveBeenCalledWith(
			BACKGROUND_POINTER_REQUIREMENT
		);
	});

	it("resolves semantic targets and scales pointer animation speed", async () => {
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@text-tab",
					testId: "text-panel-tab",
					bounds: { x: 20, y: 30, width: 40, height: 40 },
				},
			],
		}));
		const post = vi.fn(async () => ({ action: "click" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { target: "panel.text", speed: 2 },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@text-tab",
			inputMode: "background",
			durationMs: 110,
		});
	});

	it("waits for requested state after the pointer action", async () => {
		let clicked = false;
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@text-tab",
					testId: "text-panel-tab",
					bounds: { x: 20, y: 30, width: 40, height: 40 },
				},
				...(clicked
					? [
							{
								ref: "@add-text",
								testId: "text-overlay-button",
								bounds: { x: 80, y: 120, width: 100, height: 60 },
							},
						]
					: []),
			],
		}));
		const post = vi.fn(async () => {
			clicked = true;
			return { action: "click" };
		});
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: {
					target: "panel.text",
					waitFor: "text.add",
					timeoutMs: 100,
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@text-tab",
			inputMode: "background",
		});
		expect(get).toHaveBeenCalledTimes(2);
	});

	it("resolves semantic timeline play without a raw test id", async () => {
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@play",
					testId: "timeline-play-button",
					bounds: { x: 400, y: 700, width: 32, height: 32 },
				},
			],
		}));
		const post = vi.fn(async () => ({ action: "click" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { target: "timeline.play" },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@play",
			inputMode: "background",
		});
	});

	it("resolves text animation preset targets from phase and preset id", async () => {
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@wave",
					testId: "text-animation-card-loop-wave",
					bounds: { x: 940, y: 330, width: 90, height: 72 },
				},
			],
		}));
		const post = vi.fn(async () => ({ action: "click" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { target: "text.animation.loop.wave" },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@wave",
			inputMode: "background",
		});
	});

	it("waits for canonical preview frame readiness", async () => {
		const get = vi.fn(async () => ({
			version: 1,
			timestamp: Date.now(),
			state: {
				editor: {
					initialization: {
						isInitializing: false,
						isPanelsReady: true,
					},
					preview: {
						panelMounted: true,
						canvasMounted: true,
						ready: true,
						reason: null,
						loading: false,
						activeVideoMediaIds: ["video-1"],
						nativeCompositionStatus: "idle",
						lastPresentedAt: Date.now(),
						videos: [],
					},
				},
			},
		}));
		const client = { get } as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:wait-for",
				values: { target: "preview.frame-ready", timeoutMs: 100 },
			}),
		});

		expect(result.success).toBe(true);
		expect(get).toHaveBeenCalledWith("/api/claude/state", {
			include: "timeline,playhead,media,editor,project",
		});
	});

	it.each([
		"mkv",
		"webm",
		null,
	])("preserves the event track and existing MP4 when the recorder returns %s", async (extension) => {
		const dir = mkdtempSync(join(tmpdir(), "pointer-capture-"));
		const record = join(dir, "sequence.mp4");
		const filePath = extension ? join(dir, `original.${extension}`) : null;
		const post = vi.fn(async (url: string) =>
			url.endsWith("/stop")
				? { success: true, filePath }
				: { captureStartedAt: Date.now() }
		);
		try {
			writeFileSync(record, "previous");
			if (filePath) writeFileSync(filePath, "original");
			const result = await handlePointerCommand({
				client: { post } as unknown as EditorApiClient,
				options: makeOptions({
					command: "editor:pointer:sequence",
					values: {
						actions: JSON.stringify([{ action: "sleep", durationMs: 0 }]),
						record,
					},
				}),
			});
			expect(result.success).toBe(false);
			expect(result.error).toContain(filePath ?? "no output file");
			expect(readFileSync(record, "utf8")).toBe("previous");
			if (filePath) expect(readFileSync(filePath, "utf8")).toBe("original");
			const track = JSON.parse(
				readFileSync(join(dir, "sequence.pointer.json"), "utf8")
			);
			expect(track.events[0]).toMatchObject({ action: "sleep", success: true });
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it("keeps capture padding in recording metadata", async () => {
		const captureStartedAt = Date.now();
		const post = vi.fn(async (url: string) => {
			if (url.endsWith("/start")) return { captureStartedAt };
			if (url.endsWith("/stop"))
				return { filePath: "/tmp/qcut-pointer-padding.mp4" };
			throw new Error(`Unexpected POST ${url}`);
		});
		const client = { post } as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: {
					actions: JSON.stringify([{ action: "sleep", durationMs: 0 }]),
					record: "/tmp/qcut-pointer-padding.mp4",
					recordingQuality: "4k",
					prerollMs: 5,
					postrollMs: 5,
				},
			}),
		});
		const data = result.data as {
			capture: {
				expectedDurationMs: number;
				prerollMs: number;
				postrollMs: number;
			};
		};

		expect(result.success).toBe(true);
		expect(data.capture.prerollMs).toBe(5);
		expect(data.capture.postrollMs).toBe(5);
		expect(data.capture.expectedDurationMs).toBeGreaterThanOrEqual(10);
		expect(post).toHaveBeenCalledWith("/api/claude/screen-recording/start", {
			captureMode: "editor",
			fileName: "qcut-pointer-padding.mp4",
			recordingQuality: "4k",
		});
	});

	it("converts normalized viewport coordinates", async () => {
		const get = vi.fn(async () => ({
			viewport: { width: 1200, height: 800 },
			elements: [],
		}));
		const post = vi.fn(async () => ({ action: "move" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:move",
				values: { normalizedX: 0.5, normalizedY: 0.25 },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/move", {
			x: 600,
			y: 200,
			inputMode: "background",
		});
	});

	it("drags the playhead along the ruler scale for --to-time", async () => {
		let dragged = false;
		const rulerLabel = (time: number) => ({
			ref: `@label-${time}`,
			testId: null,
			textPreview: `${time}s`,
			bounds: { x: 200 + time * 50, y: 760, width: 14, height: 10 },
		});
		const get = vi.fn(async (url: string, query?: Record<string, string>) => {
			if (url === "/api/claude/navigator/projects") {
				return { activeProjectId: "project-1" };
			}
			if (url === "/api/claude/snapshot" && query?.interactive === "false") {
				return {
					elements: [
						rulerLabel(0),
						rulerLabel(5),
						rulerLabel(10),
						// A stray "5s" badge in another row must not skew the fit.
						{
							ref: "@badge",
							testId: null,
							textPreview: "5s",
							bounds: { x: 900, y: 120, width: 14, height: 10 },
						},
					],
				};
			}
			if (url === "/api/claude/snapshot") {
				return {
					elements: [
						{
							ref: "@playhead",
							testId: "timeline-playhead",
							bounds: {
								x: dragged ? 349 : 199,
								y: 300,
								width: 2,
								height: 200,
							},
						},
					],
				};
			}
			throw new Error(`Unexpected GET ${url}`);
		});
		const post = vi.fn(async (url: string) => {
			if (url === "/api/claude/pointer/drag") dragged = true;
			return { url };
		});
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					from: "timeline.playhead",
					toTime: 3,
					projectId: "project-1",
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/pointer/drag",
			expect.objectContaining({
				from: { x: 200, y: 765 },
				to: { x: 350, y: 765 },
				dnd: "mouse",
			})
		);
		expect(post.mock.calls.map(([url]) => url)).not.toContain(
			"/api/claude/timeline/project-1/playback"
		);
		expect(result.data).toEqual(
			expect.objectContaining({
				method: "drag",
				achievedTime: 3,
				calibration: expect.objectContaining({
					pixelsPerSecond: 50,
					originX: 200,
					labelCount: 3,
				}),
			})
		);
	});

	it("seeks through the API when --seek-mode api is requested", async () => {
		const get = vi.fn(async (url: string) => {
			if (url === "/api/claude/navigator/projects") {
				return { activeProjectId: "project-1" };
			}
			return {
				elements: [
					{
						ref: "@playhead",
						testId: "timeline-playhead",
						bounds: { x: 100, y: 300, width: 2, height: 200 },
					},
				],
			};
		});
		const post = vi.fn(async (url: string) => ({ url }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					from: "timeline.playhead",
					toTime: 4,
					projectId: "project-1",
					seekMode: "api",
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/timeline/project-1/playback",
			{ action: "seek", time: 4 }
		);
		expect(result.data).toEqual(
			expect.objectContaining({ method: "api-seek" })
		);
		expect(
			get.mock.calls.some(([, query]) => query?.interactive === "false")
		).toBe(false);
	});

	it("parses --no-checked and --seek-mode in one-shot and session modes", () => {
		expect(
			parseCliArgs(["editor:snapshot:check", "--ref", "@e4", "--no-checked"])
		).toEqual(expect.objectContaining({ checked: false }));
		expect(
			parseCliArgs(["editor:snapshot:check", "--ref", "@e4", "--checked"])
		).toEqual(expect.objectContaining({ checked: true }));
		expect(
			parseSessionLine("editor:snapshot:check --ref @e4 --no-checked", {
				json: true,
			})
		).toEqual(expect.objectContaining({ checked: false }));
		expect(
			parseSessionLine(
				"editor:pointer:drag --from timeline.playhead --to-time 2 --seek-mode api",
				{ json: true }
			)
		).toEqual(expect.objectContaining({ toTime: 2, seekMode: "api" }));
	});

	it("separates semantic playhead seek from its display-only animation", async () => {
		let sought = false;
		const get = vi.fn(async (url: string) => {
			if (url === "/api/claude/navigator/projects") {
				return { activeProjectId: "project-1" };
			}
			if (url === "/api/claude/snapshot") {
				return {
					elements: [
						{
							ref: "@playhead",
							testId: "timeline-playhead",
							bounds: {
								x: sought ? 500 : 100,
								y: 300,
								width: 2,
								height: 200,
							},
						},
					],
				};
			}
			throw new Error(`Unexpected GET ${url}`);
		});
		const post = vi.fn(async (url: string) => {
			if (url.includes("/playback")) sought = true;
			return { url };
		});
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:drag",
				values: {
					from: "timeline.playhead",
					toTime: 12,
					projectId: "project-1",
				},
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/timeline/project-1/playback",
			{ action: "seek", time: 12 }
		);
		expect(post.mock.calls.map(([url]) => url)).not.toContain(
			"/api/claude/pointer/drag"
		);
		expect(result.data).toEqual(
			expect.objectContaining({
				animation: expect.objectContaining({ type: "display-only" }),
			})
		);
	});

	it("routes explicit foreground input without changing the target", async () => {
		const { client, post, requireCapability } = createClient();
		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { ref: "@e12", foreground: true },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@e12",
			inputMode: "foreground",
		});
		expect(requireCapability).not.toHaveBeenCalled();
	});

	it.each([
		["text.add", "text-overlay-button"],
		[
			"text.animation.entrance.typewriter-cursor",
			"text-animation-card-entrance-typewriter-cursor",
		],
	])("resolves semantic text target %s", async (target, testId) => {
		const get = vi.fn(async () => ({
			elements: [
				{
					ref: "@text-target",
					testId,
					bounds: { x: 100, y: 200, width: 80, height: 40 },
				},
			],
		}));
		const post = vi.fn(async () => ({ action: "click" }));
		const client = {
			get,
			post,
			requireCapability: vi.fn(async () => undefined),
		} as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { target },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/click", {
			ref: "@text-target",
			inputMode: "background",
		});
	});

	it("supports hiding the virtual pointer inside a sequence", async () => {
		const post = vi.fn(async () => ({ action: "hidden" }));
		const client = { post } as unknown as EditorApiClient;

		const result = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: { actions: JSON.stringify([{ action: "hide" }]) },
			}),
		});

		expect(result.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hide", {});
	});

	it("rejects background input when the running editor is too old", async () => {
		const { client, post, requireCapability } = createClient();
		requireCapability.mockRejectedValue(
			new Error(
				"Background pointer input requires QCut capability 'state.pointer' 1.1.0+"
			)
		);

		await expect(
			handlePointerCommand({
				client,
				options: makeOptions({
					command: "editor:pointer:click",
					values: { ref: "@e12" },
				}),
			})
		).rejects.toThrow("state.pointer");
		expect(post).not.toHaveBeenCalled();
	});

	it("rejects ambiguous and partial pointer targets before sending a request", async () => {
		const { client, post } = createClient();

		const ambiguous = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:click",
				values: { ref: "@e12", x: 100, y: 200 },
			}),
		});
		const partialScroll = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:scroll",
				values: { x: 100, deltaY: 400 },
			}),
		});

		expect(ambiguous.success).toBe(false);
		expect(ambiguous.error).toContain("either --ref or coordinates");
		expect(partialScroll.success).toBe(false);
		expect(partialScroll.error).toContain("both --x");
		expect(post).not.toHaveBeenCalled();
	});

	it("routes hide and validates incomplete targets", async () => {
		const { client, post, requireCapability } = createClient();
		const hideResult = await handlePointerCommand({
			client,
			options: makeOptions({ command: "editor:pointer:hide" }),
		});
		expect(hideResult.success).toBe(true);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hide", {});
		expect(requireCapability).not.toHaveBeenCalled();

		const invalidResult = await handlePointerCommand({
			client,
			options: makeOptions({
				command: "editor:pointer:move",
				values: { x: 100 },
			}),
		});
		expect(invalidResult.success).toBe(false);
		expect(invalidResult.error).toContain("both --x");
	});
});

it("protects legacy editors from a named hide clearing every pointer", async () => {
	const post = vi.fn();
	const requireCapability = vi
		.fn()
		.mockRejectedValue(new Error("Unsupported version"));
	const client = { post, requireCapability } as unknown as EditorApiClient;
	const options = parseCliArgs(["editor:pointer:hide", "--pointer-id", "剪辑"]);
	await expect(handlePointerCommand({ client, options })).rejects.toThrow(
		"Unsupported version"
	);
	expect(requireCapability).toHaveBeenCalledWith(
		expect.objectContaining({ name: "state.pointer", minVersion: "1.3.0" })
	);
	expect(post).not.toHaveBeenCalled();
});

describe("pointer scope preflight", () => {
	it.each([
		{ action: "swarm", value: "bogus" },
		{ action: "hide", value: "0" },
		{ action: "click", value: "1.5" },
		{ action: "sequence", value: "-1" },
		{ action: "state", value: "" },
	])("rejects an invalid window before $action", async ({ action, value }) => {
		const { client, post, requireCapability } = createClient();
		const options = parseCliArgs([
			"editor:pointer:" + action,
			"--window-id=" + value,
			"--pointer-id",
			"Cut",
			"--data",
			"[]",
			"--actions",
			'[{"action":"hide"}]',
		]);
		const result = await handlePointerCommand({ client, options });
		expect(result).toMatchObject({
			success: false,
			error: expect.stringContaining("--window-id"),
		});
		expect(requireCapability).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
	});
	it("also rejects an invalid window for keyboard actions", async () => {
		const { client, post, requireCapability } = createClient();
		const options = parseCliArgs([
			"editor:keyboard:press",
			"--keys",
			"Enter",
			"--window-id",
			"bad",
		]);
		expect((await handleKeyboardCommand({ client, options })).success).toBe(
			false
		);
		expect(post).not.toHaveBeenCalled();
		expect(requireCapability).not.toHaveBeenCalled();
	});
	it("gates a window-only hide on support for scoped hide", async () => {
		const { client, post, requireCapability } = createClient();
		requireCapability.mockRejectedValue(new Error("Unsupported version"));
		await expect(
			handlePointerCommand({
				client,
				options: parseCliArgs(["editor:pointer:hide", "--window-id", "3"]),
			})
		).rejects.toThrow("Unsupported version");
		expect(post).not.toHaveBeenCalled();
	});
	it.each([
		{ pointerId: "Cut", action: { action: "hide" } },
		{ windowId: 3, action: { type: "hide" } },
		{
			action: { action: "swarm", pointers: [{ pointerId: "Mix", x: 2, y: 3 }] },
		},
	])("checks the full sequence before recording or dispatch (%#)", async ({
		action,
		...scope
	}) => {
		const { client, post, requireCapability } = createClient();
		requireCapability.mockRejectedValue(new Error("Unsupported version"));
		const options = makeOptions({
			command: "editor:demo:run",
			values: {
				...scope,
				record: "preflight.mp4",
				actions: JSON.stringify([{ action: "move", x: 1, y: 2 }, action]),
			},
		});
		await expect(runPointerSequence({ client, options })).rejects.toThrow(
			"Unsupported version"
		);
		expect(requireCapability).toHaveBeenCalledWith(
			expect.objectContaining({ name: "state.pointer", minVersion: "1.3.0" })
		);
		expect(post).not.toHaveBeenCalled();
	});
	it("uses the sequence scope and honors per-action pointer overrides", async () => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				pointerId: "Cut",
				windowId: 3,
				actions: JSON.stringify([
					{ action: "hide" },
					{ action: "hide", pointerId: "Mix" },
				]),
			},
		});
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(requireCapability).toHaveBeenCalledTimes(1);
		expect(post).toHaveBeenNthCalledWith(1, "/api/claude/pointer/hide", {
			pointerId: "Cut",
			windowId: 3,
		});
		expect(post).toHaveBeenNthCalledWith(2, "/api/claude/pointer/hide", {
			pointerId: "Mix",
			windowId: 3,
		});
	});
});

describe("swarm sequence timing", () => {
	const pointers = [{ pointerId: "Cut", x: 20, y: 30 }];
	it.each([
		{ durationMs: 5000, speed: 0.5 },
		{ durationMs: 5000 },
		{ durationMs: -1 },
		{ durationMs: "bad" },
		{ durationMs: null },
		{ speed: 0 },
		{ speed: 0.01 },
	])("rejects invalid timing before any input or recording (%#)", async (step) => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				record: "preflight.mp4",
				speed: 0.5,
				actions: JSON.stringify([
					{ action: "hide" },
					{ action: "swarm", pointers, ...step },
				]),
			},
		});
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(false);
		expect(result.error).toMatch(step.speed === 0 ? /speed/ : /5000/);
		expect(requireCapability).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
	});
	it("respects step speed, sequence speed, the upper bound and instant movement", async () => {
		const { client, post } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				speed: 0.5,
				actions: JSON.stringify([
					{ action: "swarm", pointers, durationMs: 2500 },
					{ type: "swarm", pointers, speed: 0.25 },
					{ action: "swarm", pointers, durationMs: 0 },
				]),
			},
		});
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(post).toHaveBeenNthCalledWith(
			1,
			"/api/claude/pointer/swarm",
			expect.objectContaining({ durationMs: 5000 })
		);
		expect(post).toHaveBeenNthCalledWith(
			2,
			"/api/claude/pointer/swarm",
			expect.objectContaining({ durationMs: 2200 })
		);
		expect(post).toHaveBeenNthCalledWith(
			3,
			"/api/claude/pointer/swarm",
			expect.objectContaining({ durationMs: 0 })
		);
	});
	it("skips sleep and idle steps in both preflight and execution", async () => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				skipIdle: true,
				actions: JSON.stringify([
					{ action: "sleep", pointerId: "Cut" },
					{ type: "sleep", pointerId: 3 },
					{ action: "swarm", idle: true, durationMs: 9000, pointerId: null },
					{ action: "hide" },
				]),
			},
		});
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(requireCapability).not.toHaveBeenCalled();
		expect(post).toHaveBeenCalledTimes(1);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/hide", {});
	});
});

describe("pointer ID operands", () => {
	const command = "editor:pointer:state";
	it.each(
		[["--pointer-id"], ["--pointer-id", "--json"], ["--pointer-id="]].map(
			(args) => ({ args })
		)
	)("rejects a missing operand in one-shot and session commands (%#)", ({
		args,
	}) => {
		expect(() => parseCliArgs([command, ...args])).toThrow(
			"Missing value for --pointer-id"
		);
		expect(() => parseSessionLine([command, ...args].join(" "), {})).toThrow(
			"Missing value for --pointer-id"
		);
	});
	it("distinguishes omission from string names", () => {
		expect(parseCliArgs([command]).pointerId).toBeUndefined();
		expect(parseSessionLine(command, {})?.pointerId).toBeUndefined();
		expect(parseCliArgs([command, "--pointer-id", "true"]).pointerId).toBe(
			"true"
		);
		expect(
			parseSessionLine(command + " --pointer-id 剪辑", {})?.pointerId
		).toBe("剪辑");
		expect(parseCliArgs([command, "--pointer-id=--edit"]).pointerId).toBe(
			"--edit"
		);
	});
});

describe("click timing", () => {
	const click = "editor:pointer:click";
	const route = "/api/claude/pointer/click";
	const capability = expect.objectContaining({
		name: "state.pointer",
		minVersion: "1.4.0",
	});

	it("preserves zero in the command and session and gates named clicks once", async () => {
		const args = [
			click,
			"--pointer-id",
			"Mix",
			"--ref",
			"@e1",
			"--duration-ms",
			"0",
			"--hold-ms",
			"0",
			"--foreground",
		];
		const options = parseCliArgs(args);
		expect(parseSessionLine(args.join(" "), {})).toMatchObject({
			durationMs: 0,
			holdMs: 0,
		});
		const { client, post, requireCapability } = createClient();
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(post).toHaveBeenCalledWith(route, {
			ref: "@e1",
			pointerId: "Mix",
			durationMs: 0,
			holdMs: 0,
			inputMode: "foreground",
		});
		expect(requireCapability).toHaveBeenCalledTimes(1);
		expect(requireCapability).toHaveBeenCalledWith(capability);
	});

	it("scales a custom hold but keeps the server's default movement when only hold is set", async () => {
		const { client, post } = createClient();
		const options = makeOptions({
			command: click,
			values: { ref: "@e1", holdMs: 10_000 },
		});
		await handlePointerCommand({ client, options });
		expect(post).toHaveBeenCalledWith(route, {
			ref: "@e1",
			inputMode: "background",
			holdMs: 10_000,
		});
		await handlePointerCommand({
			client,
			options: { ...options, speed: 2, durationMs: 80 },
		});
		expect(post).toHaveBeenCalledWith(route, {
			ref: "@e1",
			inputMode: "background",
			holdMs: 5_000,
			durationMs: 40,
		});
	});

	it.each([
		"--hold-ms=bad",
		"--duration-ms=",
		"--hold-ms=-1",
		"--duration-ms=-1",
		"--hold-ms=10001",
		"--hold-ms=10000 --speed=0.5",
		"--hold-ms=10000 --click-count=3",
		"--hold-ms=7400 --click-count=2 --duration-ms=120",
		"--hold-ms=3650 --click-count=2 --duration-ms=220 --speed=0.5",
		"--duration-ms=14950",
		"--duration-ms=1e999",
		"--hold-ms=NaN",
		"--speed=bad",
		"--speed=1e-310",
		"--speed=0",
	])("rejects %s without sending a click", async (arg) => {
		const args = [click, "--ref", "@e1", ...arg.split(" ")];
		const { client, post, requireCapability } = createClient();
		const session = parseSessionLine(args.join(" "), {});
		if (!session) throw new Error("Missing session options");
		const results = await Promise.all(
			[parseCliArgs(args), session].map((options) =>
				handlePointerCommand({ client, options })
			)
		);
		expect(results.map(({ success }) => success)).toEqual([false, false]);
		expect(post).not.toHaveBeenCalled();
		expect(requireCapability).not.toHaveBeenCalled();
	});

	it.each([
		"move",
		"hover",
		"double-click",
		"right-click",
		"scroll",
		"hide",
	])("rejects explicit holds on %s, including malformed operands", async (action) => {
		const { client, post, requireCapability } = createClient();
		const requests = ["--hold-ms=0", "--hold-ms=bad"].flatMap((flag) => {
			const args = ["editor:pointer:" + action, "--ref", "@e1", flag];
			const session = parseSessionLine(args.join(" "), {});
			if (!session) throw new Error("Missing session options");
			return [parseCliArgs(args), session];
		});
		const results = await Promise.all(
			requests.map((options) => handlePointerCommand({ client, options }))
		);
		for (const result of results) {
			expect(result.success).toBe(false);
			expect(result.error).toContain("--hold-ms");
		}
		expect(post).not.toHaveBeenCalled();
		expect(requireCapability).not.toHaveBeenCalled();
	});

	it.each([
		{ type: "right-click", holdMs: 0 },
		{ action: "hover", holdMs: "bad" },
		{ action: "double-click", holdMs: null },
	])("rejects ignored holds before sending earlier actions (%#)", async (step) => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				record: "preflight.mp4",
				actions: JSON.stringify([{ action: "hide" }, { ref: "@e1", ...step }]),
			},
		});
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(false);
		expect(result.error).toContain("--hold-ms");
		expect(post).not.toHaveBeenCalled();
		expect(requireCapability).not.toHaveBeenCalled();
	});

	it("rejects a sequence hold without any click to receive it", async () => {
		const { client, post } = createClient();
		const options = parseCliArgs([
			"editor:pointer:sequence",
			"--hold-ms",
			"10",
			"--actions",
			'[{"action":"hide"}]',
		]);
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(false);
		expect(result.error).toContain("--hold-ms");
		expect(post).not.toHaveBeenCalled();
	});

	it("applies scaled multi-click timing without changing move or drag timing", async () => {
		const { client, post } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				holdMs: 9000,
				speed: 2,
				actions: JSON.stringify([
					{ action: "move", x: 3, y: 4 },
					{ action: "click", x: 3, y: 4, durationMs: 1800, clickCount: 3 },
					{
						action: "drag",
						from: { x: 3, y: 4 },
						to: { x: 5, y: 6 },
						holdMs: 150,
					},
				]),
			},
		});
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(post).toHaveBeenNthCalledWith(1, "/api/claude/pointer/move", {
			x: 3,
			y: 4,
			inputMode: "background",
			durationMs: 110,
		});
		expect(post).toHaveBeenNthCalledWith(
			2,
			route,
			expect.objectContaining({ durationMs: 900, holdMs: 4500, clickCount: 3 })
		);
		expect(post).toHaveBeenNthCalledWith(
			3,
			"/api/claude/pointer/drag",
			expect.objectContaining({ durationMs: 225, holdMs: 75 })
		);
	});

	it("applies sequence and per-step speed and zero overrides without leaking to the next click", async () => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				speed: 2,
				foreground: true,
				actions: JSON.stringify([
					{ action: "click", ref: "@e1", durationMs: 400, holdMs: 100 },
					{
						type: "click",
						ref: "@e1",
						durationMs: 50,
						holdMs: 5000,
						speed: 0.5,
					},
					{ action: "click", ref: "@e1", durationMs: 0, holdMs: 0 },
					{ action: "click", ref: "@e1" },
				]),
			},
		});
		expect((await handlePointerCommand({ client, options })).success).toBe(
			true
		);
		expect(requireCapability).toHaveBeenCalledTimes(1);
		expect(requireCapability).toHaveBeenCalledWith(capability);
		const target = { ref: "@e1", inputMode: "foreground" };
		expect(post).toHaveBeenNthCalledWith(1, route, {
			...target,
			durationMs: 200,
			holdMs: 50,
		});
		expect(post).toHaveBeenNthCalledWith(2, route, {
			...target,
			durationMs: 100,
			holdMs: 10_000,
		});
		expect(post).toHaveBeenNthCalledWith(3, route, {
			...target,
			durationMs: 0,
			holdMs: 0,
		});
		expect(post).toHaveBeenNthCalledWith(4, route, {
			...target,
			durationMs: 110,
		});
	});

	it.each([
		{ clickCount: "3" },
		{ clickCount: null },
		{ clickCount: 0 },
		{ clickCount: 4 },
		{ clickCount: 2.5 },
		{ clickCount: 3, holdMs: 10000 },
		{ clickCount: 2, holdMs: 3650, durationMs: 220, speed: 0.5 },
		{ holdMs: null },
		{ durationMs: null },
		{ holdMs: "0" },
		{ durationMs: false },
		{ speed: "2" },
		{ durationMs: -1 },
		{ holdMs: -1 },
		{ holdMs: 10001, speed: 2 },
		{ holdMs: 10000, speed: 0.5 },
	])("rejects malformed timing before any sequence input or recording (%#)", async (step) => {
		const { client, post, requireCapability } = createClient();
		const options = makeOptions({
			command: "editor:demo:run",
			values: {
				record: "preflight.mp4",
				actions: JSON.stringify([
					{ action: "hide" },
					{ action: "click", ref: "@e1", ...step },
				]),
			},
		});
		expect((await runPointerSequence({ client, options })).success).toBe(false);
		expect(post).not.toHaveBeenCalled();
		expect(requireCapability).not.toHaveBeenCalled();
	});

	it("rejects an old editor before dispatching earlier steps or starting a recording", async () => {
		const { client, post, requireCapability } = createClient();
		requireCapability.mockRejectedValue(new Error("Unsupported version"));
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				record: "preflight.mp4",
				actions: JSON.stringify([
					{ action: "hide" },
					{ action: "click", ref: "@e1", holdMs: 0 },
				]),
			},
		});
		await expect(handlePointerCommand({ client, options })).rejects.toThrow(
			"Unsupported version"
		);
		expect(requireCapability).toHaveBeenCalledWith(capability);
		expect(post).not.toHaveBeenCalled();
	});
});

describe("keyboard dwell", () => {
	it("negotiates zero key hold with a capable editor from CLI and session", async () => {
		const args = ["editor:keyboard:press", "--keys", "Tab", "--hold-ms", "0"];
		expect(parseSessionLine(args.join(" "), {})).toMatchObject({ holdMs: 0 });
		const { client, post, requireCapability } = createClient();
		expect(
			(await handleKeyboardCommand({ client, options: parseCliArgs(args) }))
				.success
		).toBe(true);
		expect(requireCapability).toHaveBeenCalledWith(
			expect.objectContaining({ name: "state.pointer", minVersion: "1.5.0" })
		);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/keyboard/press",
			expect.objectContaining({ keys: ["Tab"], holdMs: 0 })
		);
	});
	it.each([
		{ holdMs: "0" },
		{ holdMs: 10001 },
		{ holdMs: 9000, speed: 0.5 },
		{ holdMs: 7500, keys: ["a", "b"] },
		{ holdMs: 0, intervalMs: -1 },
		{ holdMs: 0, keys: ["", "a"] },
	])("validates key steps before sending a click %j", async (step) => {
		const { client, post } = createClient();
		const actions = JSON.stringify([
			{ action: "click", x: 20, y: 20 },
			{ action: "press", keys: "Tab", ...step },
		]);
		expect(
			(
				await runPointerSequence({
					client,
					options: makeOptions({
						command: "editor:pointer:sequence",
						values: { actions },
					}),
				})
			).success
		).toBe(false);
		expect(post).not.toHaveBeenCalled();
	});
	it("keeps a sequence's click dwell out of key actions and scales an explicit keyboard duration", async () => {
		const { client, post } = createClient();
		const actions = JSON.stringify([
			{ action: "click", x: 20, y: 20 },
			{ action: "press", keys: "Tab" },
			{
				action: "keyboard:press",
				keys: ["a", "b"],
				holdMs: 18,
				intervalMs: 8,
				speed: 2,
			},
		]);
		expect(
			(
				await runPointerSequence({
					client,
					options: makeOptions({
						command: "editor:pointer:sequence",
						values: { actions, holdMs: 90 },
					}),
				})
			).success
		).toBe(true);
		expect(post.mock.calls[1]).toEqual([
			"/api/claude/keyboard/press",
			expect.not.objectContaining({ holdMs: expect.anything() }),
		]);
		expect(post.mock.calls[2]).toEqual([
			"/api/claude/keyboard/press",
			expect.objectContaining({ holdMs: 9, intervalMs: 4 }),
		]);
	});
});

it("preflights custom key timing on older editors before a sequence starts", async () => {
	const { client, post, requireCapability } = createClient();
	requireCapability.mockRejectedValueOnce(
		new Error("missing state.pointer 1.5.0")
	);
	const actions = JSON.stringify([
		{ action: "click", x: 10, y: 12 },
		{ action: "keyboard:press", keys: "Tab", holdMs: 0 },
	]);
	await expect(
		runPointerSequence({
			client,
			options: makeOptions({
				command: "editor:pointer:sequence",
				values: { actions },
			}),
		})
	).rejects.toThrow("1.5.0");
	expect(post).not.toHaveBeenCalled();
});

describe("background input batches", () => {
	const click = { action: "click", x: 100, y: 200, pointerId: "混音" };
	const field = {
		action: "fill",
		x: 5,
		y: 6,
		pointerId: "Title",
		text: "镜头 2",
	};
	it.each([
		{ steps: [] },
		{ steps: [click, { ...field, text: 5 }] },
		{ steps: [click, { ...field, ref: "@e1" }] },
		{ steps: [{ ...click, x: -2 }] },
		{ steps: [{ ...click, y: null }] },
		{ steps: [{ ...click, windowId: 1 }] },
		{ steps: [{ ...click, text: "foo" }] },
		{ steps: [{ ...click, action: "drag" }] },
		{ steps: [{ ...click, pointerId: " " }] },
		{ steps: [{ ...click, holdMs: 100 }] },
		{ steps: Array(33).fill(click) },
		{
			steps: Array.from({ length: 13 }, (_, i) => ({
				...click,
				pointerId: String(i),
			})),
		},
		{ steps: [click], foreground: true },
	])("rejects an invalid batch before even the preceding click (%#)", async (batch) => {
		const { client, post } = createClient();
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				record: "should-not-record.mp4",
				actions: JSON.stringify([click, { action: "batch", ...batch }]),
			},
		});
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(false);
		expect(post).not.toHaveBeenCalled();
	});
	it("sends one window-scoped request for repeated names and field edits", async () => {
		const { client, post, requireCapability } = createClient();
		const steps = [click, field, click];
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				windowId: 2,
				actions: JSON.stringify([{ action: "batch", steps }]),
			},
		});
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(true);
		expect(requireCapability).toHaveBeenCalledWith(
			expect.objectContaining({ name: "state.pointer", minVersion: "1.6.0" })
		);
		expect(post).toHaveBeenCalledTimes(1);
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/batch", {
			steps,
			windowId: 2,
		});
	});
	it("checks batch support before any sequence side effects", async () => {
		const { client, post, requireCapability } = createClient();
		requireCapability.mockRejectedValueOnce(new Error("older editor"));
		const options = makeOptions({
			command: "editor:pointer:sequence",
			values: {
				actions: JSON.stringify([click, { action: "batch", steps: [field] }]),
			},
		});
		await expect(handlePointerCommand({ client, options })).rejects.toThrow(
			"older editor"
		);
		expect(post).not.toHaveBeenCalled();
	});
});

describe("window-scoped pointer evidence", () => {
	const steps = [{ action: "click", x: 12, y: 40, pointerId: "音轨" }];
	const options = makeOptions({
		command: "editor:pointer:sequence",
		values: {
			actions: JSON.stringify([{ action: "batch", steps }]),
			windowId: 7,
			record: "/tmp/qcut-window-7.mp4",
		},
	});
	it.each([
		true,
		false,
	])("routes capture and cleanup to the input window on success=%s", async (success) => {
		const post = vi.fn(async (path: string) => {
			if (path.endsWith("/batch") && !success) throw new Error("focus changed");
			if (path.endsWith("/stop")) return { filePath: options.record };
			return {};
		});
		const client = {
			post,
			requireCapability: vi.fn(),
		} as unknown as EditorApiClient;
		const result = await handlePointerCommand({ client, options });
		expect(result.success).toBe(success);
		expect(post).toHaveBeenCalledWith(
			"/api/claude/screen-recording/start",
			expect.objectContaining({ windowId: 7 })
		);
		expect(post).toHaveBeenCalledWith("/api/claude/screen-recording/stop", {
			windowId: 7,
		});
		expect(post).toHaveBeenCalledWith("/api/claude/pointer/batch", {
			steps,
			windowId: 7,
		});
		if (!success)
			expect(post).toHaveBeenCalledWith(
				"/api/claude/screenshot/capture",
				expect.objectContaining({ windowId: 7 })
			);
	});
	it("does not record a different window on editors without scoped capture", async () => {
		const { post, client, requireCapability } = createClient();
		requireCapability
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error("scoped recording unsupported"));
		await expect(
			handlePointerCommand({
				client,
				options: { ...options, actions: JSON.stringify(steps) },
			})
		).rejects.toThrow("scoped recording unsupported");
		expect(post).not.toHaveBeenCalled();
	});
});
