// @vitest-environment node
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTrackerPool } from "../qcut-independent-effect/landmark-pool.js";

vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	spawn: vi.fn(),
}));

const input = Buffer.alloc(4);
const payload = Buffer.from("BCDR");
const portrait = "effect_portrait_flow.py";
const expression = "effect_expression_head.py";

interface LaunchOptions {
	script?: string;
	flags?: string[];
	timeoutMs?: number;
	deferred?: boolean;
}

function fixture({
	script = "effect_face_worker.py",
	flags = [],
	timeoutMs,
	deferred = false,
}: LaunchOptions = {}) {
	const child = Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		exitCode: null,
		kill: vi.fn(() => {
			queueMicrotask(() => child.emit("close"));
			return true;
		}),
		ref: vi.fn(),
		unref: vi.fn(),
	});
	vi.mocked(spawn).mockReturnValueOnce(
		child as unknown as ReturnType<typeof spawn>
	);
	const pool = createTrackerPool();
	const args = [
		"-B",
		"-s",
		"/worker/" + script,
		"1",
		"1",
		"/models",
		...(script === "effect_head_worker.py" ? [] : ["--managed-frames"]),
		...flags,
	];
	const python = "/python";
	const capture = { key: "runtime", layout: Buffer.of(1, 0, 1, 0, 0) };
	if (deferred)
		pool.primeLandmarks({
			python,
			key: capture.key,
			args: [...args, "--await-layout"],
		});
	function acquire() {
		return pool.acquireLandmarks({
			python,
			args,
			key: "one",
			signal: new AbortController().signal,
			packetSize: payload.length,
			compact: false,
			capture,
			timeoutMs,
		});
	}
	return { child, acquire };
}

function launch({ ...options }: LaunchOptions = {}) {
	const { child, acquire } = fixture(options);
	return { child, acquire, worker: acquire() };
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
	vi.unstubAllEnvs();
});

