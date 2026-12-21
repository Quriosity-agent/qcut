import { describe, expect, it, vi } from "vitest";
import type { BrowserWindow, MouseInputEvent } from "electron";
import {
	AgentPointerController,
	buildPointerMovementPath,
} from "../handlers/agent-pointer-controller.js";
import type { AgentPointerResolvedTarget } from "../../types/claude-api.js";

type DebuggerListener = (
	event: unknown,
	method: string,
	params: Record<string, unknown>
) => void;

const INTERCEPTED_DRAG_DATA = {
	items: [{ mimeType: "application/x-media-item", data: '{"id":"media-1"}' }],
	dragOperationsMask: 1,
};

function createPointerHarness({
	dragIntercept = "never",
	rejectWheel = false,
	sleep = async () => {},
}: {
	dragIntercept?: "on-first-move" | "never";
	rejectWheel?: boolean;
	sleep?: () => Promise<void>;
} = {}) {
	const inputEvents: MouseInputEvent[] = [];
	const debuggerCommands: Array<{
		method: string;
		params?: Record<string, unknown>;
	}> = [];
	const debuggerListeners: DebuggerListener[] = [];
	let dragInterceptedEmitted = false;
	const visualStates: Array<Record<string, unknown>> = [];
	const resolvedTarget: AgentPointerResolvedTarget = {
		ref: "@e12",
		x: 240,
		y: 180,
		bounds: { x: 200, y: 160, width: 80, height: 40 },
		tagName: "button",
		role: "button",
		name: "Effects",
		value: null,
		disabled: false,
	};
	const resolveRef = vi.fn(async () => resolvedTarget);
	let focused = false;
	let debuggerAttached = false;
	const focus = vi.fn(() => {
		focused = true;
	});
	let destroyed = false;
	const win = {
		isDestroyed: () => destroyed,
		isVisible: () => true,
		isFocused: () => focused,
		isMinimized: () => false,
		show: vi.fn(),
		showInactive: vi.fn(),
		restore: vi.fn(),
		focus,
		getContentSize: () => [1200, 800] as [number, number],
		webContents: {
			backgroundThrottling: true,
			executeJavaScript: vi.fn(async () => true),
			isDestroyed: () => destroyed,
			isDevToolsOpened: () => false,
			sendInputEvent: (event: MouseInputEvent) => inputEvents.push(event),
			send: (_channel: string, state: Record<string, unknown>) =>
				visualStates.push(state),
			debugger: {
				isAttached: () => debuggerAttached,
				attach: vi.fn(() => {
					debuggerAttached = true;
				}),
				detach: vi.fn(() => {
					debuggerAttached = false;
				}),
				on: vi.fn((_event: string, listener: DebuggerListener) => {
					debuggerListeners.push(listener);
				}),
				removeListener: vi.fn((_event: string, listener: DebuggerListener) => {
					const index = debuggerListeners.indexOf(listener);
					if (index >= 0) debuggerListeners.splice(index, 1);
				}),
				sendCommand: vi.fn(
					async (method: string, params?: Record<string, unknown>) => {
						debuggerCommands.push({ method, params });
						if (rejectWheel && params?.type === "mouseWheel")
							throw new Error("wheel rejected");
						const pressedMove =
							method === "Input.dispatchMouseEvent" &&
							params?.type === "mouseMoved" &&
							params?.buttons === 1;
						if (
							pressedMove &&
							dragIntercept === "on-first-move" &&
							!dragInterceptedEmitted
						) {
							// Chromium reports the page's drag payload instead of starting an OS drag.
							dragInterceptedEmitted = true;
							for (const listener of [...debuggerListeners]) {
								listener({}, "Input.dragIntercepted", {
									data: INTERCEPTED_DRAG_DATA,
								});
							}
						}
					}
				),
			},
		},
	} as unknown as BrowserWindow;
	const controller = new AgentPointerController({
		win,
		resolveRef,
		sleep,
	});
	return {
		win,
		controller,
		debuggerCommands,
		debuggerListeners,
		destroy: () => {
			destroyed = true;
		},
		focus,
		inputEvents,
		resolveRef,
		resolvedTarget,
		visualStates,
	};
}

