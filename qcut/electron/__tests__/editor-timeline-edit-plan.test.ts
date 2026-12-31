import { describe, it, expect, vi } from "vitest";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";
import { handleTimelineEditingCommand } from "../native-pipeline/editor/editor-handlers-timeline.js";
import { editRevision } from "../native-pipeline/editor/editor-timeline-edit-plan.js";

function fixture({
	locked = false,
	active = "project",
	ignore = "",
	race = false,
} = {}) {
	const elements = [
		{ id: "title", type: "text", content: "original" },
		{ id: "track", type: "media", audio: { volumeDb: 0, fadeIn: 1 } },
	];
	const timeline = {
		projectId: "project",
		fps: 30,
		tracks: [
			{ id: "main", index: 0, name: "Main", type: "media", elements, locked },
		],
	};
	const revision = editRevision({ projectId: "project", timeline });
	const get = vi.fn(async (path: string) => {
		if (path.endsWith("/projects")) return { activeProjectId: active };
		if (path.includes("/media/")) return [];
		return structuredClone(timeline);
	});
	const post = vi.fn(async (path: string) => {
		if (path.endsWith("/begin")) {
			if (race) elements[0].content = "user edit";
			return { transactionId: "tx" };
		}
		return {};
	});
	const patch = vi.fn(
		async (
			_path: string,
			{
				updates,
			}: {
				updates: Array<{
					elementId: string;
					audio?: { volumeDb: number };
					content?: string;
				}>;
			}
		) => {
			for (const { elementId, content, audio } of updates) {
				if (ignore === elementId) continue;
				if (content) elements[0].content = content;
				if (audio) elements[1].audio = { ...audio, fadeIn: 1 };
			}
			return { failedCount: 0, results: [] };
		}
	);
	const client = { get, post, patch } as unknown as EditorApiClient;
	const updates = [
		{ elementId: "title", content: "revised" },
		{ elementId: "track", changes: { audio: { volumeDb: -6 } } },
	];
	const run = (options: Partial<CLIRunOptions> = {}) =>
		handleTimelineEditingCommand(
			client,
			{
				command: "editor:timeline:batch-update",
				projectId: "project",
				updates: JSON.stringify(updates),
				...options,
			} as CLIRunOptions,
			vi.fn()
		);
	return { run, revision, patch, get, post, elements };
}

describe("local timeline edit planning", () => {
	it("previews old and requested values with no mutation or navigation", async () => {
		const { run, revision, patch, post } = fixture();
		const result = await run({ dryRun: true });
		expect(result).toMatchObject({
			success: true,
			data: {
				changed: false,
				revision,
				edits: [
					{
						elementId: "title",
						before: { content: "original" },
						requested: { content: "revised" },
					},
					{
						elementId: "track",
						before: { audio: { volumeDb: 0 } },
						requested: { audio: { volumeDb: -6 } },
					},
				],
			},
		});
		expect(patch).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
	});
	it.each([
		"editor:timeline:update-element",
		"editor:element:patch",
	])("routes %s dry runs through the same read-only path", async (command) => {
		const { run, post, patch } = fixture();
		expect(
			await run({
				command,
				dryRun: true,
				elementId: "title",
				data: '{"content":"original"}',
			})
		).toMatchObject({
			success: true,
			data: { edits: [{ wouldChange: false }] },
		});
		expect(post).not.toHaveBeenCalled();
		expect(patch).not.toHaveBeenCalled();
	});
	it("does not import media or even open a project in a full manifest dry run", async () => {
		const { run, post, patch, get } = fixture();
		const manifest = JSON.stringify({
			tracks: [{ type: "media", isMain: true }],
			media: [{ path: "missing.mp4" }],
		});
		expect(
			await run({
				command: "editor:timeline:apply",
				replace: true,
				manifest,
				dryRun: true,
			})
		).toMatchObject({
			success: true,
			data: { validation: "manifest-only", changed: false },
		});
		expect(get).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
		expect(patch).not.toHaveBeenCalled();
	});
	it("commits one verified transaction with the next revision", async () => {
		const { run, revision, post, patch } = fixture();
		const result = await run({ ifRevision: revision });
		expect(result).toMatchObject({
			success: true,
			data: {
				verified: true,
				revisionBefore: revision,
				revisionAfter: expect.stringMatching(/^[a-f0-9]{64}$/),
			},
		});
		expect(result.data).not.toMatchObject({ revisionAfter: revision });
		expect(patch).toHaveBeenCalledOnce();
		expect(post.mock.calls.map(([path]) => path)).toEqual([
			"/api/claude/transaction/begin",
			"/api/claude/transaction/tx/commit",
		]);
	});
	it.each([
		"track",
		"title",
	])("rolls back silently ignored %s fields even without an explicit element type", async (ignore) => {
		const { run, revision, post } = fixture({ ignore });
		expect(await run({ ifRevision: revision })).toMatchObject({
			success: false,
			error: expect.stringContaining("did not match"),
			data: { rolledBack: true },
		});
		expect(post.mock.calls.at(-1)?.[0]).toMatch(/\/rollback$/);
	});
	it("rechecks the revision inside the transaction", async () => {
		const { run, revision, patch, post } = fixture({ race: true });
		expect(await run({ ifRevision: revision })).toMatchObject({
			success: false,
			error: expect.stringContaining("revision changed"),
		});
		expect(patch).not.toHaveBeenCalled();
		expect(post.mock.calls.at(-1)?.[0]).toMatch(/\/rollback$/);
	});
	it.each([
		{ ifRevision: "outdated" },
		{ ifRevision: "" },
		{ verify: false },
		{ atomic: false },
		{ dryRun: true, updates: '[{"elementId":"title","typo":1}]' },
		{
			dryRun: true,
			updates:
				'[{"elementId":"title","content":"first"},{"elementId":"title","content":"second"}]',
		},
		{
			dryRun: true,
			updates: '[{"elementId":"track","audio":{"volumeDb":15}}]',
		},
		{ dryRun: true, updates: '[{"elementId":"none","startTime":2}]' },
	])("rejects unsafe edits before writing %o", async (options) => {
		const { run, revision, patch, post } = fixture();
		expect((await run({ ifRevision: revision, ...options })).success).toBe(
			false
		);
		expect(post).not.toHaveBeenCalled();
		expect(patch).not.toHaveBeenCalled();
	});
	it.each([
		{ locked: true },
		{ active: "other" },
	])("respects locked tracks and active projects %o", async (options) => {
		const { run, revision, patch, post } = fixture(options);
		expect((await run({ ifRevision: revision })).success).toBe(false);
		expect(post).not.toHaveBeenCalled();
		expect(patch).not.toHaveBeenCalled();
	});
});