describe("managed effect landmark progress", () => {
	it("keeps raw worker packets independent of an inherited protocol variable", async () => {
		vi.stubEnv("QCUT_EFFECT_LANDMARK_PROTOCOL", "1");
		const { child, worker } = launch({ script: "other.py" });
		expect(spawn).toHaveBeenCalledWith(
			"/python",
			expect.any(Array),
			expect.objectContaining({
				env: expect.objectContaining({ QCUT_EFFECT_LANDMARK_PROTOCOL: "0" }),
			})
		);
		const pending = worker.read({ input });
		child.stdout.write(payload);
		expect(await pending).toEqual(payload);
		worker.abort();
		await worker.close();
	});

	it.each([
		"effect_expression.py",
		"effect_fitting.py",
		"effect_dense_fitting.py",
		"effect_fitting_camera.py",
		"effect_orbit_worker.py",
		"effect_head_worker.py",
	])("frames shared face capture in %s without allowing generator restarts", async (script) => {
		const flags =
			script === "effect_head_worker.py"
				? ["--effect-models", "/face", "--head-models", "/head"]
				: [];
		const { child, worker } = launch({ script, flags });
		const first = worker.read({ input });
		vi.advanceTimersByTime(150_000);
		child.stdout.write(Buffer.concat([Buffer.from("BD"), payload]));
		expect(await first).toEqual(payload);
		const invalid = expect(worker.read({ input })).rejects.toThrow(
			/Invalid effect landmark progress/
		);
		child.stdout.write("C");
		await invalid;
		await worker.close();
	});

	it("separates slow imports, first inference and steady frames, including split payloads", async () => {
		const { child, worker } = launch();
		expect(spawn).toHaveBeenCalledWith(
			"/python",
			expect.any(Array),
			expect.objectContaining({
				env: expect.objectContaining({ QCUT_EFFECT_LANDMARK_PROTOCOL: "1" }),
			})
		);
		const initial = worker.read({ input });
		vi.advanceTimersByTime(479_999);
		child.stdout.write("B");
		vi.advanceTimersByTime(119_999);
		child.stdout.write("DBC");
		child.stdout.write("DR");
		expect(await initial).toEqual(payload);
		const stalled = expect(worker.read({ input })).rejects.toThrow(
			/inference timeout/
		);
		vi.advanceTimersByTime(30_000);
		await stalled;
		await worker.close();
	});

	it.each([
		["", 480_000, /bootstrap timeout/],
		["B", 120_000, /first frame timeout/],
		["BC", 120_000, /style initialization timeout/],
	] as const)("bounds each stage after %s", async (prefix, ms, message) => {
		const { worker, child } = launch({
			script: expression,
			flags: ["--baoman-models", "/models"],
		});
		const stalled = expect(worker.read({ input })).rejects.toThrow(message);
		if (prefix) child.stdout.write(prefix);
		vi.advanceTimersByTime(ms);
		await stalled;
		expect(child.kill).toHaveBeenCalledTimes(1);
		await worker.close();
	});

	it("never extends an explicit caller deadline", async () => {
		const { child, worker } = launch({
			script: portrait,
			flags: ["--portrait-mode", "aged"],
			timeoutMs: 500,
		});
		const stalled = expect(worker.read({ input })).rejects.toThrow(/timeout/);
		vi.advanceTimersByTime(450);
		child.stdout.write("BC");
		vi.advanceTimersByTime(50);
		await stalled;
		await worker.close();
	});

	it("allows only two cartoon generator starts after a blank lead-in", async () => {
		const { child, worker } = launch({
			script: portrait,
			flags: ["--portrait-mode", "cartoon"],
		});
		const blank = worker.read({ input });
		child.stdout.write(Buffer.concat([Buffer.from("BD"), Buffer.alloc(4)]));
		expect(await blank).toEqual(Buffer.alloc(4));
		const first = worker.read({ input });
		child.stdout.write("C");
		vi.advanceTimersByTime(80_000);
		child.stdout.write("DBCDR");
		expect(await first).toEqual(payload);
		const second = worker.read({ input });
		child.stdout.write("CDBCDR");
		expect(await second).toEqual(payload);
		const excess = expect(worker.read({ input })).rejects.toThrow(/progress/);
		child.stdout.write("C");
		await excess;
		await worker.close();
	});

	it("keeps the handshake and consumed generator allowance across reset", async () => {
		const { child, acquire, worker } = launch({
			script: expression,
			flags: ["--baoman-models", "/models"],
		});
		const first = worker.read({ input });
		child.stdout.write("BCDBCDR");
		expect(await first).toEqual(payload);
		const closing = worker.close();
		child.stdout.write("R");
		await closing;
		const second = acquire();
		expect(spawn).toHaveBeenCalledTimes(1);
		const repeated = second.read({ input });
		child.stdout.write("DBCDR");
		expect(await repeated).toEqual(payload);
		const invalid = expect(second.read({ input })).rejects.toThrow(/progress/);
		child.stdout.write("C");
		await invalid;
		await second.close();
	});

	it("starts the deferred idle window only once the worker can read layout", () => {
		const { child } = fixture({ deferred: true });
		vi.advanceTimersByTime(479_999);
		expect(child.kill).not.toHaveBeenCalled();
		child.stdout.write("L");
		vi.advanceTimersByTime(9_999);
		expect(child.kill).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(child.kill).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("bounds unclaimed layout warmup even if no request arrives", () => {
		const { child } = fixture({ deferred: true });
		vi.advanceTimersByTime(480_000);
		expect(child.kill).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("keeps the original warmup deadline if claimed while loading", async () => {
		const { child, acquire } = fixture({ deferred: true });
		vi.advanceTimersByTime(479_999);
		const worker = acquire();
		const pending = expect(worker.read({ input })).rejects.toThrow(
			/layout warmup timeout/
		);
		vi.advanceTimersByTime(1);
		await pending;
		await worker.close();
		expect(child.kill).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("claims a ready reservation without spending its first-frame budget", async () => {
		const { child, acquire } = fixture({ deferred: true });
		vi.advanceTimersByTime(120_001);
		child.stdout.write("L");
		vi.advanceTimersByTime(9_999);
		const worker = acquire();
		expect(spawn).toHaveBeenCalledTimes(1);
		const pending = worker.read({ input });
		vi.advanceTimersByTime(120_001);
		child.stdout.write("B");
		vi.advanceTimersByTime(119_999);
		child.stdout.write("DLBCD");
		expect(await pending).toEqual(Buffer.from("LBCD"));
		worker.abort();
		await worker.close();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("accepts layout readiness after a claim but before a request", async () => {
		const { child, worker } = launch({ deferred: true });
		child.stdout.write("L");
		vi.advanceTimersByTime(10_000);
		expect(child.kill).not.toHaveBeenCalled();
		const pending = worker.read({ input });
		child.stdout.write("BDBCDR");
		expect(await pending).toEqual(payload);
		worker.abort();
		await worker.close();
	});

	it("consumes coalesced layout progress only once across reset", async () => {
		const { child, acquire, worker } = launch({ deferred: true });
		const first = worker.read({ input });
		child.stdout.write("LBDBCDR");
		expect(await first).toEqual(payload);
		const closing = worker.close();
		child.stdout.write("R");
		await closing;
		const next = acquire();
		expect(spawn).toHaveBeenCalledTimes(1);
		const second = next.read({ input });
		child.stdout.write("DBCDR");
		expect(await second).toEqual(payload);
		next.abort();
		await next.close();
	});

	it.each(["B", "LL"])("rejects invalid layout progress %s", async (data) => {
		const { worker, child } = launch({ deferred: true });
		const invalid = expect(worker.read({ input })).rejects.toThrow(/progress/);
		child.stdout.write(data);
		await invalid;
		await worker.close();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("keeps raw deferred workers on the original idle deadline", () => {
		const { child } = fixture({ deferred: true, script: "face.py" });
		vi.advanceTimersByTime(10_000);
		expect(child.kill).toHaveBeenCalledTimes(1);
	});

	it("handles deferred layout before the first request and cancels during startup", async () => {
		const { child, worker } = launch({ deferred: true });
		expect(spawn).toHaveBeenCalledTimes(1);
		expect(child.stdin.read(5)).toEqual(Buffer.of(1, 0, 1, 0, 0));
		const pending = expect(worker.read({ input })).rejects.toThrow(/cancelled/);
		vi.advanceTimersByTime(120_001);
		worker.abort();
		await pending;
		await worker.close();
		expect(vi.getTimerCount()).toBe(0);
	});

	it.each([
		"X",
		"L",
		"D",
		"BB",
		"BC",
		"BR",
	])("rejects invalid face progress %s", async (data) => {
		const { worker, child } = launch();
		const invalid = expect(worker.read({ input })).rejects.toThrow(/progress/);
		child.stdout.write(data);
		await invalid;
		await worker.close();
	});
});
