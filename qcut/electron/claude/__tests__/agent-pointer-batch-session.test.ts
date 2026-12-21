import { describe, expect, it, vi } from "vitest";
import { MAX_NAMED_POINTERS } from "../../types/claude-pointer-api.js";
import { createPointerHarness } from "./agent-pointer-harness.js";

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
	it.each([
		"\r\n",
		"\r",
		"\n",
	])("accepts multiline text separated by %j", async (newline) => {
		const { controller, win, debuggerCommands } = createPointerHarness();
		const text = "第一行\nNext cue";
		vi.mocked(win.webContents.executeJavaScript)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(true)
			.mockResolvedValueOnce(text);
		await controller.batch({
			steps: [{ ...edit, text: "第一行" + newline + "Next cue" }],
		});
		expect(debuggerCommands).toContainEqual({
			method: "Input.insertText",
			params: { text },
		});
		expect(debuggerCommands.at(-1)?.params).toMatchObject({
			type: "keyUp",
			key: "Tab",
		});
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
		const active = { pointerId: "active" };
		const before = { ...controller.getState(active) };
		const commandCount = debuggerCommands.length;
		const clicks = ({ prefix, count }: { prefix: string; count: number }) =>
			Array.from({ length: count }, (_, index) => ({
				...click,
				pointerId: prefix + index,
			}));
		await expect(
			controller.batch({
				steps: clicks({ prefix: "rejected", count: MAX_NAMED_POINTERS }),
			})
		).rejects.toMatchObject({ statusCode: 409 });
		expect(debuggerCommands).toHaveLength(commandCount);
		expect(controller.getState(active)).toEqual(before);

		const steps = clicks({ prefix: "accepted", count: MAX_NAMED_POINTERS - 1 });
		const results = await controller.batch({ steps });
		expect(results.map(({ result }) => result.pointerId)).toEqual(
			steps.map(({ pointerId }) => pointerId)
		);
		expect(controller.getState(active)).toEqual(before);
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
