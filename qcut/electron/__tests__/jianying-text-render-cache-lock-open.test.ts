import {
	mkdtemp,
	open,
	readFile,
	rm,
	unlink,
	writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withJianyingTextRenderCacheLock } from "../jianying-text-runtime/render-cache-lock.js";

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return { ...fs, open: vi.fn(fs.open), unlink: vi.fn(fs.unlink) };
});

const platform = Object.getOwnPropertyDescriptor(process, "platform");
const denied = Object.assign(new Error("open denied"), { code: "EPERM" });
const cacheKey = "b".repeat(64);
const task = vi.fn(async () => "rendered");
let cacheRoot: string;

function render({
	timeoutMs = 5_000,
	throwIfCancelled = () => undefined,
}: {
	timeoutMs?: number;
	throwIfCancelled?: () => void;
} = {}) {
	return withJianyingTextRenderCacheLock({
		cacheKey,
		cacheRoot,
		options: { timeoutMs, retryMs: 1 },
		task,
		throwIfCancelled,
	});
}

describe("exclusive render cache lock creation", () => {
	beforeEach(async () => {
		cacheRoot = await mkdtemp(path.join(os.tmpdir(), "qcut-text-lock-open-"));
		Object.defineProperty(process, "platform", { value: "win32" });
	});

	afterEach(async () => {
		if (platform) Object.defineProperty(process, "platform", platform);
		vi.resetAllMocks();
		await rm(cacheRoot, { recursive: true, force: true });
	});

	it("retries a Windows delete-pending lock without relaxing exclusive creation", async () => {
		vi.mocked(open).mockRejectedValueOnce(denied);
		await expect(render()).resolves.toBe("rendered");
		expect(open).toHaveBeenCalledTimes(2);
		expect(open).toHaveBeenLastCalledWith(
			path.join(cacheRoot, `${cacheKey}.lock`),
			"wx",
			0o600
		);
		expect(task).toHaveBeenCalledTimes(1);
		expect(unlink).toHaveBeenCalledTimes(1);
	});

	it("surfaces persistent denial without deleting another owner's lock", async () => {
		const lockPath = path.join(cacheRoot, `${cacheKey}.lock`);
		await writeFile(lockPath, "another owner");
		vi.mocked(open).mockRejectedValue(denied);
		await expect(render()).rejects.toBe(denied);
		expect(open).toHaveBeenCalledTimes(4);
		expect(unlink).not.toHaveBeenCalled();
		expect(task).not.toHaveBeenCalled();
		expect(await readFile(lockPath, "utf8")).toBe("another owner");
	});

	it("honors cancellation before retrying an exclusive open", async () => {
		vi.mocked(open).mockRejectedValueOnce(denied);
		const throwIfCancelled = () => {
			if (vi.mocked(open).mock.calls.length) throw new Error("cancelled");
		};
		await expect(render({ throwIfCancelled })).rejects.toThrow("cancelled");
		expect(open).toHaveBeenCalledTimes(1);
		expect(task).not.toHaveBeenCalled();
	});

	it("does not retry past the deadline", async () => {
		vi.mocked(open).mockRejectedValueOnce(denied);
		await expect(render({ timeoutMs: 0 })).rejects.toBe(denied);
		expect(open).toHaveBeenCalledTimes(1);
		expect(task).not.toHaveBeenCalled();
	});

	it.each([
		{ osName: "linux", code: "EPERM" },
		{ osName: "win32", code: "EACCES" },
	])("propagates $code on $osName immediately", async ({ osName, code }) => {
		Object.defineProperty(process, "platform", { value: osName });
		const failure = Object.assign(new Error("open failed"), { code });
		vi.mocked(open).mockRejectedValueOnce(failure);
		await expect(render()).rejects.toBe(failure);
		expect(open).toHaveBeenCalledTimes(1);
		expect(task).not.toHaveBeenCalled();
	});
});
