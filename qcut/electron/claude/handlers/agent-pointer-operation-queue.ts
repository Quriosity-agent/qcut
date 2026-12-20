import {
	DEFAULT_AGENT_POINTER_INPUT_MODE,
	POINTER_REQUEST_TIMEOUT_MS,
	type AgentPointerInputBackend,
	type AgentPointerInputMode,
} from "../../types/claude-api.js";
import {
	type AgentPointerInput,
	type AgentPointerInputSession,
} from "./agent-pointer-input.js";
import { AgentPointerError } from "./agent-pointer-error.js";

export function assertInputDeadline({ deadline }: { deadline?: number }) {
	if (deadline !== undefined && Date.now() >= deadline) {
		throw new AgentPointerError({
			statusCode: 504,
			message: "Pointer or keyboard request expired.",
		});
	}
}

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

	run<T>({
		operation,
		deadline = Date.now() + POINTER_REQUEST_TIMEOUT_MS,
	}: {
		operation: () => Promise<T>;
		deadline?: number;
	}): Promise<T> {
		const result = this.queue.then(() => {
			assertInputDeadline({ deadline });
			return operation();
		});
		this.queue = result.then(
			() => undefined,
			() => undefined
		);
		return result;
	}

	runInput<T>({
		deadline = Date.now() + POINTER_REQUEST_TIMEOUT_MS,
		inputMode = DEFAULT_AGENT_POINTER_INPUT_MODE,
		operation,
	}: {
		deadline?: number;
		inputMode?: AgentPointerInputMode;
		operation: (input: { session: AgentPointerInputSession }) => Promise<T>;
	}): Promise<T> {
		return this.run({
			deadline,
			operation: async () => {
				const session = await this.input.begin({ inputMode });
				this.lastInput = {
					inputMode: session.inputMode,
					backend: session.backend,
				};
				try {
					assertInputDeadline({ deadline });
					return await operation({ session: { ...session, deadline } });
				} finally {
					await this.input.end({ session });
				}
			},
		});
	}
}
