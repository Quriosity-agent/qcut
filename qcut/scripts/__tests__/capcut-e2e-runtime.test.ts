import { describe, expect, it } from "vitest";
import {
	EXPECTED_FFMPEG_VERSION,
	parseBundledToolVersion,
	runCommand,
} from "../capcut-e2e/runtime.js";

interface MutableBunRuntime {
	spawn: (...args: unknown[]) => unknown;
}

describe("CapCut E2E command runtime", () => {
	it("handles stream failures that occur after a command timeout", async () => {
		const originalRuntime = (globalThis as { Bun?: MutableBunRuntime }).Bun;
		const streamControllers: Array<{ error(reason?: unknown): void }> = [];
		const createPendingStream = () =>
			new ReadableStream<Uint8Array>({
				start(controller) {
					streamControllers.push(controller);
				},
			});
		const unhandledRejections: unknown[] = [];
		const recordUnhandledRejection = (reason: unknown) => {
			unhandledRejections.push(reason);
		};
		process.on("unhandledRejection", recordUnhandledRejection);
		Reflect.set(globalThis, "Bun", {
			spawn: () => ({
				exited: new Promise<number>(() => {}),
				kill: () => {},
				stderr: createPendingStream(),
				stdout: createPendingStream(),
			}),
		});

		try {
			await expect(
				runCommand({
					args: [],
					command: "timeout-fixture",
					timeoutMilliseconds: 1,
				})
			).rejects.toThrow("timeout-fixture timed out after 1 milliseconds");

			for (const controller of streamControllers) {
				controller.error(new Error("late stream failure"));
			}
			await new Promise((resolve) => setTimeout(resolve, 20));

			expect(unhandledRejections).toEqual([]);
		} finally {
			if (originalRuntime) {
				Reflect.set(globalThis, "Bun", originalRuntime);
			} else {
				Reflect.deleteProperty(globalThis, "Bun");
			}
			process.off("unhandledRejection", recordUnhandledRejection);
		}
	});
});

describe("CapCut E2E version binding", () => {
	it.each([
		"ffmpeg",
		"ffprobe",
	] as const)("accepts the pinned %s release and BtbN banners", (tool) => {
		for (const token of [
			"9.1-https://www.martin-riedl.de",
			"n9.1-70-g8012bd6348",
		]) {
			const banner = `${tool} version ${token} Copyright`;
			expect(
				parseBundledToolVersion({
					tool,
					toolPath: tool,
					stdout: `${banner}\nconfiguration: ...`,
					stderr: "",
				})
			).toEqual({
				banner,
				path: tool,
				version: EXPECTED_FFMPEG_VERSION,
			});
		}
	});

	it.each([
		"",
		"ffmpeg version 8.1.2",
		"ffmpeg version 9.10",
		"ffmpeg version 9.1.1",
		"ffmpeg version n9x1",
		"ffprobe version 9.1",
	])("rejects a missing, wrong-tool or stale banner (%s)", (stdout) => {
		expect(() =>
			parseBundledToolVersion({
				tool: "ffmpeg",
				toolPath: "ffmpeg",
				stdout,
				stderr: "",
			})
		).toThrow();
	});
});
