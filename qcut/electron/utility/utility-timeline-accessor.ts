import type {
	ClaudeBatchAddElementRequest,
	ClaudeBatchAddResponse,
	ClaudeBatchDeleteItemRequest,
	ClaudeBatchDeleteResponse,
	ClaudeBatchUpdateItemRequest,
	ClaudeBatchUpdateResponse,
	ClaudeElement,
} from "../types/claude-api.js";
import {
	TIMELINE_ADD_ELEMENT_TIMEOUT_MS,
	TIMELINE_BATCH_MAIN_TIMEOUT_MS,
	withTimelineBatchTimeoutContext,
} from "../claude/utils/timeline-batch-deadline.js";

export type UtilityRequestFromMain = (
	channel: string,
	data: Record<string, unknown>,
	options?: { timeoutMs?: number }
) => Promise<unknown>;

export function createUtilityTimelineMutationAccessor({
	requestFromMain,
}: {
	requestFromMain: UtilityRequestFromMain;
}): {
	requestAddElement: (
		projectId: string,
		element: Partial<ClaudeElement>,
		correlationId?: string
	) => Promise<void>;
	batchAddElements: (
		projectId: string,
		elements: ClaudeBatchAddElementRequest[],
		correlationId?: string
	) => Promise<ClaudeBatchAddResponse>;
	batchUpdateElements: (
		updates: ClaudeBatchUpdateItemRequest[],
		correlationId?: string
	) => Promise<ClaudeBatchUpdateResponse>;
	batchDeleteElements: (
		elements: ClaudeBatchDeleteItemRequest[],
		ripple: boolean,
		correlationId?: string
	) => Promise<ClaudeBatchDeleteResponse>;
} {
	async function batch<T>({
		channel,
		data,
	}: {
		channel: string;
		data: Record<string, unknown>;
	}): Promise<T> {
		try {
			return (await requestFromMain(channel, data, {
				timeoutMs: TIMELINE_BATCH_MAIN_TIMEOUT_MS,
			})) as T;
		} catch (error) {
			throw withTimelineBatchTimeoutContext({ error });
		}
	}
	return {
		requestAddElement: async (projectId, element, correlationId) => {
			// Main waits up to 25 s for the editor; the default 10 s here
			// would give up first and report a placement that still happens.
			await requestFromMain(
				"timeline:add-element",
				{ correlationId, element, projectId },
				{ timeoutMs: TIMELINE_ADD_ELEMENT_TIMEOUT_MS + 2000 }
			);
		},
		batchAddElements: (projectId, elements, correlationId) =>
			batch({
				channel: "batch-add-elements",
				data: { correlationId, elements, projectId },
			}),
		batchUpdateElements: (updates, correlationId) =>
			batch({
				channel: "batch-update-elements",
				data: { correlationId, updates },
			}),
		batchDeleteElements: (elements, ripple, correlationId) =>
			batch({
				channel: "batch-delete-elements",
				data: { correlationId, elements, ripple },
			}),
	};
}
