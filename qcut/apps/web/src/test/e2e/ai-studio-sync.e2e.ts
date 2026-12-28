import { execFile } from "node:child_process";
import { readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect } from "@playwright/test";
import type {
	StudioSyncRequest,
	StudioSyncState,
} from "../../../../../electron/ai-studio/contract";
import type { useMediaStore } from "../../stores/media/media-store";
import type { useTimelineStore } from "../../stores/timeline/timeline-store";
import {
	createTestProject,
	ensureMediaTabActive,
} from "./helpers/electron-helpers";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";

interface Editor extends Window {
	__mediaStore: typeof useMediaStore;
	__timelineStore: typeof useTimelineStore;
}

// Opt in only with an existing, nonempty canvas. No cloud writes or generation.
const cloud = process.env.QCUT_STUDIO_SYNC_TEST_CANVAS?.trim().toLowerCase();
test.skip(!cloud, "Set QCUT_STUDIO_SYNC_TEST_CANVAS to a readable test canvas");

test("a real canvas syncs to a local project via UI and CLI without duplicating media", async ({
	page,
	electronApp,
	apiPort,
	stateHome,
}, info) => {
	test.setTimeout(240_000);
	if (!cloud) return;
	await electronApp.evaluate(
		({ app }, root) => app.setPath("documents", root),
		stateHome
	);
	await createTestProject(page, "AI Studio Sync");
	await ensureMediaTabActive(page);
	const projectId = page.url().match(/\/editor\/([\w-]+)/)?.[1];
	if (!projectId) throw new Error("No local editor project");
	const sync = async ({
		action,
		flags = [],
	}: {
		action: StudioSyncRequest["action"];
		flags?: string[];
	}): Promise<StudioSyncState> => {
		const { stdout } = await promisify(execFile)(
			process.execPath,
			[
				"dist/electron/native-pipeline/cli/cli.js",
				"studio",
				"sync",
				action,
				"--project-id",
				projectId,
				"--cloud-project-id",
				cloud,
				...flags,
				"--port",
				String(apiPort),
				"--flat",
				"--json",
			],
			{ env: { ...process.env, XDG_STATE_HOME: stateHome } }
		);
		return JSON.parse(stdout);
	};
	const status = () => sync({ action: "status" });
	const snapshot = () =>
		page.evaluate(() => {
			const editor = window as unknown as Editor;
			const items = editor.__mediaStore.getState().mediaItems;
			return {
				count: items.length,
				unique: new Set(items.map((item) => item.id)).size,
				readable: items.filter((item) => item.file?.size && item.localPath)
					.length,
				clips: editor.__timelineStore
					.getState()
					.tracks.flatMap((track) => track.elements).length,
			};
		});
	const button = page.getByTestId("studio-sync-button");
	await button.click();
	await page.getByRole("dialog").getByRole("textbox").fill(cloud);
	await expect(page.getByRole("dialog").getByRole("status")).toHaveCount(0);
	await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
	await page.screenshot({ path: info.outputPath("picker.png") });
	const start = Date.now();
	await page.getByTestId("studio-sync-bind").press("Enter");
	await expect(page.getByTestId("studio-sync-auto")).toBeChecked();
	await expect
		.poll(async () => (await status()).status, { timeout: 100_000 })
		.toBe("ready");
	const first = await status();
	const media = first.media ?? 0;
	console.log("Initial sync", {
		ms: Date.now() - start,
		media,
		sidecars: first.sidecars,
		downloaded: first.downloaded,
	});
	expect(first).toMatchObject({
		projectId,
		cloudProjectId: cloud,
		autoSync: true,
		issues: 0,
		imported: media,
	});
	expect(media).toBeGreaterThan(0);
	const mirror = join(
		stateHome,
		"QCut",
		"Projects",
		projectId,
		"ai-studio",
		cloud
	);
	expect(first.directory).toBe(mirror);
	const index = JSON.parse(
		await readFile(join(mirror, "manifest.json"), "utf8")
	);
	expect(index.files.length).toBe(first.downloaded);
	expect(await readdir(mirror)).toEqual(
		expect.arrayContaining(["canvas.json", "index.html"])
	);
	const expected = { count: media, unique: media, readable: media, clips: 0 };
	expect(await snapshot()).toEqual(expected);
	await page.screenshot({ path: info.outputPath("sync.png") });
	// Move one temporary copy aside. Let the desktop timer repair it without
	// another sync request, or any write to the real canvas.
	const sample = index.files.find((entry: { type: string }) =>
		["image", "video", "audio"].includes(entry.type)
	);
	const file = sample.file;
	expect(file).toMatch(/^(images|videos|audio|originals|subtitles)\/[^/\\]+$/);
	const missing = join(mirror, file);
	const backup = join(stateHome, "first-copy");
	await rename(missing, backup);
	const repairStart = Date.now();
	await expect
		.poll(
			async () => {
				const next = await status();
				return next.syncId !== first.syncId && next.status === "ready";
			},
			{ timeout: 100_000, intervals: [5000, 10000, 15000, 10000] }
		)
		.toBe(true);
	const repair = await status();
	expect(repair).toMatchObject({
		downloaded: 1,
		imported: 0,
		media,
		issues: 0,
	});
	expect((await readFile(missing)).equals(await readFile(backup))).toBe(true);
	console.log("Automatic repair", {
		ms: Date.now() - repairStart,
		downloaded: repair.downloaded,
		imported: repair.imported,
	});
	expect(await snapshot()).toEqual(expected);
	await page.getByTestId("studio-sync-auto").click();
	await expect.poll(async () => (await status()).status).toBe("paused");
	const original = await readFile(backup);
	await rename(missing, join(stateHome, "recovered-copy"));
	const damaged = Buffer.from(original);
	damaged[0] ^= 1;
	await writeFile(missing, damaged, { flag: "wx" });
	const beforeRestore = (await status()).syncId;
	await page.getByTestId("studio-sync-now").press("Space");
	// A paused session can still report the previous successful pass.
	await expect
		.poll(
			async () => {
				const { syncId } = await status();
				return Boolean(syncId && syncId !== beforeRestore);
			},
			{ timeout: 15_000 }
		)
		.toBe(true);
	const restored = await sync({ action: "status", flags: ["--wait-ready"] });
	expect(restored).toMatchObject({
		status: "paused",
		autoSync: false,
		downloaded: 1,
		imported: 0,
		media,
		issues: 0,
	});
	const newIndex = JSON.parse(
		await readFile(join(mirror, "manifest.json"), "utf8")
	);
	const repaired = newIndex.files.find(
		(entry: { assetId: string }) => entry.assetId === sample.assetId
	);
	expect(repaired.file).not.toBe(file);
	expect((await readFile(join(mirror, repaired.file))).equals(original)).toBe(
		true
	);
	expect((await readFile(missing)).equals(damaged)).toBe(true);
	expect(await snapshot()).toEqual(expected);
	console.log("Verified repair", {
		downloaded: restored.downloaded,
		imported: restored.imported,
	});
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(page.getByTestId("media-item")).toHaveCount(media);
	await page.screenshot({ path: info.outputPath("media.png") });
	await page.reload();
	await button.waitFor();
	expect(await status()).toMatchObject({
		autoSync: false,
		status: "paused",
	});
	const again = Date.now();
	const second = await sync({ action: "resume", flags: ["--wait-ready"] });
	console.log("Reopened", {
		ms: Date.now() - again,
		media: second.media,
		downloaded: second.downloaded,
		imported: second.imported,
	});
	expect(second).toMatchObject({
		downloaded: 0,
		imported: 0,
		media,
		issues: 0,
	});
	expect(await snapshot()).toEqual(expected);
	await sync({ action: "unbind" });
	expect(await status()).toMatchObject({ status: "unbound" });
	expect(await sync({ action: "bind", flags: ["--wait-ready"] })).toMatchObject(
		{
			status: "ready",
			media,
			downloaded: 0,
			imported: 0,
		}
	);
	await sync({ action: "unbind" });
	expect(await snapshot()).toEqual(expected);
	expect(await readdir(mirror)).toContain("manifest.json");
});
