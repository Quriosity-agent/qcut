import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { canvasUrl, describeStudio } from "../../../ai-studio/control";
import type { EditorApiClient } from "../../editor/editor-api-client";
import { handleStudioCommand } from "../../editor/editor-handlers-studio";
import { studioArgs, type StudioRunner } from "../../editor/studio-wzrd";
import { parseCliArgs } from "../cli";

const cloudProjectId = "1cc11f6c-49e7-4726-a907-79b8cbc51db5";
const url = canvasUrl({ cloudProjectId });
const current = describeStudio({ visible: true, status: "ready", url });
const parse = (...args: string[]) =>
	parseCliArgs(["studio", ...args, "--json"]);

function fixture(signal?: AbortSignal) {
	const get = vi.fn().mockResolvedValue(current);
	const post = vi.fn().mockResolvedValue({});
	const run = vi.fn<StudioRunner>().mockResolvedValue([]);
	const client = { get, post } as unknown as EditorApiClient;
	const execute = (...args: string[]) =>
		handleStudioCommand({ options: parse(...args), client, run, signal });
	return { get, post, run, execute };
}

describe("studio CLI bridge", () => {
	it.each([
		"bind",
		"status",
		"now",
		"pause",
		"resume",
		"unbind",
	])("targets the local project for sync %s without visible Web navigation", async (action) => {
		const { execute, post, get, run } = fixture();
		const args = [
			"--project-id",
			"local",
			"--cloud-project-id",
			cloudProjectId,
		];
		await execute("sync", action, ...args);
		expect(post).toHaveBeenCalledWith("/api/claude/studio/sync", {
			projectId: "local",
			cloudProjectId,
			action,
		});
		expect(get).not.toHaveBeenCalled();
		expect(run).not.toHaveBeenCalled();
	});

	it("validates targets and wait flags before starting any import", async () => {
		const { execute, post } = fixture();
		await expect(
			execute("sync", "bind", "--project-id", "local")
		).rejects.toThrow("--cloud-project-id");
		await expect(
			execute("sync", "now", "--project-id", "../outside")
		).rejects.toThrow("--project-id");
		await expect(
			execute("sync", "unbind", "--project-id", "local", "--wait-ready")
		).rejects.toThrow("wait-ready");
		await expect(
			execute(
				"sync",
				"now",
				"--project-id",
				"local",
				"--wait-ready",
				"--timeout=0"
			)
		).rejects.toThrow("timeout");
		expect(post).not.toHaveBeenCalled();
	});

	it.each([
		"",
		"foo",
		"16s",
		"1801",
	])("rejects an invalid sync timeout %j before contacting the editor", async (timeout) => {
		const { execute, post } = fixture();
		await expect(
			execute(
				"sync",
				"now",
				"--project-id",
				"local",
				"--wait-ready",
				`--timeout=${timeout}`
			)
		).rejects.toThrow("timeout");
		expect(post).not.toHaveBeenCalled();
	});

	it("does not treat an incomplete or cancelled paused pass as ready", async () => {
		const { execute, post } = fixture();
		const args = ["sync", "status", "--project-id", "local", "--wait-ready"];
		const paused = {
			status: "paused",
			lastSync: new Date().toISOString(),
			issues: 0,
		};
		post
			.mockResolvedValueOnce({ ...paused, syncId: "failed", issues: 1 })
			.mockResolvedValueOnce(paused)
			.mockResolvedValueOnce({ ...paused, syncId: "completed" });
		expect((await execute(...args)).success).toBe(false);
		expect((await execute(...args)).success).toBe(false);
		expect((await execute(...args)).success).toBe(true);
	});

	it("waits for the same import and surfaces partial or interrupted passes", async () => {
		const { execute, post } = fixture();
		const args = ["sync", "now", "--project-id", "local", "--wait-ready"];
		const active = { status: "syncing", syncId: "round1", cloudProjectId };
		post
			.mockResolvedValueOnce(active)
			.mockResolvedValueOnce({ ...active, status: "ready" });
		expect(await execute(...args)).toMatchObject({
			success: true,
			data: { status: "ready" },
		});
		expect(post).toHaveBeenLastCalledWith("/api/claude/studio/sync", {
			action: "status",
			projectId: "local",
			cloudProjectId,
		});
		post.mockResolvedValueOnce({ ...active, status: "partial", issues: 1 });
		expect(await execute(...args)).toMatchObject({
			success: false,
			data: { issues: 1 },
		});
		post
			.mockResolvedValueOnce(active)
			.mockResolvedValueOnce({ ...active, syncId: "round2" });
		await expect(execute(...args)).rejects.toThrow("stopped or replaced");
	});

	it("only reports the active canvas, never URL credentials", () => {
		expect(
			describeStudio({
				visible: true,
				status: "ready",
				url: url + "?token=test#secret",
			})
		).toEqual({
			visible: true,
			status: "ready",
			page: "canvas",
			cloudProjectId,
		});
		for (const page of [
			url + "/extra",
			url.replace("/canvas", "/generate"),
			url.replace("wzrdagentstudio-qcut", "elsewhere"),
		]) {
			expect(
				describeStudio({ visible: true, status: "ready", url: page })
					.cloudProjectId
			).toBeNull();
		}
		expect(() => canvasUrl({ cloudProjectId: "../../home" })).toThrow();
	});

	it("opens or inspects the desktop without invoking wzrd", async () => {
		const { post, execute, run } = fixture();
		await execute("open", "--cloud-project-id", cloudProjectId);
		expect(post).toHaveBeenCalledWith("/api/claude/studio/open", {
			cloudProjectId,
		});
		expect((await execute("current")).data).toEqual(current);
		expect(run).not.toHaveBeenCalled();
	});

	it("does not fall back to a hidden, stale or different project", async () => {
		const { execute, get, run } = fixture();
		get
			.mockResolvedValueOnce({ ...current, visible: false })
			.mockResolvedValueOnce({ ...current, status: "loading" });
		await expect(execute("node", "list")).rejects.toThrow("Open a canvas");
		await expect(execute("node", "list")).rejects.toThrow("Open a canvas");
		await expect(
			execute(
				"node",
				"list",
				"--cloud-project-id",
				cloudProjectId.replace("1c", "aa")
			)
		).rejects.toThrow("does not match");
		await expect(
			execute("node", "list", "--project-id", "local")
		).rejects.toThrow("local imports");
		expect(run).not.toHaveBeenCalled();
	});

	it("pins reads and edits to the selected canvas without executing nodes", async () => {
		const { execute, run } = fixture();
		await execute("node", "list");
		await execute("node", "get", "--node", "Shot 1");
		await execute(
			"node",
			"create",
			"--kind",
			"Image",
			"--label",
			"Shot 1",
			"--prompt",
			"Clouds"
		);
		await execute(
			"node",
			"update",
			"--node",
			"Shot 1",
			"--params",
			'{"seed":2}',
			"--model",
			"model-id"
		);
		await execute("node", "connect", "--from", "Shot 1", "--to", "video:input");
		expect(run.mock.calls.map(([request]) => request.args)).toEqual([
			["node", "list"],
			["node", "get", "Shot 1"],
			[
				"node",
				"create",
				"--type=Image",
				'--params={"prompt":"Clouds"}',
				"--label=Shot 1",
			],
			["node", "update", "Shot 1", '--params={"seed":2,"model":"model-id"}'],
			["node", "connect", "Shot 1", "video:input"],
		]);
		for (const [request] of run.mock.calls)
			expect(request.cloudProjectId).toBe(cloudProjectId);
	});

	it("rejects pass-through flags, blank edits and unintended multi-node runs", () => {
		expect(() =>
			studioArgs({ options: parse("node", "get", "--node=--run") })
		).toThrow();
		expect(() =>
			studioArgs({ options: parse("node", "update", "--node", "a") })
		).toThrow();
		expect(() =>
			studioArgs({ options: parse("run", "--node", "a,b") })
		).toThrow();
	});

	it("never silently turns a dry run into a cloud write or local import", async () => {
		const { execute, get, post, run } = fixture();
		await expect(
			execute("node", "create", "--kind", "Image", "--dry-run")
		).rejects.toThrow("only valid for studio run");
		await expect(
			execute("import", "--node", "one", "--project-id", "local", "--dry-run")
		).rejects.toThrow("only valid for studio run");
		expect(get).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
		expect(run).not.toHaveBeenCalled();
	});

	it("runs only a preview unless the request is explicitly confirmed and pinned", async () => {
		const { execute, run } = fixture();
		const argv = ["run", "--node", "one"];
		await execute(...argv);
		await expect(execute(...argv, "--confirm")).rejects.toThrow(
			"--cloud-project-id"
		);
		const confirmed = [
			...argv,
			"--confirm",
			"--cloud-project-id",
			cloudProjectId,
			"--request-id",
			"unique-request",
		];
		await expect(execute(...confirmed, "--dry-run")).rejects.toThrow(
			"--dry-run"
		);
		await execute(...confirmed);
		expect(run.mock.calls.map(([request]) => request.args)).toEqual([
			["run", "--nodes=one", "--dry-run"],
			["run", "--nodes=one", "--request-id=unique-request"],
		]);
	});

	it("imports one verified file after opening the local project, then removes staging", async () => {
		const { execute, run, post, get } = fixture();
		let path = "";
		run.mockImplementation(async ({ args }) => {
			path = join(args[args.indexOf("--out") + 1], "result.png");
			await writeFile(path, "fixture");
			return [{ path, bytes: 7, index: 2, nodeId: "shot" }];
		});
		get
			.mockResolvedValueOnce(current)
			.mockResolvedValue({ activeProjectId: "local" });
		await execute(
			"import",
			"--node",
			"shot",
			"--project-id",
			"local",
			"--index",
			"2"
		);
		expect(post.mock.calls.map(([route]) => route)).toEqual([
			"/api/claude/navigator/open",
			"/api/claude/media/local/import",
		]);
		expect(existsSync(path)).toBe(false);
	});

	it("cancels before copying if aborted while opening the local project", async () => {
		const controller = new AbortController();
		const { execute, run, post, get } = fixture(controller.signal);
		let path = "";
		run.mockImplementation(async ({ args }) => {
			path = join(args[args.indexOf("--out") + 1], "result.png");
			await writeFile(path, "fixture");
			return [{ path, bytes: 7, index: 1, nodeId: "shot" }];
		});
		get
			.mockResolvedValueOnce(current)
			.mockResolvedValue({ activeProjectId: "local" });
		post.mockImplementationOnce(async () => {
			controller.abort();
			return { navigated: true };
		});
		await expect(
			execute("import", "--node", "shot", "--project-id", "local")
		).rejects.toMatchObject({ name: "AbortError" });
		expect(post.mock.calls.map(([route]) => route)).toEqual([
			"/api/claude/navigator/open",
		]);
		expect(existsSync(path)).toBe(false);
	});

	it("never imports an unrelated path returned by a child process", async () => {
		const { execute, run, post } = fixture();
		run.mockResolvedValue([{ path: __filename, bytes: 1, index: 1 }]);
		await expect(
			execute("import", "--node", "n", "--project-id", "local")
		).rejects.toThrow("Invalid Studio output");
		expect(post).not.toHaveBeenCalled();
	});
});
