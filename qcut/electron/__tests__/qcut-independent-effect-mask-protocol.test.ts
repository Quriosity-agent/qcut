// @vitest-environment node
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSkinWorker } from "../qcut-independent-filter/independent-skin-mask.js";

vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	spawn: vi.fn(),
}));

const frame = { width: 1, height: 1, rgba: Buffer.alloc(4) };
const mask = Buffer.concat([
	Buffer.of(128, 0, 0, 0, 128, 0, 0, 0),
	Buffer.alloc(128 * 128, 123),
]);
function launch({ timeoutMs }: { timeoutMs?: number } = {}) {
	const child = Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		stderr: new PassThrough(),
		killed: false,
		exitCode: null,
		kill: vi.fn(() => {
			child.killed = true;
			queueMicrotask(() => child.emit("close"));
			return true;
		}),
	});
	vi.mocked(spawn).mockReturnValueOnce(
		child as unknown as ReturnType<typeof spawn>
	);
	const worker = startSkinWorker({
		paths: { python: "py", script: "seg", runtime: "root" },
		short: 128,
		backend: "portrait",
		effectProtocol: true,
		timeoutMs,
	});
	return { child, worker };
}

describe("managed portrait protocol", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
	});
	afterEach(() => {
		vi.clearAllMocks();
		vi.useRealTimers();
	});
	it("separates cold imports from inference and waits for a full reset acknowledgement", async () => {
		const { child, worker } = launch();
		const output = worker.render(frame);
		vi.advanceTimersByTime(479999);
		child.stdout.write("QMASK");
		expect(child.stdin.readableLength).toBe(0);
		await expect(worker.render(frame)).rejects.toThrow(/busy/);
		child.stdout.write("RDY");
		await worker.initialized;
		expect(child.stdin.read(12)).toEqual(
			Buffer.of(1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0)
		);
		vi.advanceTimersByTime(119999);
		child.stdout.write(mask);
		expect((await output).bytes[0]).toBe(123);
		const reset = worker.reset();
		expect(child.stdin.read(8)).toEqual(Buffer.alloc(8));
		child.stdout.write("QMAS");
		await expect(worker.render(frame)).rejects.toThrow(/busy/);
		child.stdout.write("KRST");
		await reset;
		const next = worker.render(frame);
		vi.advanceTimersByTime(30_001);
		child.stdout.write(mask);
		await expect(next).resolves.toMatchObject({ width: 128, height: 128 });
		const timeout = expect(worker.render(frame)).rejects.toThrow(
			/inference timed out/
		);
		vi.advanceTimersByTime(30_000);
		await timeout;
		await worker.dispose();
		expect(child.kill).toHaveBeenCalledOnce();
	});
	it("honors a shorter explicit timeout across both phases", async () => {
		const { worker, child } = launch({ timeoutMs: 200 });
		const result = expect(worker.render(frame)).rejects.toThrow(/timed out/);
		vi.advanceTimersByTime(190);
		child.stdout.write("QMASKRDY");
		await worker.initialized;
		vi.advanceTimersByTime(10);
		await result;
		await worker.dispose();
	});
	it.each([
		"timeout",
		"unexpected",
		"extra",
		"cancel",
	])("stops a bad bootstrap: %s", async (mode) => {
		const { worker, child } = launch();
		const result = expect(worker.render(frame)).rejects.toThrow();
		if (mode === "timeout") vi.advanceTimersByTime(480000);
		if (mode === "unexpected") child.stdout.write("QMASKRST");
		if (mode === "extra") child.stdout.write("QMASKRDYx");
		if (mode === "cancel") await worker.dispose();
		await result;
		expect(worker.failed).toBe(true);
		expect(child.stdin.readableLength).toBe(0);
		expect(vi.getTimerCount()).toBe(0);
	});
	it.each([
		"timeout",
		"bad-ack",
		"eof",
	])("discards the worker on reset %s", async (mode) => {
		const { worker, child } = launch();
		child.stdout.write("QMASKRDY");
		const output = worker.render(frame);
		child.stdout.write(mask);
		await output;
		const reset = expect(worker.reset()).rejects.toThrow();
		if (mode === "timeout") vi.advanceTimersByTime(2000);
		if (mode === "bad-ack") child.stdout.write("QMASKRDY");
		if (mode === "eof") child.emit("close");
		await reset;
		expect(worker.failed).toBe(true);
		await expect(worker.render(frame)).rejects.toThrow();
		expect(vi.getTimerCount()).toBe(0);
	});
});
