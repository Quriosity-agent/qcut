/**
 * Editor pointer CLI entry: dispatches `editor:pointer:*` commands and re-exports the pointer handlers.
 *
 * @module electron/native-pipeline/cli/cli-handlers-pointer
 */

import { resolveJsonInput } from "../editor/editor-api-types.js";
import type { EditorApiClient } from "../editor/editor-api-client.js";
import type { CLIRunOptions, CLIResult } from "./cli-runner/types.js";
import {
	NAMED_POINTER_CAPABILITY,
	requiresNamedPointerSupport,
	waitForRequestedState,
} from "./cli-handlers-pointer-targets.js";
import {
	pointerScope,
	windowScopeError,
	postTargetAction,
	handleDrag,
	handleScroll,
	handleDropFiles,
	handleHitTest,
} from "./cli-handlers-pointer-actions.js";
import {
	clickTimingError,
	unsupportedHoldError,
	CLICK_HOLD_CAPABILITY,
} from "./cli-handlers-pointer-click.js";
import { runPointerSequence } from "./cli-handlers-pointer-sequence.js";

export async function handlePointerCommand({
	client,
	options,
}: {
	client: EditorApiClient;
	options: CLIRunOptions;
}): Promise<CLIResult> {
	const action = options.command.split(":")[2];
	if (action === "sequence") return runPointerSequence({ client, options });
	const invalid =
		windowScopeError(options) ??
		unsupportedHoldError({ action, holdMs: options.holdMs });
	if (invalid) return invalid;
	if (action === "click") {
		const timingError = clickTimingError(options);
		if (timingError) return timingError;
	}
	if (action === "click" && options.holdMs !== undefined) {
		await client.requireCapability(CLICK_HOLD_CAPABILITY);
	} else if (
		requiresNamedPointerSupport({
			action,
			pointerId: options.pointerId,
			windowId: options.windowId,
		})
	) {
		await client.requireCapability(NAMED_POINTER_CAPABILITY);
	}
	switch (action) {
		case "swarm": {
			if (!options.data)
				return {
					success: false,
					error: "Supply a JSON array of named pointer targets with --data.",
				};
			const pointers = await resolveJsonInput(options.data);
			const data = await client.post("/api/claude/pointer/swarm", {
				pointers,
				windowId: options.windowId,
				durationMs: options.durationMs,
			});
			return { success: true, data };
		}
		case "move":
		case "hover":
		case "click":
		case "double-click":
		case "right-click":
			return await postTargetAction({ client, options, action });
		case "drag":
			return await handleDrag({ client, options });
		case "wait-for": {
			const requested = options.target ?? options.text;
			if (!requested) {
				return {
					success: false,
					error: "Pointer wait-for requires --target or --text",
				};
			}
			return await waitForRequestedState({
				windowId: options.windowId,
				client,
				value: requested,
				timeoutMs: options.timeoutMs,
				intervalMs: options.intervalMs,
				projectId: options.projectId,
			});
		}
		case "scroll":
			return await handleScroll({ client, options });
		case "hide": {
			const data = await client.post(
				"/api/claude/pointer/hide",
				pointerScope(options)
			);
			return { success: true, data };
		}
		case "state": {
			const data = await client.get(
				"/api/claude/pointer/state",
				options.pointerId !== undefined || options.windowId !== undefined
					? {
							...(options.pointerId !== undefined
								? { pointerId: options.pointerId }
								: {}),
							...(options.windowId !== undefined
								? { windowId: String(options.windowId) }
								: {}),
						}
					: undefined
			);
			return { success: true, data };
		}
		case "hit-test":
			return await handleHitTest({ client, options });
		case "drop-files":
			return await handleDropFiles({ client, options });
		default:
			return {
				success: false,
				error: `Unknown pointer action: ${action ?? ""}. Available: swarm, move, hover, click, double-click, right-click, drag, scroll, wait-for, sequence, hide, state, hit-test, drop-files`,
			};
	}
}

export {
	handleKeyboardCommand,
	handleWindowsCommand,
} from "./cli-handlers-pointer-actions.js";
export { waitForEditorUi } from "./cli-handlers-pointer-targets.js";
export { runPointerSequence } from "./cli-handlers-pointer-sequence.js";