describe("AgentPointerController", () => {
	it("uses background CDP input without focusing QCut by default", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.click({ ref: "@e12" });

		expect(harness.resolveRef).toHaveBeenCalledWith({
			win: expect.anything(),
			ref: "@e12",
		});
		expect(harness.focus).not.toHaveBeenCalled();
		expect(harness.inputEvents).toHaveLength(0);
		expect(harness.debuggerCommands.map(({ params }) => params?.type)).toEqual([
			"mouseMoved",
			"mousePressed",
			"mouseReleased",
		]);
		expect(harness.debuggerCommands.slice(1)).toEqual([
			expect.objectContaining({
				method: "Input.dispatchMouseEvent",
				params: expect.objectContaining({
					type: "mousePressed",
					button: "left",
					x: 240,
					y: 180,
				}),
			}),
			expect.objectContaining({
				method: "Input.dispatchMouseEvent",
				params: expect.objectContaining({
					type: "mouseReleased",
					button: "left",
					x: 240,
					y: 180,
				}),
			}),
		]);
		expect(result).toEqual(
			expect.objectContaining({
				action: "click",
				input: "cdp-dispatch-mouse-event",
				inputMode: "background",
				windowFocused: false,
				x: 240,
				y: 180,
			})
		);
		expect(harness.visualStates).toContainEqual(
			expect.objectContaining({
				active: true,
				action: "click",
				inputMode: "background",
				pulseId: 1,
			})
		);
		await expect(harness.controller.hide()).resolves.toEqual({
			action: "hidden",
			visible: false,
			input: "cdp-dispatch-mouse-event",
			inputMode: "background",
			windowFocused: false,
			x: 240,
			y: 180,
		});
	});

	it("dispatches a zero-duration click without intermediate hover or press timers", async () => {
		const sleep = vi.fn(async () => {});
		const { controller, debuggerCommands, visualStates } = createPointerHarness(
			{ sleep }
		);
		await controller.click({ x: 20, y: 40, pointerId: "mix" });
		expect(sleep).toHaveBeenCalledWith({ durationMs: 55 });
		sleep.mockClear();
		debuggerCommands.length = 0;
		await controller.click({
			x: 660,
			y: 300,
			durationMs: 0,
			holdMs: 0,
			pointerId: "mix",
		});
		expect(sleep).not.toHaveBeenCalled();
		expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
			"mouseMoved",
			"mousePressed",
			"mouseReleased",
		]);
		expect(visualStates.at(-1)).toMatchObject({
			x: 660,
			y: 300,
			pressed: false,
			pointerId: "mix",
		});
		await controller.hide();
	});
	it("keeps multi-click gaps independent from the requested hold", async () => {
		const sleep = vi.fn(async () => {});
		const { controller } = createPointerHarness({ sleep });
		await controller.click({ x: 30, y: 45, clickCount: 2, holdMs: 12 });
		expect(sleep.mock.calls).toEqual([
			[{ durationMs: 12 }],
			[{ durationMs: 80 }],
			[{ durationMs: 12 }],
		]);
		await controller.hide();
	});
	it("moves through intermediate hover points", async () => {
		const harness = createPointerHarness();
		await harness.controller.move({
			x: 40,
			y: 40,
			inputMode: "foreground",
		});
		harness.inputEvents.splice(0, harness.inputEvents.length);

		await harness.controller.hover({
			x: 740,
			y: 440,
			inputMode: "foreground",
		});

		expect(harness.inputEvents.length).toBeGreaterThan(3);
		expect(
			harness.inputEvents.every((event) => event.type === "mouseMove")
		).toBe(true);
		expect(harness.inputEvents.at(-1)).toEqual(
			expect.objectContaining({ x: 740, y: 440 })
		);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({
				action: "hover",
				inputMode: "foreground",
				x: 740,
				y: 440,
			})
		);
		expect(harness.focus).toHaveBeenCalled();
		await harness.controller.hide();
	});

	it("holds the left button while dragging along a real movement path", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.drag({
			from: { x: 200, y: 700 },
			to: { x: 820, y: 700 },
			inputMode: "foreground",
		});

		const downIndex = harness.inputEvents.findIndex(
			(event) => event.type === "mouseDown"
		);
		const upIndex = harness.inputEvents.findIndex(
			(event) => event.type === "mouseUp"
		);
		const dragMoves = harness.inputEvents.slice(downIndex + 1, upIndex);
		expect(downIndex).toBeGreaterThanOrEqual(0);
		expect(upIndex).toBeGreaterThan(downIndex);
		expect(dragMoves.length).toBeGreaterThan(2);
		expect(
			dragMoves.every(
				(event) => event.type === "mouseMove" && event.button === "left"
			)
		).toBe(true);
		expect(harness.visualStates).toContainEqual(
			expect.objectContaining({
				action: "drag",
				dragging: true,
				pressed: true,
			})
		);
		expect(result).toEqual(expect.objectContaining({ x: 820, y: 700 }));
		await harness.controller.hide();
	});

	it("releases the left button when a drag destination fails", async () => {
		const harness = createPointerHarness();

		await expect(
			harness.controller.drag({
				from: { x: 200, y: 700 },
				to: { x: 1400, y: 700 },
				inputMode: "foreground",
			})
		).rejects.toThrow("outside the editor viewport");

		expect(harness.inputEvents.map((event) => event.type)).toEqual([
			"mouseMove",
			"mouseDown",
			"mouseUp",
		]);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({
				action: "drag",
				dragging: false,
				pressed: false,
			})
		);
		await harness.controller.hide();
	});

	it("supports double-click, right-click, wheel, and hide", async () => {
		const harness = createPointerHarness();

		await harness.controller.doubleClick({
			x: 300,
			y: 250,
			inputMode: "foreground",
		});
		const doubleClickEvents = harness.inputEvents.filter(
			(event) => event.type === "mouseDown" || event.type === "mouseUp"
		);
		expect(doubleClickEvents.map((event) => event.clickCount)).toEqual([
			1, 1, 2, 2,
		]);

		harness.inputEvents.splice(0, harness.inputEvents.length);
		await harness.controller.rightClick({
			x: 320,
			y: 260,
			inputMode: "foreground",
		});
		expect(
			harness.inputEvents
				.filter((event) => event.type !== "mouseMove")
				.map((event) => event.type)
		).toEqual(["mouseDown", "mouseUp"]);
		expect(
			harness.inputEvents
				.filter((event) => event.type !== "mouseMove")
				.every((event) => event.button === "right")
		).toBe(true);

		harness.inputEvents.splice(0, harness.inputEvents.length);
		const scrollResult = await harness.controller.scroll({
			deltaY: 400,
			inputMode: "foreground",
		});
		expect(harness.inputEvents).toContainEqual(
			expect.objectContaining({ type: "mouseWheel", deltaY: 400 })
		);
		expect(scrollResult).toEqual(
			expect.objectContaining({ action: "scroll", deltaY: 400 })
		);

		const hideResult = await harness.controller.hide();
		expect(hideResult.visible).toBe(false);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({ action: "hidden", visible: false, pulseId: 0 })
		);
	});

	it("rejects coordinates outside the editor viewport", async () => {
		const harness = createPointerHarness();

		await expect(harness.controller.move({ x: 1200, y: 10 })).rejects.toThrow(
			"outside the editor viewport"
		);
	});

	it("can hide safely after the editor window closes", async () => {
		const harness = createPointerHarness();
		harness.destroy();

		await expect(harness.controller.hide()).resolves.toEqual(
			expect.objectContaining({ action: "hidden", visible: false })
		);
		expect(harness.visualStates).toHaveLength(0);
	});
});

