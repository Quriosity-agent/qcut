import { createHash } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { BrowserWindow } from "electron";
import { afterEach, describe, expect, it, vi } from "vitest";
import { groupAssets } from "../ai-studio/asset-groups";
import type { AssetRow } from "../ai-studio/asset-manifest";
import {
	STUDIO_ASSETS,
	STUDIO_ASSETS_CHANGED,
	STUDIO_LIBRARY,
	STUDIO_LIBRARY_RESPONSE,
	STUDIO_SYNC_PROJECT,
	type StudioAssetList,
} from "../ai-studio/contract";
import { attachStudioSync } from "../ai-studio/sync-host";
import { importMirror } from "../ai-studio/sync-library";
import { createMediaId } from "../claude/handlers/claude-media-names";
import type { ClaudeMediaImportedEvent } from "../types/claude-media-bridge-api";

type Reply = (event: object, response: unknown) => void;

const { paths, replies } = vi.hoisted(() => ({
	paths: { documents: "", userData: "" },
	replies: new Map<string, Reply>(),
}));
vi.mock("electron", () => ({
	app: { getPath: (name: keyof typeof paths) => paths[name] },
	ipcMain: {
		on: (channel: string, listener: Reply) => replies.set(channel, listener),
		handle: vi.fn(),
		removeListener: (channel: string) => replies.delete(channel),
	},
	shell: { openPath: vi.fn() },
	BrowserWindow: { getAllWindows: () => [] },
}));

const projectId = "local-1";
const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const context = { nodeId: "node-a", runId: "run-1" };
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

const digest = (body: string) =>
	createHash("sha256").update(body).digest("hex");
