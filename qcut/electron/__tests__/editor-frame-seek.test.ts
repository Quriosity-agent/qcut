import { describe, expect, it, vi } from "vitest";
import { seekPresentedFrame } from "../native-pipeline/editor/editor-frame-seek";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types";
import { previewFrameMismatch } from "../types/preview-frame-target";
import type { EditorStateSnapshot } from "../types/claude-state-api";

const projectId = "test";
const target = { projectId, time: 2551 / 30 };

function snapshot({
	time = target.time,
	second = time,
	seeking = false,
	paintedTime = time,
	id = projectId,
} = {}): EditorStateSnapshot {
	return {
		state: {
			project: { activeProject: { id } },
			timeline: { playhead: { currentTime: time, isPlaying: false } },
			editor: {
				initialization: { isInitializing: false, isPanelsReady: true },
				preview: {
					ready: true,
					activeVideoMediaIds: ["clip1", "clip2"],
					paintedTime,
					videos: [
						{
							mediaId: "clip1-1080",
							readyState: 4,
							presentedTimelineTime: time,
						},
						{
							mediaId: "clip2",
							readyState: 4,
							presentedTimelineTime: second,
							seeking,
						},
					],
				},
			},
		},
	} as unknown as EditorStateSnapshot;
}

describe("paused preview frame confirmation", () => {
	it.each([
		{ time: 85.05 },
		{ paintedTime: 85.05 },
		{ second: 85.05 },
		{ seeking: true },
		{ id: "other" },
	])("rejects a stale target %j", (args) => {
		expect(
			previewFrameMismatch({ snapshot: snapshot(args), target })
		).not.toBeNull();
	});
	it("accepts the same frame twice without assuming a new decode", () => {
		expect(previewFrameMismatch({ snapshot: snapshot(), target })).toBeNull();
	});
	it("maps a half-frame subtitle boundary down and waits for every layer", async () => {
		const post = vi.fn(async () => ({ applied: true }));
		const get = vi
			.fn()
			.mockResolvedValueOnce({ fps: 30 })
			.mockResolvedValueOnce(snapshot({ second: 85 }))
			.mockResolvedValueOnce(snapshot());
		const result = await seekPresentedFrame({
			client: { get, post } as unknown as EditorApiClient,
			projectId,
			opts: { waitReady: true, timeoutMs: 2000 } as CLIRunOptions,
			seconds: 85.05,
		});
		expect(post.mock.calls.map((call: unknown[]) => call[1])).toEqual([
			{ action: "pause" },
			{ action: "seek", time: target.time },
		]);
		expect(result.data).toMatchObject({
			frame: 2551,
			time: target.time,
			requestedTime: 85.05,
		});
		expect(get).toHaveBeenCalledTimes(3);
	});
	it.each([
		-1,
		1.5,
		Number.NaN,
		Number.MAX_SAFE_INTEGER + 1,
	])("rejects invalid frame %s before touching playback", async (seekFrame) => {
		const result = await seekPresentedFrame({
			client: {} as EditorApiClient,
			projectId,
			opts: { seekFrame } as CLIRunOptions,
		});
		expect(result.success).toBe(false);
	});
});
