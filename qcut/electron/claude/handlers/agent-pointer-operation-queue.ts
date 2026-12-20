import {
	DEFAULT_AGENT_POINTER_INPUT_MODE,
	type AgentPointerInputBackend,
	type AgentPointerInputMode,
} from "../../types/claude-api.js";
import {
	type AgentPointerInput,
	type AgentPointerInputSession,
} from "./agent-pointer-input.js";
import { AgentPointerError } from "./agent-pointer-error.js";

export const POINTER_REQUEST_TIMEOUT_MS = 15_000;

interface AgentPointerInputMetadata {
	inputMode: AgentPointerInputMode;
	backend: AgentPointerInputBackend;
}

export class AgentPointerOperationQueue {
	private readonly input: AgentPointerInput;
	private queue: Promise<void> = Promise.resolve();
	private lastInput: AgentPointerInputMetadata = {
		inputMode: DEFAULT_AGENT_POINTER_INPUT_MODE,
		backend: "cdp-dispatch-mouse-event",
	};

	constructor({ input }: { input: AgentPointerInput }) {
		this.input = input;
	}

	getLastInput(): AgentPointerInputMetadata {
		return { ...this.lastInput };
	}

	run<T>({ operation }: { operation: () => Promise<T> }): Promise<T> {
		// A timed-out queued click must never land after the caller has moved on.
		const deadline = performance.now() + POINTER_REQUEST_TIMEOUT_MS;
		const result = this.queue.then(() => {
			if (performance.now() >= deadline) {
				throw new AgentPointerError({
					statusCode: 504,
					message: "Pointer action expired in the input queue.",
				});
			}
			return operation();
		});
		this.queue = result.then(
			() => undefined,
			() => undefined
		);
		return result;
	}

	runInput<T>({
		inputMode = DEFAULT_AGENT_POINTER_INPUT_MODE,
		operation,
	}: {
		inputMode?: AgentPointerInputMode;
		operation: (input: { session: AgentPointerInputSession }) => Promise<T>;
	}): Promise<T> {
		return this.run({
			operation: async () => {
				const session = await this.input.begin({ inputMode });
				this.lastInput = {
					inputMode: session.inputMode,
					backend: session.backend,
				};
				try {
					return await operation({ session });
				} finally {
					await this.input.end({ session });
				}
			},
		});
	}
}
