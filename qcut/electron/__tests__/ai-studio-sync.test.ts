import { createHash, randomUUID } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	symlink,
	utimes,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type StudioSyncRequest,
	type StudioSyncState,
} from "../ai-studio/contract";
import { parseSyncRequest } from "../ai-studio/control";
import { createStudioSync } from "../ai-studio/sync-session";
import type { Acknowledge } from "../ai-studio/sync-library";
import type { runWzrdJson } from "../native-pipeline/editor/studio-wzrd";

vi.mock("electron", () => ({ app: {} }));
const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const projectId = "local-1";
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	vi.useRealTimers();
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

function entry(file: string, body: string, type = "image") {
	return {
		file,
		bytes: Buffer.byteLength(body),
		type,
		assetId: randomUUID(),
		sha256: createHash("sha256").update(body).digest("hex"),
	};
}

async function setup() {
	const base = await mkdtemp(join(tmpdir(), "qcut-sync-test-"));
	const root = join(base, "Projects");
	const settings = join(base, "user");
	const project = join(root, projectId);
	const directory = join(project, "ai-studio", cloudProjectId);
	const media = join(project, "media");
	const files = [entry("images/shot.png", "image")];
	const mirror = {
		projectId: cloudProjectId,
		format: "wzrd.project-sync",
		version: 2,
		files,
		title: "Episode",
	};
	const result = {
		event: "sync",
		projectId: cloudProjectId,
		directory,
		dryRun: false,
		downloaded: 1,
		revision: 1,
		issues: [] as object[],
	};
	await mkdir(join(directory, "images"), { recursive: true });
	await writeFile(join(directory, files[0].file), "image");
	const run = vi.fn<typeof runWzrdJson>().mockImplementation(async () => {
		await writeFile(join(directory, "manifest.json"), JSON.stringify(mirror));
		return [result];
	});
	const publish = vi.fn<(state: StudioSyncState) => void>();
	const acknowledge = vi.fn<Acknowledge>().mockResolvedValue();
	const session = createStudioSync({
		root: () => root,
		settings,
		publish,
		run,
		acknowledge,
	});
	session.select(projectId);
	const send = (action: StudioSyncRequest["action"], id = cloudProjectId) =>
		session.sync({ projectId, cloudProjectId: id, action });
	const wait = async (status: StudioSyncState["status"]) => {
		await vi.waitFor(() => expect(send("status").status).toBe(status), {
			timeout: 5000,
		});
		return send("status");
	};
	cleanups.push(async () => {
		session.select(null);
		await rm(base, { recursive: true, force: true });
	});
	return {
		session,
		files,
		send,
		wait,
		media,
		mirror,
		project,
		directory,
		run,
		acknowledge,
		result,
		publish,
	};
}

