import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { expect } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import type {
	StudioAssetList,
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

interface CliCalls {
	__studioCliCalls?: string[];
}

type MirrorType = "video" | "image" | "subtitle";

const FIXTURES = resolve("apps/web/src/test/e2e/fixtures/media");
const FOLDERS = { video: "videos", image: "originals", subtitle: "subtitles" };
const CLOUD = testUuid(0xc0);
const FIRST_NODE = "node-translate-one";
const SECOND_NODE = "node-translate-two";
const FIRST_RESULT = testUuid(0xa1);
const SECOND_RESULT = testUuid(0xa2);
const OTHER_RESULT = testUuid(0xb1);
const UPLOAD = testUuid(0xd1);

function testUuid(value: number) {
	return `${value.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

/** An MP4 "free" box is ignored by players, but changes the checksum. */
function withFreeBox({ video, tag }: { video: Buffer; tag: string }) {
	const box = Buffer.alloc(8 + tag.length);
	box.writeUInt32BE(box.length);
	box.write("free" + tag, 4, "latin1");
	return Buffer.concat([video, box]);
}

function mirrorRow({
	assetId,
	type,
	stem,
	content,
	...metadata
}: {
	assetId: string;
	type: MirrorType;
	stem: string;
	content: Buffer;
	category: "generated" | "upload";
	nodeId?: string;
	nodeLabel?: string;
	nodeResultIndex?: number;
	runId?: string;
}) {
	const extension = { video: ".mp4", image: ".png", subtitle: ".srt" }[type];
	return {
		content,
		entry: {
			...metadata,
			assetId,
			type,
			file: `${FOLDERS[type]}/${stem}-${assetId.slice(0, 8)}${extension}`,
			originalName: stem + extension,
			bytes: content.length,
			sha256: createHash("sha256").update(content).digest("hex"),
		},
	};
}

/** One translation result: a video and its two sidecars from the same run. */
function translation({
	nodeId,
	nodeLabel,
	runId,
	assetId,
	index,
	content,
}: {
	nodeId: string;
	nodeLabel: string;
	runId: string;
	assetId: string;
	index: number;
	content: Buffer;
}) {
	const generated = {
		category: "generated",
		nodeId,
		nodeLabel,
		runId,
	} as const;
	const base = Number.parseInt(assetId.slice(0, 8), 16) * 0x10;
	return [
		mirrorRow({
			...generated,
			assetId,
			type: "video",
			stem: `${nodeId}-${index}`,
			nodeResultIndex: index,
			content,
		}),
		// Like real sidecars, these carry no result index or task ID.
		...["source", "en"].map((kind, offset) =>
			mirrorRow({
				...generated,
				assetId: testUuid(base + offset),
				type: "subtitle",
				stem: `subtitles-${kind}`,
				content: Buffer.from(
					`1\n00:00:00,000 --> 00:00:01,000\n${runId} ${kind}\n`
				),
			})
		),
	];
}

async function mirrorRows() {
	const [video, image] = await Promise.all([
		readFile(join(FIXTURES, "sample-video.mp4")),
		readFile(join(FIXTURES, "sample-image.png")),
	]);
	const shared = withFreeBox({ video, tag: "one" });
	const first = { nodeId: FIRST_NODE, nodeLabel: "Translate one" };
	return [
		...translation({
			...first,
			runId: "run-one-a",
			assetId: FIRST_RESULT,
			index: 1,
			content: shared,
		}),
		...translation({
			...first,
			runId: "run-one-b",
			assetId: SECOND_RESULT,
			index: 2,
			content: withFreeBox({ video, tag: "two" }),
		}),
		// Same bytes as the first result: two links, one library item.
		...translation({
			nodeId: SECOND_NODE,
			nodeLabel: "Translate two",
			runId: "run-two-a",
			assetId: OTHER_RESULT,
			index: 1,
			content: shared,
		}),
		mirrorRow({
			assetId: UPLOAD,
			type: "image",
			category: "upload",
			stem: "reference",
			content: image,
		}),
		mirrorRow({
			assetId: testUuid(0xe1),
			type: "subtitle",
			category: "generated",
			nodeId: FIRST_NODE,
			runId: "run-without-video",
			stem: "subtitles-en",
			content: Buffer.from("1\n00:00:00,000 --> 00:00:01,000\nOrphan\n"),
		}),
	];
}

/** The library copy name that registerFile in sync-library.ts gives a row. */
function libraryName({ file, sha256 }: { file: string; sha256: string }) {
	const extension = extname(file);
	// The mirror name ends in a dash and the first 8 characters of the asset ID.
	const stem = basename(file, extension).slice(0, -9);
	return `${stem.slice(0, 48)}-${sha256.slice(0, 12)}${extension}`;
}

/** Every path below a folder with the sha256 of each file's content. */
async function contentDigests(folder: string) {
	const names = await readdir(folder, { recursive: true });
	return Object.fromEntries(
		await Promise.all(
			names.map(async (name) => {
				const path = join(folder, name);
				if (!(await lstat(path)).isFile()) return [name, "not a file"];
				const content = await readFile(path);
				return [name, createHash("sha256").update(content).digest("hex")];
			})
		)
	);
}

/** Writes what a paused binding with one finished sync leaves on disk. */
async function seedStudio({
	projectId,
	documents,
	userData,
}: {
	projectId: string;
	documents: string;
	userData: string;
}) {
	const project = join(documents, "QCut", "Projects", projectId);
	const mirror = join(project, "ai-studio", CLOUD);
	const media = join(project, "media");
	const settings = join(userData, "studio-sync");
	const rows = await mirrorRows();
	for (const folder of [media, settings, mirror])
		await mkdir(folder, { recursive: true });
	const copied = new Set<string>();
	for (const { entry, content } of rows) {
		const path = join(mirror, entry.file);
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, content, { flag: "wx" });
		if (entry.type === "subtitle" || copied.has(entry.sha256)) continue;
		copied.add(entry.sha256);
		await writeFile(join(media, libraryName(entry)), content, { flag: "wx" });
	}
	await writeFile(
		join(mirror, "manifest.json"),
		JSON.stringify({
			format: "wzrd.project-sync",
			version: 2,
			projectId: CLOUD,
			revision: 7,
			title: "Offline canvas",
			files: [
				...rows.map(({ entry }) => entry),
				{ file: "../outside.mp4", type: "video" },
			],
		}),
		{ flag: "wx" }
	);
	await writeFile(
		join(settings, `${projectId}.json`),
		JSON.stringify({ projectId, cloudProjectId: CLOUD, autoSync: false }),
		{ flag: "wx", mode: 0o600 }
	);
	const digests = {
		mirror: await contentDigests(mirror),
		media: await contentDigests(media),
	};
	return { mirror, media, mediaCount: copied.size, digests };
}

/** Records and refuses every wzrd launch, so a regression cannot go online. */
async function blockCanvasCli({ app }: { app: ElectronApplication }) {
	await app.evaluate(() => {
		const { ChildProcess } = process.getBuiltinModule("node:child_process");
		const calls: string[] = [];
		(globalThis as CliCalls).__studioCliCalls = calls;
		const prototype = ChildProcess.prototype as unknown as {
			spawn: (options: { file?: string }) => unknown;
		};
		const { spawn } = prototype;
		prototype.spawn = function (options) {
			if (/(?:^|[/\\])wzrd(?:\.exe)?$/.test(options.file ?? "")) {
				calls.push(options.file ?? "");
				throw new Error("The wzrd CLI is blocked in this test");
			}
			return spawn.call(this, options);
		};
	});
}

/** The parts of the list that the dialog also shows, in the same order. */
function visibleState({ nodes }: StudioAssetList) {
	return nodes.map(({ versions }) => ({
		checked: versions.map(({ selected }) => selected),
		subtitles: versions.flatMap(({ subtitles }) => subtitles).length,
	}));
}

test("canvas versions are chosen offline in the UI and CLI without touching media or clips", async ({
	page,
	electronApp,
	apiPort,
	stateHome,
}, info) => {
	test.setTimeout(180_000);
	await blockCanvasCli({ app: electronApp });
	const paths = await electronApp.evaluate(({ app }, root) => {
		app.setPath("documents", root);
		return {
			documents: app.getPath("documents"),
			userData: app.getPath("userData"),
		};
	}, stateHome);
	// Never seed a real profile, even if the fixture changes.
	expect(paths.documents).toBe(stateHome);
	expect(paths.userData).toContain("qcut-isolated-e2e-");
	await createTestProject(page, "AI Studio Assets");
	const projectId = page.url().match(/\/editor\/([\w-]+)/)?.[1];
	if (!projectId) throw new Error("No local editor project");

	const studio = async <Result>(...args: string[]): Promise<Result> => {
		const { stdout } = await promisify(execFile)(
			process.execPath,
			[
				"dist/electron/native-pipeline/cli/cli.js",
				"studio",
				...args,
				"--project-id",
				projectId,
				"--cloud-project-id",
				CLOUD,
				"--port",
				String(apiPort),
				"--flat",
				"--json",
			],
			{ env: { ...process.env, XDG_STATE_HOME: stateHome } }
		);
		return JSON.parse(stdout);
	};
	const list = (...flags: string[]) =>
		studio<StudioAssetList>("assets", "list", ...flags);
	const select = ({ nodeId, assetId }: { nodeId: string; assetId: string }) =>
		studio<StudioAssetList>(
			"assets",
			"select",
			"--node",
			nodeId,
			"--asset-id",
			assetId
		);
	const snapshot = () =>
		page.evaluate(() => {
			const editor = window as unknown as Editor;
			return {
				media: editor.__mediaStore
					.getState()
					.mediaItems.map(({ id }) => id)
					.sort(),
				clips: editor.__timelineStore
					.getState()
					.tracks.flatMap((track) => track.elements)
					.map((element) => ({
						id: element.id,
						mediaId: "mediaId" in element ? element.mediaId : undefined,
						startTime: element.startTime,
						duration: element.duration,
					})),
			};
		});

	// The desktop reads a binding only when a project is selected, and creating
	// the project has already selected it as unbound. The reload clears that
	// selection, so opening the project again reads the seeded file.
	const seeded = await seedStudio({ projectId, ...paths });
	const button = page.getByTestId("studio-sync-button");
	const reopenProject = async () => {
		await page.reload();
		await page.getByTestId("timeline-track").first().waitFor();
		await ensureMediaTabActive(page);
		// The title gets a status once the binding is known. Opening the dialog
		// earlier would show the canvas picker, which asks the wzrd CLI.
		await expect(button).toHaveAttribute("title", /: ./, { timeout: 30_000 });
	};
	await reopenProject();
	const dialog = page.getByRole("dialog");
	const versionOf = ({ node, index }: { node: string; index: number }) =>
		dialog
			.getByTestId("studio-assets-node")
			.filter({ hasText: node })
			.getByTestId("studio-assets-version")
			.nth(index);
	const openAssets = async () => {
		await button.click();
		await expect(dialog.getByTestId("studio-assets")).toBeVisible();
		await expect(dialog.getByText("Offline canvas")).toBeVisible();
	};
	const closeAssets = async () => {
		await page.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);
	};
	const expectSameInDialog = async (expected: StudioAssetList) => {
		await expect
			.poll(async () => {
				const nodes = await dialog.getByTestId("studio-assets-node").all();
				return Promise.all(
					nodes.map(async (node) => {
						const versions = await node
							.getByTestId("studio-assets-version")
							.all();
						return {
							checked: await Promise.all(
								versions.map((version) => version.isChecked())
							),
							subtitles: await node
								.getByTestId("studio-assets-subtitle")
								.count(),
						};
					})
				);
			})
			.toEqual(visibleState(expected));
	};

	// The Media panel registers the seeded copies like any other project file.
	await expect
		.poll(async () => (await snapshot()).media.length, { timeout: 30_000 })
		.toBe(seeded.mediaCount);
	const initial = await list();
	expect(initial).toMatchObject({
		projectId,
		cloudProjectId: CLOUD,
		synced: true,
		title: "Offline canvas",
		revision: 7,
		skipped: 1,
		truncated: false,
		nodes: [
			{
				nodeId: FIRST_NODE,
				label: "Translate one",
				selection: { state: "none" },
				versions: [
					{ assetId: FIRST_RESULT, type: "video", resultIndex: 1 },
					{ assetId: SECOND_RESULT, type: "video", resultIndex: 2 },
				],
			},
			{
				nodeId: SECOND_NODE,
				label: "Translate two",
				selection: { state: "none" },
				versions: [{ assetId: OTHER_RESULT, type: "video", resultIndex: 1 }],
			},
		],
		ungrouped: [{ assetId: UPLOAD, type: "image", category: "upload" }],
		unmatchedSubtitles: [
			{ assetId: testUuid(0xe1), runId: "run-without-video" },
		],
	});
	const versions = initial.nodes.flatMap((node) => node.versions);
	for (const { runId, subtitles } of versions) {
		expect(subtitles).toHaveLength(2);
		expect(subtitles).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ role: "source", runId, available: true }),
				expect.objectContaining({
					role: "translation",
					language: "en",
					runId,
					available: true,
				}),
			])
		);
		for (const { file } of subtitles)
			expect(file).toMatch(/^subtitles\/subtitles-(?:source|en)-[^/\\]+\.srt$/);
	}
	const { media } = await snapshot();
	const linked = [...versions, ...initial.ungrouped].map(
		({ mediaId }) => mediaId
	);
	expect([...new Set(linked)].sort()).toEqual(media);
	expect(versions[2].mediaId).toBe(versions[0].mediaId);
	expect(versions[1].mediaId).not.toBe(versions[0].mediaId);

	// A clip that uses the first result must keep it after another is chosen.
	const clipMediaId = versions[0].mediaId;
	if (!clipMediaId) throw new Error("The first result is not in the library");
	await expect
		.poll(() =>
			page.evaluate((id) => {
				const { mediaItems } = (
					window as unknown as Editor
				).__mediaStore.getState();
				return mediaItems.find((item) => item.id === id)?.duration ?? 0;
			}, clipMediaId)
		)
		.toBeGreaterThan(0);
	expect(
		await page.evaluate(async (id) => {
			const editor = window as unknown as Editor;
			const item = editor.__mediaStore
				.getState()
				.mediaItems.find((candidate) => candidate.id === id);
			const timeline = editor.__timelineStore.getState();
			return Boolean(
				item &&
					timeline.addMediaAtTime(item, 0) &&
					(await timeline.saveImmediate())
			);
		}, clipMediaId)
	).toBe(true);
	const before = await snapshot();
	expect(before.clips.map(({ mediaId }) => mediaId)).toContain(clipMediaId);
	const files = async () => ({
		mirror: await contentDigests(seeded.mirror),
		media: await contentDigests(seeded.media),
	});
	const filesBefore = await files();
	expect(filesBefore).toMatchObject(seeded.digests);

	await openAssets();
	await expectSameInDialog(initial);
	const nodes = dialog.getByTestId("studio-assets-node");
	await expect(nodes.nth(0)).toContainText("Translate one");
	await expect(nodes.nth(1)).toContainText("Translate two");
	for (const [index, node] of initial.nodes.entries()) {
		for (const { file } of node.versions.flatMap((item) => item.subtitles))
			await expect(nodes.nth(index)).toContainText(file);
	}
	await versionOf({ node: "Translate one", index: 1 }).click();
	await expect(versionOf({ node: "Translate one", index: 1 })).toBeChecked();
	await expect
		.poll(async () => (await list()).nodes.map(({ selection }) => selection))
		.toEqual([
			{ state: "selected", assetId: SECOND_RESULT },
			{ state: "none" },
		]);
	await expectSameInDialog(await list());
	await page.screenshot({ path: info.outputPath("chosen.png") });
	await closeAssets();

	const chosen = await select({ nodeId: SECOND_NODE, assetId: OTHER_RESULT });
	expect(chosen.nodes).toMatchObject([
		{
			nodeId: SECOND_NODE,
			selection: { state: "selected", assetId: OTHER_RESULT },
		},
	]);
	// A result of another node is refused and leaves both choices in place.
	await expect(
		select({ nodeId: SECOND_NODE, assetId: FIRST_RESULT })
	).rejects.toThrow();
	const both = await list();
	expect(both.nodes.map(({ selection }) => selection)).toEqual([
		{ state: "selected", assetId: SECOND_RESULT },
		{ state: "selected", assetId: OTHER_RESULT },
	]);
	expect((await list("--node", SECOND_NODE)).nodes).toEqual([both.nodes[1]]);
	await openAssets();
	await expectSameInDialog(both);
	// The open dialog follows choices made in the CLI.
	for (const [index, assetId] of [FIRST_RESULT, SECOND_RESULT].entries()) {
		await select({ nodeId: FIRST_NODE, assetId });
		await expect(versionOf({ node: "Translate one", index })).toBeChecked();
	}
	await expectSameInDialog(both);
	await closeAssets();
	expect(await snapshot()).toEqual(before);

	await reopenProject();
	await openAssets();
	expect(await list()).toEqual(both);
	await expectSameInDialog(both);
	await expect(versionOf({ node: "Translate one", index: 1 })).toBeChecked();
	await page.screenshot({ path: info.outputPath("reloaded.png") });
	await closeAssets();
	await expect.poll(snapshot).toEqual(before);
	expect(await files()).toEqual(filesBefore);

	// Removing the item in the editor keeps its file, but ends the choice.
	const removedMediaId = versions[1].mediaId;
	if (!removedMediaId) throw new Error("The second result has no media item");
	await page.evaluate(
		([project, id]) =>
			(window as unknown as Editor).__mediaStore
				.getState()
				.removeMediaItem(project, id),
		[projectId, removedMediaId]
	);
	expect(await files()).toEqual(filesBefore);
	const afterRemoval = await list();
	expect(afterRemoval.nodes).toMatchObject([
		{
			selection: { state: "unavailable", assetId: SECOND_RESULT },
			versions: [{ mediaId: clipMediaId }, { mediaId: null }],
		},
		{
			selection: { state: "selected", assetId: OTHER_RESULT },
			versions: [{ mediaId: clipMediaId }],
		},
	]);
	await expect(
		select({ nodeId: FIRST_NODE, assetId: SECOND_RESULT })
	).rejects.toThrow();
	expect(await list()).toEqual(afterRemoval);
	expect((await snapshot()).clips).toEqual(before.clips);

	const status = await studio<StudioSyncState>("sync", "status");
	expect(status).toMatchObject({
		cloudProjectId: CLOUD,
		autoSync: false,
		status: "paused",
	});
	expect(status.syncId).toBeUndefined();
	expect(status.lastSync).toBeUndefined();
	expect(
		await electronApp.evaluate(() => (globalThis as CliCalls).__studioCliCalls)
	).toEqual([]);
});