describe("AgentPointerController HTML5 drag-and-drop", () => {
	const from = { x: 200, y: 700 };
	const to = { x: 820, y: 700 };

	function commandTypes(
		commands: Array<{ method: string; params?: Record<string, unknown> }>
	): string[] {
		return commands.map((command) => {
			if (command.method === "Input.setInterceptDrags") {
				return `intercept:${String(command.params?.enabled)}`;
			}
			return `${command.method === "Input.dispatchDragEvent" ? "drag" : "mouse"}:${String(command.params?.type)}`;
		});
	}

	it("replays an intercepted HTML5 drag with CDP drag events", async () => {
		const harness = createPointerHarness({ dragIntercept: "on-first-move" });

		const result = await harness.controller.drag({ from, to, dnd: "html5" });

		const types = commandTypes(harness.debuggerCommands);
		const enable = types.indexOf("intercept:true");
		const pressed = types.indexOf("mouse:mousePressed");
		const enter = types.indexOf("drag:dragEnter");
		const drop = types.indexOf("drag:drop");
		const released = types.indexOf("mouse:mouseReleased");
		const disable = types.indexOf("intercept:false");
		expect(enable).toBeGreaterThanOrEqual(0);
		expect(pressed).toBeGreaterThan(enable);
		expect(enter).toBeGreaterThan(pressed);
		expect(
			types.filter((type) => type === "drag:dragOver").length
		).toBeGreaterThan(2);
		expect(drop).toBeGreaterThan(enter);
		expect(released).toBeGreaterThan(drop);
		expect(disable).toBeGreaterThan(released);
		// Pressed mouse moves stop once the page owns the drag.
		expect(
			types.slice(enter).filter((type) => type === "mouse:mouseMoved")
		).toEqual([]);
		expect(harness.debuggerCommands[drop]?.params).toEqual({
			type: "drop",
			x: 820,
			y: 700,
			data: INTERCEPTED_DRAG_DATA,
		});
		expect(result.dnd).toEqual({
			mode: "html5",
			intercepted: true,
			backend: "cdp-dispatch-drag-event",
			mimeTypes: ["application/x-media-item"],
			fileCount: 0,
			dragOperationsMask: 1,
		});
		expect(result).toEqual(expect.objectContaining({ x: 820, y: 700 }));
		expect(harness.debuggerListeners).toEqual([]);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({ dragging: false, pressed: false })
		);
		await harness.controller.hide();
	});

	it("fails closed when html5 is required but the page never starts a drag", async () => {
		const harness = createPointerHarness({ dragIntercept: "never" });

		await expect(
			harness.controller.drag({ from, to, dnd: "html5", dragStartTimeoutMs: 0 })
		).rejects.toThrow("did not start an HTML5 drag-and-drop");

		const types = commandTypes(harness.debuggerCommands);
		expect(types).toContain("mouse:mouseReleased");
		expect(types).toContain("intercept:false");
		expect(types.some((type) => type.startsWith("drag:"))).toBe(false);
		expect(harness.debuggerListeners).toEqual([]);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({
				action: "drag",
				dragging: false,
				pressed: false,
			})
		);
		await harness.controller.hide();
	});

	it("falls back to a mouse drag in auto mode when nothing is intercepted", async () => {
		const harness = createPointerHarness({ dragIntercept: "never" });

		const result = await harness.controller.drag({
			from,
			to,
			dragStartTimeoutMs: 0,
		});

		const types = commandTypes(harness.debuggerCommands);
		expect(types).toContain("intercept:true");
		expect(types.some((type) => type.startsWith("drag:"))).toBe(false);
		const pressed = types.indexOf("mouse:mousePressed");
		const released = types.indexOf("mouse:mouseReleased");
		// Interception is switched off before the mouse fallback finishes the
		// gesture, so Chromium handles the remaining drag natively.
		const disabled = types.indexOf("intercept:false");
		expect(disabled).toBeGreaterThan(pressed);
		expect(disabled).toBeLessThan(released);
		expect(types.slice(disabled + 1, released)).toContain("mouse:mouseMoved");
		expect(types.filter((type) => type === "intercept:false")).toHaveLength(1);
		expect(
			types
				.slice(pressed + 1, released)
				.filter((type) => type === "mouse:mouseMoved").length
		).toBeGreaterThan(2);
		expect(result.dnd).toEqual({
			mode: "auto",
			intercepted: false,
			backend: "mouse",
			mimeTypes: [],
			fileCount: 0,
			dragOperationsMask: null,
		});
		await harness.controller.hide();
	});

	it("never intercepts in mouse mode", async () => {
		const harness = createPointerHarness({ dragIntercept: "on-first-move" });

		const result = await harness.controller.drag({ from, to, dnd: "mouse" });

		const types = commandTypes(harness.debuggerCommands);
		expect(types.some((type) => type.startsWith("intercept:"))).toBe(false);
		expect(types.some((type) => type.startsWith("drag:"))).toBe(false);
		expect(result.dnd).toEqual(
			expect.objectContaining({ mode: "mouse", intercepted: false })
		);
		await harness.controller.hide();
	});

	it("rejects html5 drags in foreground mode before pressing the button", async () => {
		const harness = createPointerHarness({ dragIntercept: "on-first-move" });

		await expect(
			harness.controller.drag({
				from,
				to,
				dnd: "html5",
				inputMode: "foreground",
			})
		).rejects.toThrow("requires background pointer input");

		expect(harness.inputEvents.map((event) => event.type)).not.toContain(
			"mouseDown"
		);
		await harness.controller.hide();
	});
});

