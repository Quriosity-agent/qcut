import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { handlePointerCommand } from "../native-pipeline/cli/cli-handlers-pointer.js";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";
import { createClient, makeOptions } from "./editor-pointer-cli-helpers.js";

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
	function recordingOptions() {
		const directory = mkdtempSync(join(tmpdir(), "qcut-window-scope-"));
		onTestFinished(() => rmSync(directory, { recursive: true, force: true }));
		return makeOptions({
			command: "editor:pointer:sequence",
			values: {
				actions: JSON.stringify([{ action: "batch", steps }]),
				windowId: 7,
				record: join(directory, "window-7.mp4"),
			},
		});
	}

	it.each([
		true,
		false,
	])("routes capture and cleanup to the input window on success=%s", async (success) => {
		const options = recordingOptions();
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
				options: { ...recordingOptions(), actions: JSON.stringify(steps) },
			})
		).rejects.toThrow("scoped recording unsupported");
		expect(post).not.toHaveBeenCalled();
	});
});
