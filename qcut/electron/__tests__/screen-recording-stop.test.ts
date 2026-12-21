import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { resolveOutputPath } from "../screen-recording-handler/path-utils.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeStream } from "../screen-recording-handler/file-ops.js";
import {
	setupScreenRecordingIPC,
	forceStopActiveScreenRecordingSession,
} from "../screen-recording-handler/ipc.js";
import {
	getActiveSession,
	setActiveSession,
} from "../screen-recording-handler/session.js";
import {
	cleanupSessionFiles,
	finalizeRecordingOutput,
} from "../screen-recording-handler/transcoder.js";
import type {
	ActiveScreenRecordingSession,
	StopScreenRecordingOptions,
} from "../screen-recording-handler/types.js";

type RecordingHandler = (
	event: { sender: { id: number } },
	options: StopScreenRecordingOptions
) => Promise<unknown>;

const handle = vi.hoisted(() =>
	vi.fn<(channel: string, handler: RecordingHandler) => void>()
);
vi.mock("electron", () => ({
	ipcMain: { handle },
	systemPreferences: { getMediaAccessStatus: () => "granted" },
	BrowserWindow: {
		fromWebContents: () => ({ getMediaSourceId: () => "screen:1" }),
	},
	desktopCapturer: {
		getSources: async () => [{ id: "screen:1", name: "Display" }],
	},
	session: { defaultSession: { setDisplayMediaRequestHandler: vi.fn() } },
}));
vi.mock("../screen-recording-handler/agent-pointer-cursor.js", () => ({
	createAgentPointerCursorProvider: vi.fn(),
}));
vi.mock("../screen-recording-handler/cursor-telemetry.js", () => ({
	getCaptureRect: vi.fn(),
	CursorTelemetryRecorder: class {
		start = vi.fn();
		isRecording = () => false;
	},
}));
vi.mock("../screen-recording-handler/path-utils.js", () => ({
	resolveOutputPath: vi.fn(),
	resolveOutputFormat: () => "mp4",
}));
vi.mock(
	import("../screen-recording-handler/file-ops.js"),
	async (importOriginal) => {
		const original = await importOriginal();
		return {
			...original,
			closeStream: vi.fn(original.closeStream),
			getFileSize: async () => 42,
		};
	}
);
vi.mock("../screen-recording-handler/transcoder.js", () => ({
	finalizeRecordingOutput: vi.fn(async () => "clip.mp4"),
	cleanupSessionFiles: vi.fn(),
}));
vi.mock("../ffmpeg/utils.js", () => ({
	probeMediaDurationMs: async () => 500,
}));

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((done, fail) => {
		resolve = done;
		reject = fail;
	});
	return { promise, resolve, reject };
}

function registeredHandler({ channel }: { channel: string }): RecordingHandler {
	const entry = handle.mock.calls.find(([name]) => name === channel);
	if (!entry) throw new Error(`Missing ${channel} handler`);
	return entry[1];
}

const owner = { sender: { id: 17 } };
const options = { sessionId: "clip" };
const inactive = {
	success: false,
	error: "No active screen recording session",
};

