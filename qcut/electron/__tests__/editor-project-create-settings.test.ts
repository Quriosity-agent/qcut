import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";
import { handleMediaProjectCommand } from "../native-pipeline/editor/editor-handlers-media.js";
import { resolveProjectCreateSettings } from "../native-pipeline/editor/editor-project-create-settings.js";
import { probeVideoInfo } from "../native-pipeline/subtitle/probe-video.js";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";

const SAMPLE_VIDEO = path.resolve(
	__dirname,
	"../../apps/web/src/test/e2e/fixtures/media/sample-video.mp4"
);

const clip720p24 = vi.fn(async () => ({
	width: 1280,
	height: 720,
	duration: 17.041667,
	fps: 24,
}));

describe("resolveProjectCreateSettings", () => {
	it("takes size and frame rate from --match-media", async () => {
		expect(
			await resolveProjectCreateSettings({
				matchMedia: "/clips/07.mp4",
				probe: clip720p24,
			})
		).toEqual({ width: 1280, height: 720, fps: 24 });
	});

	it("lets explicit flags win over the matched clip", async () => {
		expect(
			await resolveProjectCreateSettings({
				matchMedia: "/clips/07.mp4",
				fps: 25,
				probe: clip720p24,
			})
		).toEqual({ width: 1280, height: 720, fps: 25 });
		expect(
			await resolveProjectCreateSettings({ width: 1080, height: 1920 })
		).toEqual({ width: 1080, height: 1920 });
	});

	it("asks for nothing when no flag is given", async () => {
		expect(await resolveProjectCreateSettings({})).toEqual({});
	});

	it("refuses half a size, bad numbers and unreadable media", async () => {
		await expect(resolveProjectCreateSettings({ width: 1280 })).rejects.toThrow(
			"Give --width and --height together"
		);
		await expect(
			resolveProjectCreateSettings({ width: 12.5, height: 720 })
		).rejects.toThrow("--width must be a whole number of pixels above 0");
		await expect(resolveProjectCreateSettings({ fps: 0 })).rejects.toThrow(
			"--fps must be a number above 0"
		);
		await expect(
			resolveProjectCreateSettings({
				matchMedia: "/clips/missing.mp4",
				probe: async () => {
					throw new Error("No such file");
				},
			})
		).rejects.toThrow("--match-media could not read /clips/missing.mp4");
	});

	it("reads a real clip's frame rate", async () => {
		expect(await probeVideoInfo(SAMPLE_VIDEO)).toMatchObject({
			width: 1280,
			height: 720,
			fps: 30,
		});
	});
});

describe("editor:project:create with settings", () => {
	function makeOptions(overrides: Partial<CLIRunOptions>): CLIRunOptions {
		return {
			command: "editor:project:create",
			outputDir: "./output",
			json: true,
			verbose: false,
			quiet: false,
			saveIntermediates: false,
			...overrides,
		} as CLIRunOptions;
	}

	it("applies the requested settings to the new project", async () => {
		const post = vi.fn(async () => ({ projectId: "p-new", name: "Door" }));
		const patch = vi.fn(async () => ({ updated: true }));
		const client = { post, patch } as unknown as EditorApiClient;

		const result = await handleMediaProjectCommand(
			client,
			makeOptions({ name: "Door", width: 1280, height: 720, fps: 24 }),
			() => {}
		);

		expect(result).toEqual({
			success: true,
			data: {
				projectId: "p-new",
				name: "Door",
				settings: { width: 1280, height: 720, fps: 24 },
			},
		});
		expect(patch).toHaveBeenCalledWith(
			"/api/claude/project/p-new/settings",
			{ name: "Door", width: 1280, height: 720, fps: 24 },
			{ timeout: 30_000 }
		);
	});

	it("retains the created ID and canvas if opening a slow project fails", async () => {
		const post = vi
			.fn()
			.mockResolvedValueOnce({ projectId: "new-id", name: "Slow" })
			.mockResolvedValueOnce({ navigated: false, error: "Load timed out" });
		const patch = vi.fn().mockResolvedValue({ updated: true });
		const result = await handleMediaProjectCommand(
			{ post, patch } as unknown as EditorApiClient,
			makeOptions({ name: "Slow", fps: 30, open: true, timeoutMs: 180_000 }),
			vi.fn()
		);

		expect(post.mock.calls).toEqual([
			[
				"/api/claude/project/create",
				{ name: "Slow", timeoutMs: 180_000 },
				{ timeout: 190_000 },
			],
			[
				"/api/claude/navigator/open",
				{ projectId: "new-id", timeoutMs: 180_000 },
				{ timeout: 190_000 },
			],
		]);
		expect(patch).toHaveBeenCalledWith(
			"/api/claude/project/new-id/settings",
			{ name: "Slow", fps: 30 },
			{ timeout: 190_000 }
		);
		expect(result).toMatchObject({
			success: false,
			error: expect.stringContaining("Load timed out"),
			data: { projectId: "new-id", name: "Slow", settings: { fps: 30 } },
		});
	});

	it("does not resubmit creation on an uncertain timeout", async () => {
		const post = vi
			.fn()
			.mockRejectedValue(
				new Error("Main process request timed out: project:create")
			);
		const patch = vi.fn();
		const result = await handleMediaProjectCommand(
			{ post, patch } as unknown as EditorApiClient,
			makeOptions({ name: "Slow", fps: 30, open: true }),
			vi.fn()
		);
		expect(post).toHaveBeenCalledOnce();
		expect(patch).not.toHaveBeenCalled();
		expect(result).toMatchObject({
			success: false,
			error: expect.stringContaining("editor:navigator:projects"),
		});
	});

	it("returns the new project id when its settings fail to apply", async () => {
		const post = vi.fn(async () => ({ projectId: "p-new", name: "Door" }));
		const patch = vi.fn(async () => {
			throw new Error("Editor window not available");
		});
		const client = { post, patch } as unknown as EditorApiClient;

		const result = await handleMediaProjectCommand(
			client,
			makeOptions({ name: "Door", fps: 24 }),
			() => {}
		);

		expect(result).toEqual({
			success: false,
			error:
				"Project p-new was created, but its settings were not applied: Editor window not available",
			data: { projectId: "p-new", name: "Door" },
		});
	});

	it("creates nothing when a flag is invalid", async () => {
		const post = vi.fn();
		const client = { post, patch: vi.fn() } as unknown as EditorApiClient;

		const result = await handleMediaProjectCommand(
			client,
			makeOptions({ name: "Door", width: 1280 }),
			() => {}
		);

		expect(result).toEqual({
			success: false,
			error: "Give --width and --height together",
		});
		expect(post).not.toHaveBeenCalled();
	});
});