describe("AgentPointerController buttons, modifiers, and click counts", () => {
	it("clicks with the requested button, modifiers, and click count", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.click({
			ref: "@e12",
			button: "middle",
			clickCount: 3,
			modifiers: ["Shift", "Meta"],
		});

		const presses = harness.debuggerCommands.filter(
			(command) => command.params?.type === "mousePressed"
		);
		expect(presses.map((command) => command.params?.clickCount)).toEqual([
			1, 2, 3,
		]);
		expect(presses[0]?.params).toEqual(
			expect.objectContaining({ button: "middle", buttons: 4, modifiers: 12 })
		);
		const releases = harness.debuggerCommands.filter(
			(command) => command.params?.type === "mouseReleased"
		);
		expect(releases).toHaveLength(3);
		expect(result).toEqual(
			expect.objectContaining({
				action: "click",
				button: "middle",
				clickCount: 3,
				modifiers: ["Shift", "Meta"],
			})
		);
		await harness.controller.hide();
	});

	it("clamps click counts and omits modifiers from results when none were held", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.click({
			ref: "@e12",
			clickCount: 9,
		});

		expect(
			harness.debuggerCommands.filter(
				(command) => command.params?.type === "mousePressed"
			)
		).toHaveLength(3);
		expect(result.clickCount).toBe(3);
		expect(result.button).toBe("left");
		expect(result).not.toHaveProperty("modifiers");
		await harness.controller.hide();
	});

	it("drags with the right button and modifiers held throughout", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.drag({
			from: { x: 200, y: 700 },
			to: { x: 820, y: 700 },
			button: "right",
			modifiers: ["Alt"],
			dnd: "mouse",
		});

		const pressed = harness.debuggerCommands.find(
			(command) => command.params?.type === "mousePressed"
		);
		const released = harness.debuggerCommands.find(
			(command) => command.params?.type === "mouseReleased"
		);
		const pressedMoves = harness.debuggerCommands.filter(
			(command) =>
				command.params?.type === "mouseMoved" && command.params?.buttons === 2
		);
		expect(pressed?.params).toEqual(
			expect.objectContaining({ button: "right", buttons: 2, modifiers: 1 })
		);
		expect(released?.params).toEqual(
			expect.objectContaining({ button: "right", buttons: 0, modifiers: 1 })
		);
		expect(pressedMoves.length).toBeGreaterThan(2);
		expect(
			pressedMoves.every((command) => command.params?.modifiers === 1)
		).toBe(true);
		expect(result).toEqual(
			expect.objectContaining({ button: "right", modifiers: ["Alt"] })
		);
		await harness.controller.hide();
	});

	it("scrolls with modifiers for ctrl-wheel zoom", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.scroll({
			x: 640,
			y: 360,
			deltaY: -120,
			modifiers: ["Control"],
		});

		const wheel = harness.debuggerCommands.find(
			(command) => command.params?.type === "mouseWheel"
		);
		expect(wheel?.params).toEqual(
			expect.objectContaining({ deltaY: -120, modifiers: 2 })
		);
		expect(result).toEqual(
			expect.objectContaining({ action: "scroll", modifiers: ["Control"] })
		);
		await harness.controller.hide();
	});
});

describe("AgentPointerController typing and file drops", () => {
	it("types with per-character key events when requested", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.typeText({
			text: "ab",
			keyEvents: true,
		});

		const keyEvents = harness.debuggerCommands.filter(
			(command) => command.method === "Input.dispatchKeyEvent"
		);
		expect(keyEvents.map((command) => command.params?.type)).toEqual([
			"keyDown",
			"keyUp",
			"keyDown",
			"keyUp",
		]);
		expect(
			harness.debuggerCommands.some(
				(command) => command.method === "Input.insertText"
			)
		).toBe(false);
		expect(result).toEqual(
			expect.objectContaining({ characterCount: 2, method: "key-events" })
		);
	});

	it("still inserts text by default", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.typeText({ text: "hello" });

		expect(harness.debuggerCommands.at(-1)).toEqual({
			method: "Input.insertText",
			params: { text: "hello" },
		});
		expect(result.method).toBe("insert-text");
	});

	it("drops files on a target with HTML5 drag events", async () => {
		const harness = createPointerHarness();

		const result = await harness.controller.dropFiles({
			ref: "@e12",
			files: ["/tmp/clip.mp4", "/tmp/cover.png"],
			modifiers: ["Alt"],
		});

		const dragEvents = harness.debuggerCommands.filter(
			(command) => command.method === "Input.dispatchDragEvent"
		);
		expect(dragEvents.map((command) => command.params?.type)).toEqual([
			"dragEnter",
			"dragOver",
			"drop",
		]);
		expect(dragEvents[2]?.params).toEqual(
			expect.objectContaining({
				x: 240,
				y: 180,
				modifiers: 1,
				data: {
					items: [],
					files: ["/tmp/clip.mp4", "/tmp/cover.png"],
					dragOperationsMask: 1,
				},
			})
		);
		expect(
			harness.debuggerCommands.some(
				(command) => command.params?.type === "mousePressed"
			)
		).toBe(false);
		expect(result).toEqual(
			expect.objectContaining({
				action: "drop-files",
				modifiers: ["Alt"],
				dnd: expect.objectContaining({
					backend: "cdp-dispatch-drag-event",
					fileCount: 2,
					intercepted: false,
				}),
			})
		);
		expect(harness.visualStates).toContainEqual(
			expect.objectContaining({ action: "drop-files", dragging: true })
		);
		expect(harness.visualStates.at(-1)).toEqual(
			expect.objectContaining({ dragging: false })
		);
		await harness.controller.hide();
	});

	it("refuses file drops through foreground input", async () => {
		const harness = createPointerHarness();

		await expect(
			harness.controller.dropFiles({
				ref: "@e12",
				files: ["/tmp/clip.mp4"],
				inputMode: "foreground",
			})
		).rejects.toThrow("require background pointer input");
		expect(harness.inputEvents).toEqual([]);
	});
});

