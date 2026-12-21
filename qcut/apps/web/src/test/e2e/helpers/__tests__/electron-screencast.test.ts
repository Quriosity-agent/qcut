// @vitest-environment node

import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Page } from "@playwright/test";
import ffmpegStaticPath from "ffmpeg-static";
import { describe, expect, it, vi } from "vitest";
import {
	finalFrameEntries,
	frameTick,
	startElectronScreencast,
	verifyScreenDuration,
} from "../electron-screencast";

describe("Electron screencast timeline", () => {
	it("uses the CDP swap time instead of delivery latency", () => {
		const clock = {
			startEpoch: 1761000000,
			elapsed: 2,
			timestamp: 1761000000.5,
		};
		expect(frameTick(clock)).toBe(0);
		expect(frameTick({ ...clock, previous: 3 })).toBe(30);
		expect(frameTick({ ...clock, previous: 45 })).toBe(45);
	});

	it("uses the receipt clock for missing or invalid timestamps", () => {
		const clock = { startEpoch: 100, elapsed: 2, previous: 30 };
		for (const timestamp of [undefined, Number.NaN, 90, 120]) {
			expect(frameTick({ ...clock, timestamp })).toBe(120);
		}
	});

	it("holds a static last frame up to the remaining time and preserves short clips", () => {
		const entry = "file 30.jpg\noption framerate 60\n";
		expect(finalFrameEntries({ tick: 30, elapsed: 1 })).toBe(
			entry + "duration 0.483333\n" + entry
		);
		expect(finalFrameEntries({ tick: 30, elapsed: 0.5 })).toBe(entry);
		expect(finalFrameEntries({ tick: 0, elapsed: 0.001 })).toBe(
			"file 0.jpg\noption framerate 60\n"
		);
	});

	it("rejects missing, empty or mistimed MP4s", () => {
		const report = " Duration: 01:02:03.50, start: 0.000000";
		expect(() =>
			verifyScreenDuration({ report, elapsed: 3723.51 })
		).not.toThrow();
		expect(() => verifyScreenDuration({ report, elapsed: 3724 })).toThrow(
			/differs/
		);
		expect(() =>
			verifyScreenDuration({ report: "Duration: 00:00:00.00", elapsed: 0 })
		).toThrow(/differs/);
		expect(() =>
			verifyScreenDuration({ report: "Duration: N/A", elapsed: 3 })
		).toThrow(/Missing/);
	});
});

describe("Electron screencast lifecycle", () => {
	async function fixture() {
		const folder = await mkdtemp(join(tmpdir(), "qcut-screen-"));
		const outputPath = join(folder, "screen.mp4");
		await writeFile(outputPath, "old capture");
		const session = Object.assign(new EventEmitter(), {
			send: vi.fn(async (_method: string) => {}),
			detach: vi.fn(async () => {}),
		});
		const page = Object.assign(new EventEmitter(), {
			context: () => ({ newCDPSession: async () => session }),
			isClosed: vi.fn(() => false),
		});
		const start = () =>
			startElectronScreencast({ page: page as unknown as Page, outputPath });
		const expectClean = async ({ published = false } = {}) => {
			expect(session.listenerCount("Page.screencastFrame")).toBe(0);
			expect(page.listenerCount("close")).toBe(0);
			expect(session.detach).toHaveBeenCalledOnce();
			expect(await readdir(folder)).toEqual(published ? ["screen.mp4"] : []);
		};
		return {
			page,
			outputPath,
			session,
			start,
			expectClean,
			dispose: () => rm(folder, { recursive: true, force: true }),
		};
	}

	it("publishes a decodable MP4 once and cleans up staged frames", async () => {
		if (!ffmpegStaticPath) throw new Error("ffmpeg-static is unavailable");
		const ffmpeg = promisify(execFile);
		const { stdout } = await ffmpeg(
			ffmpegStaticPath,
			[
				"-nostdin",
				"-v",
				"error",
				"-f",
				"lavfi",
				"-i",
				"color=blue:s=64x48",
				"-frames:v",
				"1",
				"-c:v",
				"mjpeg",
				"-threads",
				"1",
				"-f",
				"image2pipe",
				"pipe:1",
			],
			{ encoding: "buffer" }
		);
		const { session, outputPath, start, expectClean, dispose } =
			await fixture();
		const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
		try {
			const stop = await start();
			session.emit("Page.screencastFrame", {
				data: stdout.toString("base64"),
				metadata: {},
				sessionId: 1,
			});
			clock.mockReturnValue(1500);
			const done = stop();
			expect(stop()).toBe(done);
			await done;
			expect(stop()).toBe(done);
			await expectClean({ published: true });
			const { stderr } = await ffmpeg(ffmpegStaticPath, [
				"-nostdin",
				"-hide_banner",
				"-xerror",
				"-i",
				outputPath,
				"-f",
				"null",
				"-",
			]);
			expect(stderr).toContain("Video: h264");
			verifyScreenDuration({ report: stderr, elapsed: 0.5 });
		} finally {
			clock.mockRestore();
			await dispose();
		}
	}, 20_000);

	it("removes old output and temporary files when capture fails to start", async () => {
		const { session, start, expectClean, dispose } = await fixture();
		try {
			session.send.mockRejectedValueOnce(new Error("Failed to start"));
			await expect(start()).rejects.toThrow("Failed to start");
			await expectClean();
		} finally {
			await dispose();
		}
	});

	it("acknowledges a burst of frames and cleans up even if stop fails", async () => {
		const { session, start, expectClean, dispose } = await fixture();
		try {
			session.send.mockImplementation(async (method) => {
				if (method === "Page.stopScreencast") throw new Error("Failed to stop");
			});
			const stop = await start();
			for (let sessionId = 1; sessionId <= 12; sessionId++) {
				session.emit("Page.screencastFrame", {
					data: "YQ==",
					metadata: {},
					sessionId,
				});
			}
			await expect(stop()).rejects.toThrow("Failed to stop");
			for (let sessionId = 1; sessionId <= 12; sessionId++) {
				expect(session.send).toHaveBeenCalledWith("Page.screencastFrameAck", {
					sessionId,
				});
			}
			await expectClean();
		} finally {
			await dispose();
		}
	});

	it("does not send stop to a closed page or publish an empty video", async () => {
		const { page, session, start, expectClean, dispose } = await fixture();
		try {
			const stop = await start();
			page.isClosed.mockReturnValue(true);
			page.emit("close");
			const done = stop();
			expect(stop()).toBe(done);
			await expect(done).rejects.toThrow(/No Electron screencast frames/);
			expect(session.send).not.toHaveBeenCalledWith("Page.stopScreencast");
			await expectClean();
		} finally {
			await dispose();
		}
	});
});
