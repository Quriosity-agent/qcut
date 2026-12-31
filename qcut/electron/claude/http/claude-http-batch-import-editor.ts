/**
 * Batch import hands what it copied to the open editor.
 *
 * A batch import used to only copy the files into the project folder; the
 * editor loaded all of them on the first add-element afterwards, which could
 * outlast that add's wait, so the add reported a timeout and the element was
 * not placed (N15, 2026-10-28 trailer report). Now the editor loads each file
 * before the import answers, the same way a single import with metadata does,
 * and the answer says per file whether the editor has it.
 *
 * @module electron/claude/http/claude-http-batch-import-editor
 */

import {
	MEDIA_IMPORT_HTTP_TIMEOUT_MS,
	UTILITY_BRIDGE_MARGIN_MS,
} from "../handlers/claude-media-deadlines.js";
import type { BatchImportResult } from "../../types/claude-api.js";
import type { WindowAccessor } from "./claude-http-shared-routes.js";

export const BATCH_IMPORT_EDITOR_WAIT_MS = 20_000;

export function remainingImportWaitMs({
	copyStartedAt,
	now = Date.now(),
}: {
	copyStartedAt: number;
	now?: number;
}): number {
	const available =
		MEDIA_IMPORT_HTTP_TIMEOUT_MS -
		UTILITY_BRIDGE_MARGIN_MS -
		(now - copyStartedAt);
	return Math.min(BATCH_IMPORT_EDITOR_WAIT_MS, Math.max(0, available));
}

type Outcome = { loaded: true } | { loaded: false; reason?: string };

/** The request's outcome, or "still loading" once `timeoutMs` passes. */
async function settleWithin({
	request,
	timeoutMs,
}: {
	request: Promise<void>;
	timeoutMs: number;
}): Promise<Outcome> {
	let timer: NodeJS.Timeout | undefined;
	try {
		return await Promise.race([
			request.then(
				(): Outcome => ({ loaded: true }),
				(error): Outcome => ({
					loaded: false,
					reason: error instanceof Error ? error.message : String(error),
				})
			),
			new Promise<Outcome>((resolve) => {
				timer = setTimeout(() => resolve({ loaded: false }), timeoutMs);
			}),
		]);
	} finally {
		if (timer) clearTimeout(timer);
	}
}

/**
 * Asks the editor to load each copied file, one at a time, and waits for it
 * until `waitMs` after `startedAt`. Files left when the time is up are still sent, so the editor keeps
 * loading them; their entries say so.
 */
export async function loadBatchImportInEditor({
	accessor,
	projectId,
	results,
	startedAt = Date.now(),
	waitMs = BATCH_IMPORT_EDITOR_WAIT_MS,
}: {
	accessor: Pick<WindowAccessor, "requestMediaImport">;
	projectId: string;
	results: BatchImportResult[];
	startedAt?: number;
	waitMs?: number;
}): Promise<BatchImportResult[]> {
	if (!accessor.requestMediaImport) return results;
	const deadline = startedAt + waitMs;
	const loaded: BatchImportResult[] = [];
	for (const result of results) {
		const media = result.mediaFile;
		if (!result.success || !media) {
			loaded.push(result);
			continue;
		}
		const request = accessor.requestMediaImport({
			id: media.id,
			name: media.name,
			path: media.path,
			projectId,
			size: media.size,
			type: media.type,
		});
		const remaining = deadline - Date.now();
		if (remaining <= 0) request.catch(() => undefined);
		const outcome: Outcome =
			remaining > 0
				? await settleWithin({ request, timeoutMs: remaining })
				: { loaded: false };
		loaded.push(
			outcome.loaded
				? { ...result, editorReady: true }
				: {
						...result,
						editorReady: false,
						warning: outcome.reason
							? `Copied, but the editor could not load it (${outcome.reason}); editor:timeline:add-element tries again.`
							: "Copied; the editor is still loading it. editor:timeline:add-element waits for it.",
					}
		);
	}
	return loaded;
}

/**
 * A batch import's answer: the editor loads each copied file while `probe`
 * reads its length, size and frame rate (the fields media list reports),
 * both within the same wait from `startedAt`. The probes do not hold up the
 * editor's loading, and neither holds the answer past the wait.
 */
export async function answerBatchImport({
	accessor,
	projectId,
	results,
	probe,
	startedAt = Date.now(),
	waitMs = BATCH_IMPORT_EDITOR_WAIT_MS,
}: {
	accessor: Pick<WindowAccessor, "requestMediaImport">;
	projectId: string;
	results: BatchImportResult[];
	probe: (request: {
		results: BatchImportResult[];
		deadline: number;
	}) => Promise<BatchImportResult[]>;
	startedAt?: number;
	waitMs?: number;
}): Promise<BatchImportResult[]> {
	const [loaded, probed] = await Promise.all([
		loadBatchImportInEditor({
			accessor,
			projectId,
			results,
			startedAt,
			waitMs,
		}),
		probe({ results, deadline: startedAt + waitMs }),
	]);
	return loaded.map((entry, index) => {
		const mediaFile = probed[index]?.mediaFile;
		return mediaFile ? { ...entry, mediaFile } : entry;
	});
}