describe("buildPointerMovementPath", () => {
	it("keeps the internal path limited to pointer coordinates", () => {
		const path = buildPointerMovementPath({
			from: null,
			to: {
				x: 120,
				y: 240,
				ref: "@e12",
				bounds: { x: 100, y: 200, width: 40, height: 80 },
			} as AgentPointerResolvedTarget,
		});

		expect(path).toEqual([{ x: 120, y: 240 }]);
	});

	it("lands exactly on the destination while producing smooth intermediate points", () => {
		const path = buildPointerMovementPath({
			from: { x: 0, y: 0 },
			to: { x: 700, y: 350 },
		});

		expect(path.length).toBeGreaterThan(3);
		expect(path.at(-1)).toEqual({ x: 700, y: 350 });
	});
});

describe("named pointers", () => {
	it("animates refs and coordinates together without dispatching input", async () => {
		const { controller, visualStates, inputEvents, debuggerCommands, focus } =
			createPointerHarness();
		const states = await controller.swarm({
			durationMs: 60,
			pointers: [
				{ pointerId: "A", ref: "@e12" },
				{ pointerId: "B", x: 80, y: 120 },
			],
		});
		expect(states).toMatchObject([
			{ pointerId: "A", x: 240, y: 180, colorIndex: 0 },
			{ pointerId: "B", x: 80, y: 120, colorIndex: 1 },
		]);
		expect(visualStates.map(({ pointerId }) => pointerId)).toEqual([
			"A",
			"B",
			"A",
			"B",
			"A",
			"B",
			"A",
			"B",
		]);
		expect(controller.getState().visible).toBe(false);
		expect(inputEvents).toEqual([]);
		expect(debuggerCommands).toEqual([]);
		expect(focus).not.toHaveBeenCalled();
		await controller.hide();
	});
	it("keeps the original formation after an invalid destination", async () => {
		const { controller, visualStates } = createPointerHarness();
		const first = { pointerId: "one", x: 10, y: 20 };
		await controller.swarm({ durationMs: 0, pointers: [first] });
		await expect(
			controller.swarm({
				pointers: [
					{ ...first, x: 90 },
					{ pointerId: "two", x: -10, y: 100 },
				],
			})
		).rejects.toThrow();
		expect(visualStates).toHaveLength(1);
		expect(controller.getState(first)).toMatchObject(first);
		expect(controller.getState({ pointerId: "two" }).visible).toBe(false);
		await controller.hide();
	});
	it("reclaims slots on failed first input and individual hide", async () => {
		const { controller } = createPointerHarness();
		const pointers = Array.from({ length: 12 }, (_, i) => ({
			pointerId: String(i),
			x: i + 30,
			y: 20,
		}));
		await expect(
			controller.move({ pointerId: "invalid", x: 2000, y: 40 })
		).rejects.toThrow();
		await controller.swarm({ pointers, durationMs: 0 });
		const next = { pointerId: "next", x: 87, y: 42 };
		await expect(controller.move(next)).rejects.toThrow(/12 pointers/);
		await controller.hide({ pointerId: "3" });
		await controller.move(next);
		expect(controller.getState(next)).toMatchObject({ ...next, colorIndex: 3 });
		expect(controller.getState({ pointerId: "3" }).visible).toBe(false);
		expect(controller.getState(pointers[0])).toMatchObject(pointers[0]);
		await controller.hide();
		expect(controller.getState(next).visible).toBe(false);
	});
	it("serializes real input and preserves the unnamed cursor", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await controller.move({ x: 70, y: 90 });
		const first = { pointerId: "A", x: 140, y: 200 };
		const second = { pointerId: "B", x: 240, y: 290 };
		await Promise.all([controller.click(first), controller.click(second)]);
		expect(
			debuggerCommands
				.filter(({ params }) => params?.type !== "mouseMoved")
				.map(({ params }) => [params?.type, params?.x])
		).toEqual([
			["mousePressed", 140],
			["mouseReleased", 140],
			["mousePressed", 240],
			["mouseReleased", 240],
		]);
		expect(controller.getState(first)).toMatchObject({ ...first, pulseId: 1 });
		expect(controller.getState(second)).toMatchObject({
			...second,
			pulseId: 1,
		});
		await controller.hide(first);
		expect(controller.getState()).toMatchObject({
			x: 70,
			y: 90,
			visible: true,
		});
		expect(controller.getState(second).visible).toBe(true);
		expect(controller.getRecordingState()).toMatchObject(second);
		await controller.hide(second);
		expect(controller.getRecordingState()).toMatchObject({ x: 70, y: 90 });
		await controller.hide();
	});
});