describe("AI Studio project sync", () => {
	it("only accepts explicit local bindings and allowed actions", async () => {
		const { send, session, run, wait } = await setup();
		for (const request of [
			{},
			{ projectId: "../other", action: "now" },
			{ projectId, action: "bind" },
			{ projectId, action: "bind", cloudProjectId: "--other" },
			{ projectId, action: "run" },
		])
			expect(() => parseSyncRequest(request)).toThrow();
		expect(() => send("now")).toThrow("Bind");
		expect(() =>
			session.sync({ action: "bind", projectId: "other", cloudProjectId })
		).toThrow("Open");
		expect(run).not.toHaveBeenCalled();
		send("bind");
		expect(() => send("bind", randomUUID())).toThrow("mismatch");
		expect(() => send("unbind", randomUUID())).toThrow("mismatch");
		await wait("ready");
		expect(run.mock.calls[0][0].args).toEqual([
			"project",
			"sync",
			"--project",
			cloudProjectId,
			"--out",
			expect.any(String),
		]);
	});

	it("keeps the local media ID when a repair uses a different mirror name", async () => {
		const { session, files, send, wait, media, directory, acknowledge } =
			await setup();
		send("bind");
		await wait("ready");
		const [name] = await readdir(media);
		session.select(null);
		files[0].file = "images/renamed (2).png";
		await writeFile(join(directory, files[0].file), "image");
		session.select(projectId);
		expect(await wait("ready")).toMatchObject({ media: 1, imported: 0 });
		expect(await readdir(media)).toEqual([name]);
		expect(acknowledge.mock.lastCall?.[0].id).toEqual(
			acknowledge.mock.calls[0][0].id
		);
	});

	it("imports unique playable bytes, retains subtitles and acknowledges only new files on each pass", async () => {
		const { directory, files, send, wait, media, acknowledge, run } =
			await setup();
		files.push(
			entry("images/copy.png", "image"),
			entry("subtitles/test.srt", "subtitle", "subtitle")
		);
		await mkdir(join(directory, "subtitles"));
		await writeFile(join(directory, "images/copy.png"), "image");
		await writeFile(join(directory, "subtitles/test.srt"), "subtitle");
		send("bind");
		send("now");
		expect(await wait("ready")).toMatchObject({
			imported: 1,
			sidecars: 1,
			media: 1,
			issues: 0,
		});
		expect(run).toHaveBeenCalledTimes(1);
		expect(acknowledge).toHaveBeenCalledWith(
			expect.objectContaining({ projectId, type: "image", size: 5 })
		);
		files.push(entry("images/shot-2.png", "second"));
		await writeFile(join(directory, "images/shot-2.png"), "second");
		send("now");
		expect(await wait("ready")).toMatchObject({ imported: 1, media: 2 });
		expect(run.mock.calls[1][0].args).toContain("--verify");
		expect(acknowledge).toHaveBeenCalledTimes(2);
		expect(await readdir(media)).toHaveLength(2);
		send("unbind");
		expect(send("status").status).toBe("unbound");
		expect(await readdir(media)).toHaveLength(2);
		expect(await readFile(join(directory, "subtitles/test.srt"), "utf8")).toBe(
			"subtitle"
		);
	});

	it("serializes and coalesces a manual verification requested during a running pull", async () => {
		const { send, wait, run, result } = await setup();
		let finish = () => {};
		run.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve([result]);
				})
		);
		const initial = send("bind");
		await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
		const manual = send("now");
		expect(manual.syncId).not.toBe(initial.syncId);
		expect(send("now").syncId).toBe(manual.syncId);
		expect(run.mock.calls[0][0].signal?.aborted).toBe(false);
		expect(run).toHaveBeenCalledTimes(1);
		finish();
		expect((await wait("ready")).syncId).toBe(manual.syncId);
		expect(run).toHaveBeenCalledTimes(2);
		expect(run.mock.calls[1][0].args).toContain("--verify");
	});

	it("detects a same-size local change made while the editor acknowledges an import", async () => {
		const { send, wait, acknowledge } = await setup();
		acknowledge.mockImplementationOnce(async ({ path }) => {
			await writeFile(path, "local");
			await utimes(path, 1_000_000, 1_000_000);
		});
		send("bind");
		await wait("ready");
		send("now");
		expect(await wait("partial")).toMatchObject({ issues: 1, imported: 0 });
		expect(acknowledge).toHaveBeenCalledTimes(1);
	});

	it("recovers after a network failure, pauses across reload and only polls the selected project", async () => {
		vi.useFakeTimers();
		const { send, wait, session, run } = await setup();
		run.mockRejectedValueOnce(new Error("network down"));
		send("bind");
		expect(await wait("error")).toMatchObject({
			error: "sync",
			autoSync: true,
		});
		await vi.advanceTimersByTimeAsync(60_000);
		await wait("ready");
		expect(run).toHaveBeenCalledTimes(2);
		send("pause");
		session.select(null);
		session.select(projectId);
		expect(send("status")).toMatchObject({ status: "paused", autoSync: false });
		await vi.advanceTimersByTimeAsync(120_000);
		expect(run).toHaveBeenCalledTimes(2);
		send("now");
		expect(await wait("paused")).toMatchObject({ imported: 0, media: 1 });
		send("resume");
		await wait("ready");
		session.select("another");
		await vi.advanceTimersByTimeAsync(120_000);
		expect(run).toHaveBeenCalledTimes(4);
		session.select(projectId);
		await wait("ready");
		expect(run).toHaveBeenCalledTimes(5);
	});

	it("aborts in-flight work before changing projects and ignores late results", async () => {
		const { send, session, run, acknowledge, result, publish } = await setup();
		let finish: () => void = () => {};
		run.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve([result]);
				})
		);
		send("bind");
		await vi.waitFor(() => expect(run).toHaveBeenCalled());
		const signal = run.mock.calls[0][0].signal;
		session.select("another");
		expect(signal?.aborted).toBe(true);
		finish();
		await new Promise((resolve) => setImmediate(resolve));
		expect(acknowledge).not.toHaveBeenCalled();
		expect(publish.mock.lastCall?.[0]).toMatchObject({
			projectId: "another",
			status: "unbound",
		});
		expect(() => send("now")).toThrow("Open");
	});

	it("reports partial pulls and retries failed renderer imports without making duplicate files", async () => {
		const { send, wait, acknowledge, result, media } = await setup();
		result.issues.push({ reason: "still archiving" });
		acknowledge.mockRejectedValueOnce(new Error("renderer busy"));
		send("bind");
		expect(await wait("partial")).toMatchObject({ issues: 2, media: 0 });
		result.issues = [];
		send("now");
		expect(await wait("ready")).toMatchObject({ issues: 0, media: 1 });
		expect(acknowledge).toHaveBeenCalledTimes(2);
		expect(await readdir(media)).toHaveLength(1);
	});

	it("does not overwrite local edits or accept damaged or escaped files", async () => {
		const { send, wait, files, media, directory, acknowledge } = await setup();
		send("bind");
		await wait("ready");
		const path = join(media, (await readdir(media))[0]);
		await writeFile(path, "different local edit");
		files.push(
			entry("../private.png", "secret"),
			entry("images/bad.png", "expected")
		);
		await writeFile(join(directory, "images/bad.png"), "mismatch");
		send("now");
		expect(await wait("partial")).toMatchObject({ media: 0, issues: 3 });
		expect(await readFile(path, "utf8")).toBe("different local edit");
		expect(await readdir(media)).toHaveLength(1);
		expect(acknowledge).toHaveBeenCalledTimes(1);
	});

	it("rejects directory links and foreign manifests", async () => {
		const {
			send,
			wait,
			project,
			directory,
			files,
			mirror,
			media,
			acknowledge,
		} = await setup();
		await symlink(
			join(directory, "images"),
			join(directory, "originals"),
			"junction"
		);
		files.push(entry("originals/shot.png", "image"));
		mirror.projectId = randomUUID();
		send("bind");
		expect(await wait("error")).toMatchObject({ error: "storage" });
		expect(acknowledge).not.toHaveBeenCalled();
		mirror.projectId = cloudProjectId;
		send("now");
		expect(await wait("partial")).toMatchObject({ media: 1, issues: 1 });
		await rm(media, { recursive: true });
		await symlink(project, media, "junction");
		send("now");
		expect(await wait("error")).toMatchObject({ error: "storage" });
	});

	it.each([
		[3, "login"],
		[6, "access"],
		["ENOENT", "install"],
	] as const)("handles CLI error %s without forwarding stderr", async (code, error) => {
		const { send, wait, run } = await setup();
		run.mockRejectedValueOnce(
			Object.assign(new Error("private info"), { code })
		);
		send("bind");
		const state = await wait("error");
		expect(state.error).toBe(error);
		expect(JSON.stringify(state)).not.toContain("private info");
	});
});
