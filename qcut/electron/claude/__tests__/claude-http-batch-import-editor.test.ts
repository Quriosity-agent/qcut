/**
 * N15 (2026-10-28 trailer report): right after a batch import, the second
 * add-element timed out and its element was not placed, because the editor
 * only loaded the imported files on the first add. A batch import now waits
 * for the editor to load what it copied.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MEDIA_IMPORT_HTTP_TIMEOUT_MS } from "../handlers/claude-media-deadlines.js";
import type { BatchImportResult } from "../../types/claude-api.js";
import {
	answerBatchImport,
	BATCH_IMPORT_EDITOR_WAIT_MS,
	loadBatchImportInEditor,
	remainingImportWaitMs,
} from "../http/claude-http-batch-import-editor.js";

function copied(index: number, name: string): BatchImportResult {
	return {
		index,
		success: true,
		mediaFile: {
			id: `media_${name}`,
			name,
			path: `/projects/p/media/imported/${name}`,
			type: "video",
			size: 1000 + index,
			createdAt: 0,
			modifiedAt: 0,
		},
	};
}

describe("batch import loads the copied files in the editor", () => {
	it("keeps time for metadata after a slow copy without overrunning the HTTP deadline", () => {
		const afterCopy = (now: number) =>
			remainingImportWaitMs({ copyStartedAt: 0, now });
		expect(afterCopy(35_000)).toBe(BATCH_IMPORT_EDITOR_WAIT_MS);
		expect(afterCopy(MEDIA_IMPORT_HTTP_TIMEOUT_MS - 8_000)).toBe(3000);
		expect(afterCopy(MEDIA_IMPORT_HTTP_TIMEOUT_MS + 1)).toBe(0);
	});
	afterEach(() => vi.useRealTimers());

	it("waits for each file in order and marks it ready", async () => {
		const order: string[] = [];
		const requestMediaImport = vi.fn(async ({ name }: { name: string }) => {
			order.push(name);
		});
		const results = await loadBatchImportInEditor({
			accessor: { requestMediaImport },
			projectId: "p",
			results: [
				copied(0, "sub01.mov"),
				{ index: 1, success: false, error: "File not found" },
				copied(2, "sub02.mov"),
			],
		});

		expect(order).toEqual(["sub01.mov", "sub02.mov"]);
		expect(requestMediaImport).toHaveBeenCalledWith({
			id: "media_sub01.mov",
			name: "sub01.mov",
			path: "/projects/p/media/imported/sub01.mov",
			projectId: "p",
			size: 1000,
			type: "video",
		});
		expect(results.map((result) => result.editorReady)).toEqual([
			true,
			undefined,
			true,
		]);
		expect(results[1]).toEqual({
			index: 1,
			success: false,
			error: "File not found",
		});
	});

	it("names what the editor could not load", async () => {
		const results = await loadBatchImportInEditor({
			accessor: {
				requestMediaImport: vi
					.fn()
					.mockRejectedValue(new Error("Imported media could not be read")),
			},
			projectId: "p",
			results: [copied(0, "sub01.mov")],
		});

		expect(results[0]).toMatchObject({ success: true, editorReady: false });
		expect(results[0].warning).toContain("Imported media could not be read");
	});

	it("stops waiting after its budget but still sends the rest", async () => {
		vi.useFakeTimers();
		const pending: Array<() => void> = [];
		const requestMediaImport = vi.fn(
			() => new Promise<void>((resolve) => pending.push(resolve))
		);
		const loading = loadBatchImportInEditor({
			accessor: { requestMediaImport },
			projectId: "p",
			results: [copied(0, "sub01.mov"), copied(1, "sub02.mov")],
			waitMs: 1000,
		});
		await vi.advanceTimersByTimeAsync(1000);
		const results = await loading;

		// The second file was still handed to the editor to load.
		expect(requestMediaImport).toHaveBeenCalledTimes(2);
		expect(results.map((result) => result.editorReady)).toEqual([false, false]);
		expect(results[0].warning).toContain("still loading");
		for (const resolve of pending) resolve();
	});

	// Review of PR #526: the wait began after the copy, so a slow copy could
	// push the answer past the CLI's 30 s.
	it("counts the copy against its budget, still sending every file", async () => {
		const requestMediaImport = vi.fn(() => new Promise<void>(() => {}));
		const results = await loadBatchImportInEditor({
			accessor: { requestMediaImport },
			projectId: "p",
			results: [copied(0, "sub01.mov"), copied(1, "sub02.mov")],
			startedAt: Date.now() - BATCH_IMPORT_EDITOR_WAIT_MS,
		});

		expect(requestMediaImport).toHaveBeenCalledTimes(2);
		expect(results.map((result) => result.editorReady)).toEqual([false, false]);
		expect(results[1].warning).toContain("still loading");
	});

	// 2026-11-08 report, Q5: the answer carries each file's length. Review of
	// PR #535: probing first ate into the editor's wait, so the two now run
	// side by side within it.
	it("reads the files' lengths while the editor loads them, within the same wait", async () => {
		const events: string[] = [];
		let finishLoad = () => {};
		const requestMediaImport = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					events.push("load started");
					finishLoad = resolve;
				})
		);
		const probe = vi.fn(
			async ({ results }: { results: BatchImportResult[] }) => {
				events.push("probe started");
				finishLoad();
				return results.map((result) =>
					result.mediaFile
						? { ...result, mediaFile: { ...result.mediaFile, duration: 6 } }
						: result
				);
			}
		);
		const startedAt = Date.now();
		const results = await answerBatchImport({
			accessor: { requestMediaImport },
			projectId: "p",
			results: [
				copied(0, "G1.mp4"),
				{ index: 1, success: false, error: "File not found" },
			],
			probe,
			startedAt,
			waitMs: 60_000,
		});

		expect(events).toEqual(["load started", "probe started"]);
		expect(probe).toHaveBeenCalledWith(
			expect.objectContaining({ deadline: startedAt + 60_000 })
		);
		expect(results[0]).toMatchObject({
			editorReady: true,
			mediaFile: { name: "G1.mp4", duration: 6 },
		});
		expect(results[1]).toEqual({
			index: 1,
			success: false,
			error: "File not found",
		});
	});

	it("leaves the results alone without an editor to ask", async () => {
		const results = [copied(0, "sub01.mov")];
		await expect(
			loadBatchImportInEditor({ accessor: {}, projectId: "p", results })
		).resolves.toBe(results);
	});
});