describe("named pointer recovery", () => {
	it.each([
		true,
		false,
	])("switches the recording pointer only on a successful wheel dispatch (reject=%s)", async (rejectWheel) => {
		const { controller } = createPointerHarness({ rejectWheel });
		const a = { pointerId: "A", x: 20, y: 30 };
		const b = { pointerId: "B", x: 210, y: 120 };
		await controller.move(a);
		await controller.swarm({ pointers: [b], durationMs: 0 });
		const wheel = controller.scroll({ pointerId: "B", deltaY: 80 });
		if (rejectWheel) await expect(wheel).rejects.toThrow("wheel rejected");
		else await expect(wheel).resolves.toMatchObject(b);
		expect(controller.getRecordingState()).toMatchObject(rejectWheel ? a : b);
		await controller.hide();
	});
	it("retains the recording cursor when an existing or new target fails before input", async () => {
		const { controller } = createPointerHarness();
		await controller.swarm({
			durationMs: 0,
			pointers: [{ pointerId: "B", x: 20, y: 10 }],
		});
		const valid = { pointerId: "A", x: 230, y: 300 };
		await controller.move(valid);
		await expect(
			controller.move({ pointerId: "B", x: -1, y: 10 })
		).rejects.toThrow();
		expect(controller.getRecordingState()).toMatchObject(valid);
		await expect(
			controller.move({ pointerId: "C", x: -1, y: 10 })
		).rejects.toThrow();
		expect(controller.getRecordingState()).toMatchObject(valid);
		await controller.hide();
	});
	it("retires a failed click even when the next action uses another cursor", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget } = createPointerHarness();
			resolveRef.mockResolvedValueOnce({ ...resolvedTarget, disabled: true });
			await expect(
				controller.click({ pointerId: "A", ref: "@e12" })
			).rejects.toThrow("disabled");
			await controller.click({ pointerId: "B", x: 5, y: 10 });
			await vi.advanceTimersByTimeAsync(1000);
			expect(controller.getState({ pointerId: "A" })).toMatchObject({
				active: false,
				action: "idle",
				pressed: false,
			});
			expect(controller.getState({ pointerId: "B" })).toMatchObject({
				active: false,
				action: "idle",
			});
		} finally {
			vi.useRealTimers();
		}
	});
	it("reports a closed window during a formation", async () => {
		let close = () => {};
		const { controller, destroy } = createPointerHarness({
			sleep: async () => close(),
		});
		close = destroy;
		await expect(
			controller.swarm({
				durationMs: 100,
				pointers: [{ pointerId: "A", x: 50, y: 60 }],
			})
		).rejects.toMatchObject({ statusCode: 503 });
	});
	it("drops a queued click after its request expires and accepts fresh input", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(15_001);
				},
			});
			const first = controller.swarm({
				durationMs: 20,
				pointers: [{ pointerId: "A", x: 20, y: 30 }],
			});
			const expired = controller.click({ pointerId: "B", x: 10, y: 20 });
			await first;
			await expect(expired).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands).toHaveLength(0);
			await controller.move({ pointerId: "B", x: 100, y: 40 });
			expect(controller.getRecordingState()).toMatchObject({
				pointerId: "B",
				x: 100,
			});
			await controller.hide();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("original input deadline", () => {
	it("rejects pointer and keyboard requests delayed by IPC or a busy queue", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands, inputEvents, focus } =
				createPointerHarness({
					sleep: async () => {
						vi.advanceTimersByTime(500);
					},
				});
			const deadline = Date.now() + 15_000;
			vi.advanceTimersByTime(14_900);
			const blocker = controller.swarm({
				pointers: [{ pointerId: "A", x: 12, y: 13 }],
				durationMs: 20,
			});
			const results = Promise.allSettled([
				controller.click({ deadline, pointerId: "B", x: 5, y: 6 }),
				controller.pressKeys({ deadline, keys: ["a"] }),
				controller.typeText({
					deadline,
					text: "late",
					inputMode: "foreground",
				}),
				controller.hide({ deadline }),
				controller.swarm({
					deadline,
					pointers: [{ pointerId: "A", x: 200, y: 200 }],
				}),
			]);
			await blocker;
			for (const result of await results)
				expect(result).toMatchObject({
					status: "rejected",
					reason: { statusCode: 504 },
				});
			expect(focus).not.toHaveBeenCalled();
			expect(debuggerCommands).toHaveLength(0);
			expect(inputEvents).toHaveLength(0);
			expect(controller.getState({ pointerId: "A" })).toMatchObject({
				visible: true,
				x: 12,
				y: 13,
			});
			await controller.hide();
		} finally {
			vi.useRealTimers();
		}
	});
	it("rejects a hold that no longer fits after resolving a snapshot target", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget, debuggerCommands } =
				createPointerHarness();
			resolveRef.mockImplementationOnce(async () => {
				vi.advanceTimersByTime(80);
				return resolvedTarget;
			});
			await expect(
				controller.click({
					ref: "@e12",
					durationMs: 0,
					holdMs: 50,
					deadline: Date.now() + 100,
				})
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
				"mouseMoved",
			]);
		} finally {
			vi.useRealTimers();
		}
	});
	it("never starts a multi-click that cannot finish before the deadline", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await expect(
			controller.click({ x: 50, y: 30, clickCount: 3, holdMs: 10_000 })
		).rejects.toMatchObject({ statusCode: 504 });
		expect(debuggerCommands).toHaveLength(0);
	});
	it("does not dispatch mouse input after slow ref resolution", async () => {
		vi.useFakeTimers();
		try {
			const { controller, resolveRef, resolvedTarget, debuggerCommands } =
				createPointerHarness();
			resolveRef.mockImplementationOnce(async () => {
				vi.advanceTimersByTime(150);
				return resolvedTarget;
			});
			await expect(
				controller.click({ ref: "@e12", deadline: Date.now() + 100 })
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands).toHaveLength(0);
		} finally {
			vi.useRealTimers();
		}
	});
	it("finishes one foreground character but rejects the next after expiry", async () => {
		vi.useFakeTimers();
		try {
			const { controller, inputEvents } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(100);
				},
			});
			await expect(
				controller.typeText({
					text: "ab",
					keyEvents: true,
					inputMode: "foreground",
					intervalMs: 100,
					deadline: Date.now() + 50,
				})
			).rejects.toMatchObject({ statusCode: 504 });
			expect(inputEvents).toEqual([
				{ type: "keyDown", keyCode: "a" },
				{ type: "char", keyCode: "a" },
				{ type: "keyUp", keyCode: "a" },
			]);
		} finally {
			vi.useRealTimers();
		}
	});
	it("allows release but blocks the next key after expiry", async () => {
		vi.useFakeTimers();
		try {
			const { controller, debuggerCommands } = createPointerHarness({
				sleep: async () => {
					vi.advanceTimersByTime(100);
				},
			});
			await expect(
				controller.pressKeys({ keys: ["a", "b"], deadline: Date.now() + 50 })
			).rejects.toMatchObject({ statusCode: 504 });
			expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
				"keyDown",
				"keyUp",
			]);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("keyboard press timing", () => {
	it("keeps default dwell and supports immediate release without skipping keyUp", async () => {
		const sleep = vi.fn(async () => {});
		const { controller, debuggerCommands } = createPointerHarness({ sleep });
		await controller.pressKeys({ keys: ["Tab"] });
		expect(sleep.mock.calls).toEqual([[{ durationMs: 35 }]]);
		sleep.mockClear();
		debuggerCommands.length = 0;
		await controller.pressKeys({
			keys: ["Meta+a", "Tab"],
			holdMs: 0,
			intervalMs: 0,
		});
		expect(sleep).not.toHaveBeenCalled();
		expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
			"rawKeyDown",
			"keyUp",
			"rawKeyDown",
			"keyUp",
		]);
	});
	it("keeps chord interval separate and accounts for queue delay before sending a key", async () => {
		const sleep = vi.fn(async () => {});
		const { controller, debuggerCommands } = createPointerHarness({ sleep });
		await controller.pressKeys({ keys: ["a", "b"], holdMs: 9, intervalMs: 28 });
		expect(sleep.mock.calls).toEqual([
			[{ durationMs: 9 }],
			[{ durationMs: 28 }],
			[{ durationMs: 9 }],
		]);
		debuggerCommands.length = 0;
		await expect(
			controller.pressKeys({
				keys: ["a", "b"],
				holdMs: 300,
				intervalMs: 50,
				deadline: Date.now() + 620,
			})
		).rejects.toMatchObject({ statusCode: 504 });
		expect(debuggerCommands).toEqual([]);
	});
});