const uuid = (value: number) =>
	`00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;

/** A raw manifest row. The body defaults to the file name. */
function source({
	id,
	file,
	body = file,
	...fields
}: {
	id: number;
	file: string;
	body?: string;
	[field: string]: unknown;
}) {
	return {
		assetId: uuid(id),
		file,
		type: "video",
		category: "generated",
		bytes: Buffer.byteLength(body),
		sha256: digest(body),
		...fields,
	};
}

const subtitle = (fields: Record<string, unknown> = {}) =>
	source({
		id: 90,
		file: "subtitles/subtitles-en.srt",
		type: "subtitle",
		...context,
		...fields,
	});

/** The real IPC host and sync session, bound to a paused canvas. */
async function setup() {
	const base = await mkdtemp(join(tmpdir(), "qcut-assets-safety-"));
	paths.documents = join(base, "Documents");
	paths.userData = join(base, "user");
	const root = join(paths.documents, "QCut", "Projects");
	const settings = join(paths.userData, "studio-sync");
	const directory = join(root, projectId, "ai-studio", cloudProjectId);
	const media = join(root, projectId, "media");
	for (const folder of [settings, directory, media])
		await mkdir(folder, { recursive: true });
	await writeFile(
		join(settings, `${projectId}.json`),
		JSON.stringify({ projectId, cloudProjectId, autoSync: false })
	);

	type Listener = (event: object, payload: unknown) => unknown;
	const handlers = new Map<string, Listener>();
	const register = (channel: string, listener: Listener) => {
		handlers.set(channel, listener);
	};
	const mainFrame = {};
	/** Names removed in the editor, which leaves their files on disk. */
	const removed = new Set<string>();
	async function answerLibrary({ requestId }: { requestId: string }) {
		const names = await readdir(media);
		const respond = (senderFrame: object, result: unknown) =>
			replies.get(STUDIO_LIBRARY_RESPONSE)?.(
				{ sender: webContents, senderFrame },
				{ requestId, result }
			);
		// An answer from any other frame must be ignored.
		respond({}, []);
		respond(
			mainFrame,
			names
				.filter((name) => !removed.has(name))
				.map((name) => ({
					id: createMediaId({ fileName: name }),
					path: join(media, name),
				}))
		);
	}
	const webContents = {
		mainFrame,
		ipc: { on: register, handle: register },
		on: vi.fn(),
		send: vi.fn((channel: string, payload: { requestId: string }) => {
			if (channel === STUDIO_LIBRARY) void answerLibrary(payload);
		}),
		isDestroyed: () => false,
	};
	const window = {
		once: vi.fn(),
		isDestroyed: () => false,
		webContents,
	};
	const external = attachStudioSync({
		window: window as unknown as BrowserWindow,
	});
	async function invoke({
		channel = STUDIO_ASSETS,
		payload,
		senderFrame = mainFrame,
	}: {
		channel?: string;
		payload: unknown;
		senderFrame?: object;
	}) {
		const handler = handlers.get(channel);
		if (!handler) throw new Error(`Missing handler ${channel}`);
		return handler({ senderFrame }, payload);
	}
	const open = (id: string | null) =>
		invoke({ channel: STUDIO_SYNC_PROJECT, payload: id });
	await open(projectId);
	cleanups.push(async () => {
		await open(null);
		await rm(base, { recursive: true, force: true });
	});

	return {
		base,
		directory,
		media,
		removed,
		external,
		changes: () =>
			webContents.send.mock.calls.filter(
				([channel]) => channel === STUDIO_ASSETS_CHANGED
			),
		selections: join(settings, "selections"),
		invoke,
		open,
		list: async () =>
			(await invoke({
				payload: { action: "list", projectId },
			})) as StudioAssetList,
		writeManifest: (files: unknown[]) =>
			writeFile(
				join(directory, "manifest.json"),
				JSON.stringify({
					format: "wzrd.project-sync",
					version: 2,
					projectId: cloudProjectId,
					account: "private-account",
					files,
				})
			),
		put: async ({ file, body = file }: { file: string; body?: string }) => {
			const path = join(directory, file);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, body);
		},
		importAll: async () => {
			const acknowledged: Array<Omit<ClaudeMediaImportedEvent, "requestId">> =
				[];
			await importMirror({
				mirror: { root, projectId, cloudProjectId },
				acknowledge: async (item) => {
					acknowledged.push(item);
				},
				cache: new Map(),
				signal: new AbortController().signal,
			});
			return acknowledged;
		},
	};
}

function versionsOf({ list }: { list: StudioAssetList }) {
	return [...list.nodes.flatMap(({ versions }) => versions), ...list.ungrouped];
}

describe("Studio assets over IPC", () => {
	it("refuses a subframe and a closed project without saving anything", async () => {
		const { invoke, open, writeManifest, put, importAll, selections } =
			await setup();
		const video = source({ id: 1, file: "videos/a.mp4", ...context });
		await writeManifest([video]);
		await put(video);
		await importAll();
		const payload = {
			action: "select",
			projectId,
			cloudProjectId,
			nodeId: context.nodeId,
			assetId: video.assetId,
		};
		await expect(invoke({ payload, senderFrame: {} })).rejects.toThrow(
			"Expected the QCut editor"
		);
		await open(null);
		await expect(invoke({ payload })).rejects.toThrow("Open");
		await expect(readdir(selections)).rejects.toThrow("ENOENT");

		await open(projectId);
		await invoke({ payload });
		expect(await readdir(selections)).toEqual([
			`${projectId}.${cloudProjectId}.json`,
		]);
	});

	it("tells the editor only about choices saved from outside", async () => {
		const { invoke, external, changes, writeManifest, put, importAll } =
			await setup();
		const video = source({ id: 1, file: "videos/a.mp4", ...context });
		await writeManifest([video]);
		await put(video);
		await importAll();
		const select = {
			action: "select" as const,
			projectId,
			cloudProjectId,
			nodeId: context.nodeId,
			assetId: video.assetId,
		};
		await invoke({ payload: select });
		await external.assets({ action: "list", projectId });
		await expect(
			external.assets({ ...select, assetId: uuid(9) })
		).rejects.toThrow("Unknown version");
		expect(changes()).toEqual([]);

		await external.assets(select);
		expect(changes()).toEqual([
			[STUDIO_ASSETS_CHANGED, { projectId, cloudProjectId }],
		]);
	});

	it("asks the editor which imported files are still in the library", async () => {
		const { invoke, list, writeManifest, put, importAll, removed, selections } =
			await setup();
		const video = source({ id: 1, file: "videos/a.mp4", ...context });
		await writeManifest([video]);
		await put(video);
		const [item] = await importAll();
		expect(versionsOf({ list: await list() })[0].mediaId).toBe(item.id);

		removed.add(item.name);
		expect(versionsOf({ list: await list() })[0].mediaId).toBeNull();
		await expect(
			invoke({
				payload: {
					action: "select",
					projectId,
					cloudProjectId,
					nodeId: context.nodeId,
					assetId: video.assetId,
				},
			})
		).rejects.toThrow("not in the media library");
		await expect(readdir(selections)).rejects.toThrow("ENOENT");
	});

	it("exposes no folder, account or unknown field in lists and errors", async () => {
		const { base, directory, list, writeManifest, put, importAll } =
			await setup();
		const video = source({
			id: 1,
			file: "videos/a.mp4",
			...context,
			signedUrl: "https://example.invalid/private-token",
		});
		await writeManifest([video, subtitle({ path: "/private-path" })]);
		await put(video);
		await importAll();
		const text = JSON.stringify(await list());
		expect(text).toContain("subtitles/subtitles-en.srt");
		expect(text).not.toContain(base);
		expect(text).not.toContain("private-");
		// Checksums stay internal. A caller identifies versions by asset ID.
		expect(text).not.toContain(video.sha256);

		await writeFile(join(directory, "manifest.json"), "private-account {");
		const error: unknown = await list().catch((reason) => reason);
		expect(error).toBeInstanceOf(Error);
		expect(String(error)).not.toContain(base);
		expect(String(error)).not.toContain("private-");
	});
});

describe("Studio assets after a real import", () => {
	it("returns exactly the media IDs that the sync registered", async () => {
		const { list, media, writeManifest, put, importAll } = await setup();
		// The user's older copy keeps its name: sync adopts it by its bytes.
		const adopted = `renamed-${digest("adopted").slice(0, 12)}.mp4`;
		await writeFile(join(media, adopted), "adopted");
		const missing = source({
			id: 1,
			file: "videos/gone.mov",
			body: "shared",
			nodeId: "a",
		});
		const files = [
			missing,
			source({ id: 2, file: "videos/b.mp4", body: "shared", nodeId: "b" }),
			source({ id: 3, file: "videos/c.mov", body: "shared", nodeId: "c" }),
			source({ id: 4, file: "videos/d.mp4", body: "adopted", nodeId: "d" }),
			source({ id: 5, file: "videos/lost.mp4", nodeId: "e" }),
		];
		await writeManifest(files);
		for (const { file, body } of [
			{ file: "videos/b.mp4", body: "shared" },
			{ file: "videos/c.mov", body: "shared" },
			{ file: "videos/d.mp4", body: "adopted" },
		])
			await put({ file, body });

		const acknowledged = await importAll();
		expect(acknowledged).toHaveLength(2);
		const [shared, reused] = acknowledged;
		expect(reused.name).toBe(adopted);
		const versions = versionsOf({ list: await list() });
		expect(versions.map(({ mediaId }) => mediaId)).toEqual([
			shared.id,
			shared.id,
			shared.id,
			reused.id,
			null,
		]);
	});
});

describe("Studio subtitles beside an unusable video row", () => {
	// Both videos belong to the run. Leaving one out of the list must not make
	// the other one look like the only video that the subtitle can belong to.
	it.each([
		["an uppercase extension", { file: "videos/b.MP4" }],
		["an unsupported container", { file: "videos/b.mpeg" }],
		["a malformed checksum", { sha256: "abc" }],
		["a missing size", { bytes: undefined }],
		["an unknown category", { category: "other" }],
	])("does not guess when the second video has %s", async (_, broken) => {
		const { list, writeManifest } = await setup();
		await writeManifest([
			source({ id: 1, file: "videos/a.mp4", ...context }),
			{ ...source({ id: 2, file: "videos/b.mp4", ...context }), ...broken },
			subtitle(),
		]);
		const result = await list();
		expect(
			versionsOf({ list: result }).flatMap(({ subtitles }) => subtitles)
		).toEqual([]);
		expect(result.unmatchedSubtitles.map(({ assetId }) => assetId)).toEqual([
			uuid(90),
		]);
	});
});

describe("Studio assets response size", () => {
	it.each([
		["unmatched", { runId: "run-2" }],
		["matched", {}],
	])("limits %s subtitles and reports it", (_, fields) => {
		const row = (value: ReturnType<typeof source>) =>
			({ ...value, available: true }) as unknown as AssetRow;
		const count = 10_000;
		const result = groupAssets({
			rows: [
				row(source({ id: 1, file: "videos/a.mp4", ...context })),
				...Array.from({ length: count }, (_unused, index) =>
					row({ ...subtitle(fields), assetId: uuid(100 + index) })
				),
			],
			media: new Map(),
			preferences: new Map(),
		});
		const listed =
			result.unmatchedSubtitles.length +
			result.nodes
				.flatMap(({ versions }) => versions)
				.reduce((total, { subtitles }) => total + subtitles.length, 0);
		expect(listed).toBeLessThan(count);
		expect(result.truncated).toBe(true);
	});

	it.each([
		["after another node", { before: 1999, count: 3, nodeId: undefined }],
		["within one node", { before: 0, count: 2002, nodeId: "node-b" }],
	])("keeps the chosen version visible %s", (_, sizes) => {
		const { before, count, nodeId } = sizes;
		const rows = Array.from({ length: before + count }, (_unused, index) => ({
			...source({ id: index + 1, file: `videos/${index}.mp4` }),
			nodeId: index < before ? "node-a" : "node-b",
			resultIndex: index + 1,
			available: true,
		})) as unknown as AssetRow[];
		const chosen = rows[rows.length - 1];
		const list = (media: Map<string, { mediaId: string; name: string }>) => {
			const { nodes, truncated } = groupAssets({
				rows,
				media,
				preferences: new Map([["node-b", chosen]]),
				nodeId,
			});
			expect(truncated).toBe(true);
			const versions = nodes.flatMap((node) => node.versions);
			return {
				state: nodes[nodes.length - 1].selection.state,
				ids: versions.map(({ assetId }) => assetId),
				checked: versions
					.filter(({ selected }) => selected)
					.map(({ assetId }) => assetId),
			};
		};
		const ids = rows.map(({ assetId }) => assetId);
		expect(
			list(new Map([[chosen.sha256, { mediaId: "media-b", name: "b.mp4" }]]))
		).toEqual({
			state: "selected",
			ids: [...ids.slice(0, 1999), chosen.assetId],
			checked: [chosen.assetId],
		});
		// Without its library item the choice takes no slot.
		expect(list(new Map())).toEqual({
			state: "unavailable",
			ids: ids.slice(0, 2000),
			checked: [],
		});
	});
});

describe("Studio choice after the canvas changed", () => {
	it("does not follow the same bytes to another asset ID", async () => {
		const { invoke, list, writeManifest, put, importAll, selections } =
			await setup();
		const first = source({ id: 1, file: "videos/a.mp4", ...context });
		await writeManifest([first]);
		await put(first);
		await importAll();
		await invoke({
			payload: {
				action: "select",
				projectId,
				cloudProjectId,
				nodeId: context.nodeId,
				assetId: first.assetId,
			},
		});
		const file = join(selections, `${projectId}.${cloudProjectId}.json`);
		const saved = await readFile(file, "utf8");

		await writeManifest([{ ...first, assetId: uuid(2) }]);
		const [node] = (await list()).nodes;
		expect(node.selection).toEqual({
			state: "unavailable",
			assetId: first.assetId,
		});
		expect(node.versions).toEqual([
			expect.objectContaining({
				assetId: uuid(2),
				mediaId: expect.any(String),
				selected: false,
			}),
		]);
		expect(await readFile(file, "utf8")).toBe(saved);
	});
});
