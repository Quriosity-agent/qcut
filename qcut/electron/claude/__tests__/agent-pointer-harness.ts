import { vi } from "vitest";
import type { BrowserWindow, MouseInputEvent } from "electron";
import { AgentPointerController } from "../handlers/agent-pointer-controller.js";
import type { AgentPointerResolvedTarget } from "../../types/claude-api.js";

type DebuggerListener = (
	event: unknown,
	method: string,
	params: Record<string, unknown>
) => void;

export const INTERCEPTED_DRAG_DATA = {
	items: [{ mimeType: "application/x-media-item", data: '{"id":"media-1"}' }],
	dragOperationsMask: 1,
};

export function createPointerHarness({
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