it("releases a held key when dwell is interrupted and accepts the next operation", async () => {
	const { controller, debuggerCommands } = createPointerHarness({
		sleep: async () => {
			throw new Error("interrupted");
		},
	});
	await expect(
		controller.pressKeys({ keys: ["Tab"], holdMs: 12 })
	).rejects.toThrow("interrupted");
	await controller.pressKeys({ keys: ["Tab"], holdMs: 0 });
	expect(debuggerCommands.map(({ params }) => params?.type)).toEqual([
		"rawKeyDown",
		"keyUp",
		"rawKeyDown",
		"keyUp",
	]);
});

describe("batched pointer sessions", () => {
	const click = { action: "click", pointerId: "Music", x: 10, y: 20 } as const;
	const edit = {
		action: "fill",
		pointerId: "Cue",
		x: 50,
		y: 70,
		text: "字幕 · Take 2",
	} as const;
	it("uses a single debugger connection and keeps competing input outside the batch", async () => {
		const { controller, win, debuggerCommands } = createPointerHarness();
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(edit.text);
		const [steps] = await Promise.all([
			controller.batch({ steps: [click, edit, click] }),
			controller.click({ ...click, x: 95, durationMs: 0, holdMs: 0 }),
		]);
		expect(win.webContents.executeJavaScript).toHaveBeenCalledTimes(4);
		expect(steps.map((s) => s.result.pointerId)).toEqual([
			"Music",
			"Cue",
			"Music",
		]);
		expect(
			debuggerCommands
				.filter((c) => c.params?.type === "mousePressed")
				.map((c) => c.params?.x)
		).toEqual([10, 50, 10, 95]);
		expect(
			debuggerCommands.filter((c) => c.method === "Input.insertText")
		).toEqual([{ method: "Input.insertText", params: { text: edit.text } }]);
		expect(
			debuggerCommands
				.filter((c) => c.params?.type === "keyUp")
				.map((c) => c.params?.key)
		).toEqual(["a", "Tab"]);
		expect(win.webContents.debugger.attach).toHaveBeenCalledTimes(2);
		expect(win.webContents.debugger.detach).toHaveBeenCalledTimes(2);
		expect(win.webContents.backgroundThrottling).toBe(true);
	});
	it("rejects a later out-of-bounds step before any input", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await expect(
			controller.batch({ steps: [click, { ...click, x: 1201 }] })
		).rejects.toThrow();
		expect(debuggerCommands).toEqual([]);
	});
	it("does not use up a named cursor when capacity validation fails", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await controller.click({
			...click,
			pointerId: "active",
			durationMs: 0,
			holdMs: 0,
		});
		const n = debuggerCommands.length;
		await expect(
			controller.batch({
				steps: Array.from({ length: 12 }, (_, i) => ({
					...click,
					pointerId: "p" + i,
				})),
			})
		).rejects.toMatchObject({ statusCode: 409 });
		expect(debuggerCommands).toHaveLength(n);
	});
	it("clears the selected value using Backspace when the replacement is empty", async () => {
		const { controller, debuggerCommands, win } = createPointerHarness();
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce("");
		await controller.batch({ steps: [{ ...edit, text: "" }] });
		expect(debuggerCommands.some((c) => c.params?.key === "Backspace")).toBe(
			true
		);
		expect(debuggerCommands.some((c) => c.method === "Input.insertText")).toBe(
			false
		);
	});
	it("stops on focus loss before inserting text and releases the queue for the next caller", async () => {
		const { controller, win, debuggerCommands } = createPointerHarness();
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(false);
		await expect(
			controller.batch({ steps: [click, edit, click] })
		).rejects.toMatchObject({
			statusCode: 409,
			message: expect.stringContaining("step 2 after 1 completed"),
		});
		expect(
			debuggerCommands.filter((c) => c.params?.type === "mousePressed")
		).toHaveLength(2);
		expect(debuggerCommands.some((c) => c.method === "Input.insertText")).toBe(
			false
		);
		expect(win.webContents.debugger.isAttached()).toBe(false);
		expect(win.webContents.backgroundThrottling).toBe(true);
		await controller.batch({ steps: [click] });
	});
	it("releases a blocked field read at the deadline without dispatching delayed input", async () => {
		const { controller, win, debuggerCommands } = createPointerHarness();
		let finish!: (success: boolean) => void;
		const blocked = new Promise<boolean>((resolve) => {
			finish = resolve;
		});
		vi.mocked(win.webContents.executeJavaScript).mockReturnValueOnce(blocked);
		await expect(
			controller.batch({ steps: [edit, click], deadline: Date.now() + 100 })
		).rejects.toMatchObject({ statusCode: 504 });
		expect(win.webContents.debugger.isAttached()).toBe(false);
		expect(win.webContents.backgroundThrottling).toBe(true);
		finish(true);
		await controller.batch({ steps: [click] });
		expect(
			debuggerCommands
				.filter((c) => c.params?.type === "mousePressed")
				.map((c) => c.params?.x)
		).toEqual([click.x]);
	});
	it("stops on truncation before Tab without including text in the error", async () => {
		const { controller, win, debuggerCommands } = createPointerHarness();
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce("字幕");
		await expect(
			controller.batch({ steps: [edit, click] })
		).rejects.toMatchObject({
			statusCode: 409,
			message:
				"Pointer batch stopped at step 1 after 0 completed. Field did not accept the requested value.",
		});
		expect(debuggerCommands.some((c) => c.params?.key === "Tab")).toBe(false);
		expect(
			debuggerCommands.filter((c) => c.params?.type === "mousePressed")
		).toHaveLength(1);
	});
	it("keeps the debugger session until a rejected edit can paint", async () => {
		const { controller, win } = createPointerHarness();
		let painted!: () => void;
		const frame = new Promise<void>((resolve) => {
			painted = resolve;
		});
		const inspect = vi
			.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce("truncated")
			.mockReturnValueOnce(frame);
		const result = expect(
			controller.batch({ steps: [edit] })
		).rejects.toMatchObject({ statusCode: 409 });
		await vi.waitFor(() =>
			expect(inspect).toHaveBeenLastCalledWith(
				expect.stringContaining("requestAnimationFrame")
			)
		);
		expect(win.webContents.debugger.isAttached()).toBe(true);
		painted();
		await result;
		expect(win.webContents.debugger.isAttached()).toBe(false);
	});
	it("preserves the field error when the renderer navigates during paint", async () => {
		const { controller, win } = createPointerHarness();
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(false)
			.mockRejectedValueOnce(new Error("navigated"));
		await expect(controller.batch({ steps: [edit] })).rejects.toMatchObject({
			statusCode: 409,
			message: expect.stringContaining("have focus"),
		});
		expect(win.webContents.debugger.isAttached()).toBe(false);
	});
	it("bounds paint waits even without a caller deadline", async () => {
		const { controller, win } = createPointerHarness();
		vi.useFakeTimers();
		try {
			const inspect = vi
				.mocked(win.webContents.executeJavaScript)
				.mockResolvedValueOnce(false)
				.mockReturnValueOnce(new Promise<never>(() => {}));
			const done = expect(
				controller.batch({ steps: [edit] })
			).rejects.toMatchObject({ statusCode: 409 });
			await vi.advanceTimersByTimeAsync(0);
			expect(inspect).toHaveBeenCalledTimes(2);
			await vi.advanceTimersByTimeAsync(200);
			await done;
			expect(win.webContents.debugger.isAttached()).toBe(false);
		} finally {
			vi.useRealTimers();
		}
	});
	it("blocks expired requests before dispatch", async () => {
		const { controller, debuggerCommands } = createPointerHarness();
		await expect(
			controller.batch({ steps: [click], deadline: Date.now() - 1 })
		).rejects.toMatchObject({ statusCode: 504 });
		expect(debuggerCommands).toHaveLength(0);
	});
});