describe("screen:stopRecording", () => {
	let stop: RecordingHandler;
	let session: ActiveScreenRecordingSession;
	beforeEach(() => {
		vi.clearAllMocks();
		setupScreenRecordingIPC();
		stop = registeredHandler({ channel: "screen:stopRecording" });
		session = {
			sessionId: options.sessionId,
			ownerWebContentsId: owner.sender.id,
			filePath: "clip.mp4",
			captureFilePath: "clip.capture.webm",
			outputFormat: "mp4",
			sourceId: "screen:1",
			sourceName: "Display",
			startedAt: Date.now(),
			bytesWritten: 42,
			firstChunkAt: null,
			lastChunkAt: null,
			chunkCount: 1,
			mimeType: "video/webm",
			fileStream: createWriteStream(devNull),
			writeQueue: Promise.resolve(),
		};
		setActiveSession(session);
	});
	afterEach(() => {
		getActiveSession()?.fileStream.destroy();
		session.fileStream.destroy();
		setActiveSession(null);
	});

	it("claims the session before writes drain and finalizes only once", async () => {
		const writes = deferred<void>();
		session.writeQueue = writes.promise;
		const first = stop(owner, options);
		const concurrent = stop(owner, options);
		expect(getActiveSession()).toBeNull();
		expect(closeStream).not.toHaveBeenCalled();
		await expect(concurrent).resolves.toMatchObject(inactive);
		const start = registeredHandler({ channel: "screen:startRecording" });
		await expect(start(owner, {})).rejects.toThrow(
			"Screen recording is already active"
		);
		writes.resolve();
		await expect(first).resolves.toMatchObject({
			success: true,
			filePath: session.filePath,
		});
		await expect(stop(owner, options)).resolves.toMatchObject(inactive);
		expect(closeStream).toHaveBeenCalledTimes(1);
		expect(finalizeRecordingOutput).toHaveBeenCalledTimes(1);
		expect(cleanupSessionFiles).not.toHaveBeenCalled();
	});

	it.each([
		{ id: 99, sessionId: "clip", error: "owner mismatch" },
		{ id: 17, sessionId: "old", error: "Invalid screen recording session id" },
		{ id: 17, sessionId: "", error: "Invalid screen recording session id" },
	])("rejects sender $id and session $sessionId without ending the recording", async ({
		id,
		sessionId,
		error,
	}) => {
		await expect(stop({ sender: { id } }, { sessionId })).rejects.toThrow(
			error
		);
		expect(getActiveSession()).toBe(session);
		expect(closeStream).not.toHaveBeenCalled();
		expect(finalizeRecordingOutput).not.toHaveBeenCalled();
		expect(cleanupSessionFiles).not.toHaveBeenCalled();
	});

	it("returns the actual fallback path when forced to stop", async () => {
		vi.mocked(finalizeRecordingOutput).mockResolvedValueOnce("clip.mkv");
		await expect(
			forceStopActiveScreenRecordingSession()
		).resolves.toMatchObject({
			success: true,
			wasRecording: true,
			filePath: "clip.mkv",
			discarded: false,
		});
	});

	it.for([
		{ outcome: "success" },
		{ outcome: "failure" },
	])("force-stops once and ignores late write $outcome after restart", async ({
		outcome,
	}, { onTestFinished }) => {
		const writes = deferred<void>();
		session.writeQueue = writes.promise;
		vi.mocked(finalizeRecordingOutput).mockResolvedValueOnce("clip.mkv");
		const normal = stop(owner, options);
		const forced = forceStopActiveScreenRecordingSession();
		const duplicate = forceStopActiveScreenRecordingSession();
		const saved = { success: true, filePath: "clip.mkv", discarded: false };
		await expect(
			Promise.all([normal, forced, duplicate])
		).resolves.toMatchObject([
			saved,
			{ ...saved, wasRecording: true },
			{ ...saved, wasRecording: true },
		]);
		expect(session.fileStream.destroyed).toBe(true);
		expect(finalizeRecordingOutput).toHaveBeenCalledTimes(1);

		const directory = await mkdtemp(join(tmpdir(), "qcut-restart-"));
		onTestFinished(() => rm(directory, { recursive: true, force: true }));
		const filePath = join(directory, "next.mp4");
		vi.mocked(resolveOutputPath).mockReturnValueOnce(filePath);
		const start = registeredHandler({ channel: "screen:startRecording" });
		await expect(start(owner, {})).resolves.toMatchObject({ filePath });
		const next = getActiveSession();
		expect(next?.filePath).toBe(filePath);
		if (outcome === "success") writes.resolve();
		else writes.reject(new Error("late write failure"));
		await setImmediate();
		expect(getActiveSession()).toBe(next);
		expect(next?.fileStream.destroyed).toBe(false);
		expect(closeStream).not.toHaveBeenCalled();
		expect(finalizeRecordingOutput).toHaveBeenCalledTimes(1);
		expect(cleanupSessionFiles).not.toHaveBeenCalled();
	});

	it("joins an ongoing transcode without running another one", async () => {
		const started = deferred<void>();
		const output = deferred<string>();
		vi.mocked(finalizeRecordingOutput).mockImplementationOnce(() => {
			started.resolve();
			return output.promise;
		});
		const normal = stop(owner, options);
		await started.promise;
		const forced = forceStopActiveScreenRecordingSession();
		output.resolve("clip.mkv");
		await expect(Promise.all([normal, forced])).resolves.toMatchObject([
			{ success: true, filePath: "clip.mkv" },
			{ success: true, wasRecording: true, filePath: "clip.mkv" },
		]);
		expect(finalizeRecordingOutput).toHaveBeenCalledTimes(1);
		expect(cleanupSessionFiles).not.toHaveBeenCalled();
	});

	it("keeps a pending discard when force interrupts a stalled write", async () => {
		session.writeQueue = deferred<void>().promise;
		const normal = stop(owner, { ...options, discard: true });
		const forced = forceStopActiveScreenRecordingSession();
		await expect(Promise.all([normal, forced])).resolves.toMatchObject([
			{ success: true, discarded: true, filePath: null },
			{ success: true, wasRecording: true, discarded: true },
		]);
		expect(session.fileStream.destroyed).toBe(true);
		expect(finalizeRecordingOutput).not.toHaveBeenCalled();
		expect(cleanupSessionFiles).toHaveBeenCalledExactlyOnceWith({
			sessionData: session,
		});
	});

	it("cleans only the claimed session if finalizing fails", async () => {
		vi.mocked(finalizeRecordingOutput).mockRejectedValueOnce(
			new Error("conversion failed")
		);
		const result = stop(owner, options);
		const next = {
			...session,
			sessionId: "next",
			fileStream: createWriteStream(devNull),
			filePath: "next.mp4",
			captureFilePath: "next.capture.webm",
		};
		setActiveSession(next);
		await expect(result).rejects.toThrow("conversion failed");
		expect(closeStream).toHaveBeenCalledTimes(1);
		expect(getActiveSession()).toBe(next);
		expect(cleanupSessionFiles).toHaveBeenCalledExactlyOnceWith({
			sessionData: session,
		});
	});
});
