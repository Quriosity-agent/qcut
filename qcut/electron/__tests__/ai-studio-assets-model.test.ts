import { createHash, randomUUID } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readdir,
	rename,
	rm,
	symlink,
	utimes,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AssetPreference, groupAssets } from "../ai-studio/asset-groups";
import {
	type AssetRow,
	readAssetManifest,
	versionKey,
} from "../ai-studio/asset-manifest";
import { createMediaResolver, type LocalMedia } from "../ai-studio/asset-media";
import { matchSubtitles } from "../ai-studio/asset-subtitles";
import { createMediaId } from "../claude/handlers/claude-media-names";

vi.mock("electron", () => ({ app: {} }));

const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const projectId = "local-1";
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

const digest = (body: string) =>
	createHash("sha256").update(body).digest("hex");
const uuid = (value: number) =>
	`00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
let sequence = 1000;

/** A parsed row whose checksum and size belong to `body`. */
function row({
	body,
	...fields
}: Partial<AssetRow> & { body?: string } = {}): AssetRow {
	const assetId = fields.assetId ?? uuid(++sequence);
	const content = body ?? assetId;
	return {
		assetId,
		file: "videos/clip.mp4",
		type: "video",
		category: "generated",
		bytes: Buffer.byteLength(content),
		sha256: digest(content),
		available: true,
		...fields,
	};
}

function sidecar({
	stem = "subtitles-en",
	...fields
}: Partial<AssetRow> & { stem?: string } = {}) {
	return row({ type: "subtitle", file: `subtitles/${stem}.srt`, ...fields });
}

/** Every version is imported, one library item per checksum. */
function imported(rows: AssetRow[]) {
	const media = new Map<string, LocalMedia>();
	for (const { sha256 } of rows)
		media.set(sha256, { mediaId: `media_${sha256}`, name: `${sha256}.mp4` });
	return media;
}

function group({
	rows,
	media = imported(rows),
	preferences = new Map(),
	nodeId,
}: {
	rows: AssetRow[];
	media?: Map<string, LocalMedia>;
	preferences?: Map<string, AssetPreference>;
	nodeId?: string;
}) {
	return groupAssets({ rows, media, preferences, nodeId });
}

async function setup() {
	const base = await mkdtemp(join(tmpdir(), "qcut-assets-test-"));
	cleanups.push(() => rm(base, { recursive: true, force: true }));
	const root = join(base, "Projects");
	const project = join(root, projectId);
	const parent = join(project, "ai-studio");
	const directory = join(parent, cloudProjectId);
	const media = join(project, "media");
	await mkdir(root);
	return {
		base,
		root,
		directory,
		media,
		folders: { project, parent, directory, media },
		read: () => readAssetManifest({ root, projectId, cloudProjectId }),
		put: async (file: string, body: string) => {
			const path = join(directory, file);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, body);
		},
		sync: async ({
			files,
			...fields
		}: {
			files: unknown[];
			[field: string]: unknown;
		}) => {
			await mkdir(directory, { recursive: true });
			await mkdir(media, { recursive: true });
			await writeFile(
				join(directory, "manifest.json"),
				JSON.stringify({
					format: "wzrd.project-sync",
					version: 2,
					projectId: cloudProjectId,
					files,
					...fields,
				})
			);
		},
	};
}

/** A raw manifest row, with the field names the sync command writes. */
function source(fields: Record<string, unknown> = {}) {
	return {
		file: "images/shot.png",
		bytes: 5,
		type: "image",
		category: "generated",
		assetId: randomUUID(),
		sha256: digest("image"),
		...fields,
	};
}

describe("readAssetManifest", () => {
	it.each([
		["no project folder", []],
		["no mirror folder", ["project"]],
		["no manifest", ["project", "directory", "media"]],
	] as const)("returns null and creates nothing with %s", async (_, names) => {
		const { root, folders, read } = await setup();
		for (const name of names) await mkdir(folders[name], { recursive: true });
		const before = await readdir(root, { recursive: true });
		expect(await read()).toBeNull();
		expect(await readdir(root, { recursive: true })).toEqual(before);
	});

	it("reads a synced canvas after the media folder was removed", async () => {
		const { read, sync, media, folders } = await setup();
		await sync({ files: [source()] });
		await rm(media, { recursive: true });
		expect((await read())?.rows).toHaveLength(1);
		expect(await readdir(folders.project)).toEqual(["ai-studio"]);
	});

	it("maps provenance and lowercases the asset ID", async () => {
		const { read, sync, put, media } = await setup();
		const assetId = randomUUID();
		const createdAt = "2026-01-02T03:04:05.000Z";
		await put("images/shot.png", "image");
		await sync({
			title: "Episode",
			revision: 7,
			account: "private-account",
			files: [
				source({
					assetId: assetId.toUpperCase(),
					nodeId: "node-a",
					nodeLabel: "Shot",
					nodeResultIndex: 2,
					runId: "run-a",
					taskId: "task-a",
					originalName: "original.png",
					resultLabel: "Take 2",
					createdAt,
					signedUrl: "https://example.invalid/private",
				}),
			],
		});
		const manifest = await read();
		expect(manifest).toEqual({
			title: "Episode",
			revision: 7,
			skipped: 0,
			media,
			rows: [
				{
					file: "images/shot.png",
					bytes: 5,
					type: "image",
					category: "generated",
					sha256: digest("image"),
					assetId,
					available: true,
					nodeId: "node-a",
					nodeLabel: "Shot",
					resultIndex: 2,
					runId: "run-a",
					taskId: "task-a",
					name: "original.png",
					label: "Take 2",
					createdAt,
				},
			],
		});
		// The internal media directory, checked above, may be under /private/tmp.
		const { media: _directory, ...metadata } = manifest ?? {};
		expect(JSON.stringify(metadata)).not.toContain("private");
	});

	it("reads a row without a category as generated", async () => {
		const { read, sync } = await setup();
		await sync({
			files: [
				source({ category: undefined }),
				source({ category: "upload" }),
				...[null, "", "Generated"].map((category) => source({ category })),
			],
		});
		const manifest = await read();
		expect(manifest?.rows.map(({ category }) => category)).toEqual([
			"generated",
			"upload",
		]);
		expect(manifest?.skipped).toBe(3);
	});

	it("skips and counts rows with malformed required fields", async () => {
		const { read, sync } = await setup();
		const malformed = [
			null,
			"row",
			source({ assetId: "not-a-uuid" }),
			source({ sha256: "abc" }),
			source({ bytes: 0 }),
			source({ bytes: "5" }),
			source({ type: "script" }),
			source({ category: "other" }),
			source({ file: undefined }),
			source({ file: "../private.png" }),
			source({ file: "images/../../private.png" }),
			source({ file: "images/..\\private.png" }),
			source({ file: "/images/shot.png" }),
			source({ file: "elsewhere/shot.png" }),
		];
		await sync({ files: [...malformed, source()] });
		const manifest = await read();
		expect(manifest?.skipped).toBe(malformed.length);
		expect(manifest?.rows).toHaveLength(1);
	});

	it.each([
		["nodeId", "nodeId", ["", 5, "-flag", "a\u0000b", "x".repeat(201)]],
		["nodeResultIndex", "resultIndex", [0, -1, 1.5, "1", null]],
		["nodeLabel", "nodeLabel", [5, {}, "\u0000\u0007"]],
		["originalName", "name", [[], false]],
		["createdAt", "createdAt", ["yesterday-ish", 5]],
	] as const)("drops a malformed optional %s but keeps the row", async (input, output, values) => {
		const { read, sync } = await setup();
		await sync({ files: values.map((value) => source({ [input]: value })) });
		const manifest = await read();
		expect(manifest?.skipped).toBe(0);
		expect(manifest?.rows.map((item) => item[output])).toEqual(
			values.map(() => undefined)
		);
	});

	it("strips control characters and limits text to 200 characters", async () => {
		const { read, sync } = await setup();
		await sync({
			title: "Epi\u0000sode",
			files: [
				source({ nodeLabel: "Sh\u001bot", resultLabel: "x".repeat(5000) }),
			],
		});
		const manifest = await read();
		expect(manifest?.title).toBe("Episode");
		expect(manifest?.rows[0].nodeLabel).toBe("Shot");
		expect(manifest?.rows[0].label).toBe("x".repeat(200));
	});

	it("keeps rows whose mirror file is missing, incomplete or behind a link", async () => {
		const { base, directory, read, sync, put } = await setup();
		await put("images/ok.png", "image");
		await put("images/short.png", "img");
		await mkdir(join(base, "outside"));
		await writeFile(join(base, "outside", "shot.png"), "image");
		await symlink(
			join(base, "outside"),
			join(directory, "originals"),
			"junction"
		);
		await sync({
			files: [
				source({ file: "images/ok.png" }),
				source({ file: "images/missing.png" }),
				source({ file: "images/short.png" }),
				source({ file: "originals/shot.png" }),
			],
		});
		const manifest = await read();
		expect(manifest?.skipped).toBe(0);
		expect(manifest?.rows.map(({ available }) => available)).toEqual([
			true,
			false,
			false,
			false,
		]);
	});

	it.each([
		"project",
		"parent",
		"directory",
		"media",
	] as const)("rejects a linked %s folder without exposing its path", async (name) => {
		const { base, folders, read, sync } = await setup();
		await sync({ files: [source()] });
		const target = join(base, "elsewhere");
		await rename(folders[name], target);
		await symlink(target, folders[name], "junction");
		const error = await read().catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(Error);
		expect((error as Error).message).not.toContain(base);
	});

	it("rejects foreign, unsupported and oversized manifests", async () => {
		const { read, sync } = await setup();
		for (const fields of [
			{ projectId: randomUUID() },
			{ version: 1 },
			{ format: "other" },
		]) {
			await sync({ files: [], ...fields });
			await expect(read()).rejects.toThrow();
		}
		await sync({ files: Array(20_000).fill(null) });
		expect((await read())?.skipped).toBe(20_000);
		await sync({ files: Array(20_001).fill(null) });
		await expect(read()).rejects.toThrow();
	});
});

describe("createMediaResolver", () => {
	async function library(files: Record<string, string>) {
		const { media } = await setup();
		await mkdir(media, { recursive: true });
		for (const [name, body] of Object.entries(files))
			await writeFile(join(media, name), body);
		const resolver = createMediaResolver();
		return {
			media,
			// Every file on disk still has its library item.
			resolve: (input: { media: string; rows: AssetRow[] }) =>
				resolver({
					...input,
					findItem: ({ name }) => createMediaId({ fileName: name }),
				}),
		};
	}
	const image = (body: string, file = "images/shot.png") =>
		row({ body, file, type: "image" });
	const libraryName = (body: string, extension = "png") =>
		`local-${digest(body).slice(0, 12)}.${extension}`;

	it("links a renamed import by its bytes and shares one item between nodes", async () => {
		const name = libraryName("image");
		const { media, resolve } = await library({ [name]: "image" });
		const rows = [
			{ ...image("image"), nodeId: "a" },
			{ ...image("image", "images/copy.png"), nodeId: "b" },
		];
		const resolved = await resolve({ media, rows });
		const local = { mediaId: createMediaId({ fileName: name }), name };
		expect([...resolved]).toEqual([
			[digest("image"), { ...local, stamp: expect.any(String) }],
		]);
		expect(await readdir(media)).toEqual([name]);
		const { nodes } = group({ rows, media: resolved });
		expect(nodes.map(({ versions }) => versions[0].mediaId)).toEqual([
			local.mediaId,
			local.mediaId,
		]);
	});

	it("uses the first row in manifest order when shared bytes have two extensions", async () => {
		const { media, resolve } = await library({
			[libraryName("image")]: "image",
			[libraryName("image", "jpg")]: "image",
		});
		const rows = [image("image", "images/b.jpg"), image("image")];
		const names = async (ordered: AssetRow[]) =>
			[...(await resolve({ media, rows: ordered })).values()].map(
				({ name }) => name
			);
		expect(await names(rows)).toEqual([libraryName("image", "jpg")]);
		expect(await names([...rows].reverse())).toEqual([libraryName("image")]);
	});

	it("ignores matching names, wrong bytes and a missing media folder", async () => {
		const { media, resolve } = await library({
			"shot.png": "image",
			[libraryName("other")]: "edits",
		});
		const rows = [image("image"), image("other")];
		expect((await resolve({ media, rows })).size).toBe(0);
		await rm(media, { recursive: true });
		expect((await resolve({ media, rows })).size).toBe(0);
		await expect(readdir(media)).rejects.toThrow("ENOENT");
	});

	it("rejects a same-size edit after the original digest was cached", async () => {
		const name = libraryName("image");
		const { media, resolve } = await library({ [name]: "image" });
		const rows = [image("image")];
		expect((await resolve({ media, rows })).size).toBe(1);
		await writeFile(join(media, name), "edits");
		await utimes(join(media, name), 1_000_000, 1_000_000);
		expect((await resolve({ media, rows })).size).toBe(0);
		await writeFile(join(media, name), "image");
		expect((await resolve({ media, rows })).size).toBe(1);
	});

	// Creating file links on Windows needs a privilege that CI does not have.
	it.skipIf(process.platform === "win32")(
		"rejects a linked library file",
		async () => {
			const { media, resolve } = await library({ "real.png": "image" });
			await symlink(join(media, "real.png"), join(media, libraryName("image")));
			expect((await resolve({ media, rows: [image("image")] })).size).toBe(0);
		}
	);
});

describe("matchSubtitles", () => {
	const inRun = { nodeId: "node-a", runId: "run-1" };

	it("links source and translated subtitles to each of two translation nodes", () => {
		const rows: AssetRow[] = [];
		const expected: Array<{ video: string; files: string[] }> = [];
		for (const nodeId of ["node-a", "node-b"]) {
			const context = { nodeId, runId: `run-${nodeId}` };
			const video = row({ ...context, resultIndex: 1, taskId: "task" });
			const translated = sidecar({ ...context, stem: "subtitles-en" });
			const original = sidecar({ ...context, stem: "subtitles-source" });
			rows.push(translated, video, original);
			expected.push({
				video: versionKey(video),
				files: [original.assetId, translated.assetId],
			});
		}
		const { byVersion, unmatched } = matchSubtitles({ rows });
		expect(unmatched).toEqual([]);
		expect(byVersion.size).toBe(2);
		for (const { video, files } of expected) {
			const subtitles = byVersion.get(video) ?? [];
			expect(subtitles).toHaveLength(2);
			expect(subtitles).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						assetId: files[0],
						role: "source",
						file: "subtitles/subtitles-source.srt",
					}),
					expect.objectContaining({
						assetId: files[1],
						role: "translation",
						language: "en",
						file: "subtitles/subtitles-en.srt",
					}),
				])
			);
		}
	});

	it.each([
		["another run", { nodeId: "node-a", runId: "run-2" }, inRun],
		["another node", { nodeId: "node-b", runId: "run-1" }, inRun],
		["no subtitle run", { nodeId: "node-a" }, inRun],
		["no subtitle node", { runId: "run-1" }, inRun],
		["no run on either side", { nodeId: "node-a" }, { nodeId: "node-a" }],
		["no node on either side", { runId: "run-1" }, { runId: "run-1" }],
		[
			"a different task",
			{ ...inRun, taskId: "task-2" },
			{ ...inRun, taskId: "task-1" },
		],
		[
			"a different result",
			{ ...inRun, resultIndex: 2 },
			{ ...inRun, resultIndex: 1 },
		],
	])("does not link a subtitle with %s", (_, subtitle, video) => {
		const item = sidecar(subtitle);
		const result = matchSubtitles({ rows: [row(video), item] });
		expect(result.byVersion.size).toBe(0);
		expect(result.unmatched).toEqual([
			expect.objectContaining({ assetId: item.assetId }),
		]);
	});

	it.each([
		["both mirror files present", true],
		["one mirror file missing", false],
	])("leaves two videos of one run unmatched with %s", (_, available) => {
		const { byVersion, unmatched } = matchSubtitles({
			rows: [
				row({ ...inRun, resultIndex: 1 }),
				row({ ...inRun, resultIndex: 2, available }),
				sidecar(inRun),
			],
		});
		expect(byVersion.size).toBe(0);
		expect(unmatched).toHaveLength(1);
	});

	it.each([
		["taskId", [{ taskId: "task-1" }, { taskId: "task-2" }]],
		["resultIndex", [{ resultIndex: 1 }, { resultIndex: 2 }]],
	])("separates two videos of one run by %s", (_, contexts) => {
		const videos = contexts.map((context) => row({ ...inRun, ...context }));
		const subtitles = contexts.map((context) =>
			sidecar({ ...inRun, ...context })
		);
		const { byVersion, unmatched } = matchSubtitles({
			rows: [...subtitles, ...videos],
		});
		expect(unmatched).toEqual([]);
		for (const [index, video] of videos.entries())
			expect(
				byVersion.get(versionKey(video))?.map(({ assetId }) => assetId)
			).toEqual([subtitles[index].assetId]);
	});

	it("counts a repeated video row once and never links images or audio", () => {
		const video = row(inRun);
		const rows = [
			video,
			{ ...video },
			row({ ...inRun, type: "image", file: "images/still.png" }),
			row({ ...inRun, type: "audio", file: "audio/voice.mp3" }),
			sidecar(inRun),
		];
		expect([...matchSubtitles({ rows }).byVersion.keys()]).toEqual([
			versionKey(video),
		]);
		expect(matchSubtitles({ rows: rows.slice(2) }).byVersion.size).toBe(0);
	});

	it.each([
		["subtitles-source", "source", undefined],
		["subtitles-en", "translation", "en"],
		["subtitles-zh", "translation", "zh"],
		["captions", "unknown", undefined],
		["en", "unknown", undefined],
		["subtitles", "unknown", undefined],
		["my-subtitles-en", "unknown", undefined],
		["subtitles-final cut", "unknown", undefined],
	])("reads %s as %s", (stem, role, language) => {
		const item = sidecar({ ...inRun, stem, available: false });
		const { unmatched } = matchSubtitles({ rows: [item] });
		expect(unmatched).toHaveLength(1);
		expect(unmatched[0]).toMatchObject({
			role,
			available: false,
			file: item.file,
			...inRun,
		});
		expect(unmatched[0].language).toBe(language);
	});
});

describe("groupAssets", () => {
	it("orders versions and nodes the same way for shuffled rows", () => {
		const early = "2026-01-01T00:00:00.000Z";
		const late = "2026-01-02T00:00:00.000Z";
		const node = { nodeId: "a", nodeLabel: "zoo" };
		const rows = [
			row({ ...node, assetId: uuid(9), resultIndex: 1, createdAt: early }),
			row({ ...node, assetId: uuid(1), resultIndex: 1, createdAt: late }),
			row({ ...node, assetId: uuid(8), resultIndex: 2, createdAt: early }),
			row({ ...node, assetId: uuid(2), createdAt: early }),
			row({ ...node, assetId: uuid(3), createdAt: early }),
			row({ ...node, assetId: uuid(0), createdAt: late }),
			row({ nodeId: "b", nodeLabel: "zoo", assetId: uuid(20) }),
			// A locale-aware sort would put this label before "zoo".
			row({ nodeId: "0", nodeLabel: "école", assetId: uuid(21) }),
			row({ assetId: uuid(31) }),
			row({ assetId: uuid(30) }),
			sidecar({ assetId: uuid(41), stem: "subtitles-fr" }),
			sidecar({ assetId: uuid(40), stem: "subtitles-en" }),
		];
		const expected = group({ rows });
		expect(expected.nodes.map(({ nodeId }) => nodeId)).toEqual(["a", "b", "0"]);
		expect(expected.nodes[0].versions.map(({ assetId }) => assetId)).toEqual(
			[9, 1, 8, 2, 3, 0].map(uuid)
		);
		expect(expected.ungrouped.map(({ assetId }) => assetId)).toEqual(
			[30, 31].map(uuid)
		);
		expect(group({ rows: [...rows].reverse() })).toEqual(expected);
		for (let shift = 1; shift < rows.length; shift++)
			expect(
				group({ rows: [...rows.slice(shift), ...rows.slice(0, shift)] })
			).toEqual(expected);
	});

	it("keeps uploads and unimported media, and lists only playable versions", () => {
		const upload = row({
			nodeId: "a",
			category: "upload",
			type: "image",
			file: "originals/photo.png",
		});
		const { nodes } = group({
			rows: [
				upload,
				row({ nodeId: "a", type: "document", file: "originals/notes.pdf" }),
				sidecar({ nodeId: "a" }),
			],
			media: new Map(),
		});
		expect(nodes).toHaveLength(1);
		expect(nodes[0].versions).toEqual([
			expect.objectContaining({
				assetId: upload.assetId,
				category: "upload",
				mediaId: null,
				selected: false,
			}),
		]);
	});

	it("merges equal duplicates and leaves out conflicting ones", () => {
		const context = { nodeId: "a", runId: "run-1" };
		const good = row({ nodeId: "a", body: "good" });
		const first = row({ ...context, body: "first" });
		const second = { ...first, sha256: digest("other") };
		const orphan = sidecar(context);
		const result = group({
			rows: [good, first, { ...good }, second, orphan],
			preferences: new Map([
				["a", { assetId: first.assetId, sha256: first.sha256 }],
			]),
		});
		expect(result.nodes[0].versions.map(({ assetId }) => assetId)).toEqual([
			good.assetId,
		]);
		expect(result.nodes[0].selection).toEqual({
			state: "unavailable",
			assetId: first.assetId,
		});
		expect(result.unmatchedSubtitles.map(({ assetId }) => assetId)).toEqual([
			orphan.assetId,
		]);
	});

	it("allows one asset ID on two nodes, with a separate choice for each", () => {
		const shared = row({ nodeId: "a" });
		const { nodes } = group({
			rows: [shared, { ...shared, nodeId: "b" }],
			preferences: new Map([
				["b", { assetId: shared.assetId, sha256: shared.sha256 }],
			]),
		});
		expect(nodes.map(({ selection }) => selection.state)).toEqual([
			"none",
			"selected",
		]);
		expect(nodes.map(({ versions }) => versions[0].selected)).toEqual([
			false,
			true,
		]);
	});

	it("never replaces a stale, removed or unimported choice", () => {
		const chosen = row({ nodeId: "a", resultIndex: 1 });
		const other = row({ nodeId: "a", resultIndex: 2 });
		const elsewhere = row({ nodeId: "b" });
		const rows = [chosen, other, elsewhere];
		const { assetId, sha256 } = chosen;
		const cases = [
			{ preference: { assetId, sha256 }, state: "selected" },
			{
				preference: { assetId, sha256: digest("replaced") },
				state: "unavailable",
			},
			{ preference: { assetId: uuid(1), sha256 }, state: "unavailable" },
			{
				preference: {
					assetId: elsewhere.assetId,
					sha256: elsewhere.sha256,
				},
				state: "unavailable",
			},
			{
				preference: { assetId, sha256 },
				media: imported([other]),
				state: "unavailable",
			},
		];
		for (const { preference, media, state } of cases) {
			const { nodes } = group({
				rows,
				media,
				preferences: new Map([["a", preference]]),
			});
			expect(nodes[0].selection).toEqual({
				state,
				assetId: preference.assetId,
			});
			expect(nodes[0].versions.map(({ selected }) => selected)).toEqual([
				state === "selected",
				false,
			]);
			expect(nodes[1].selection).toEqual({ state: "none" });
		}
	});

	it("still reports a choice whose node left the canvas", () => {
		const { assetId, sha256 } = row();
		const preferences = new Map([["gone", { assetId, sha256 }]]);
		const stale = {
			nodeId: "gone",
			label: undefined,
			selection: { state: "unavailable", assetId },
			versions: [],
		};
		const rows = [row({ nodeId: "a" })];
		expect(group({ rows, preferences }).nodes).toContainEqual(stale);
		expect(group({ rows, preferences, nodeId: "gone" }).nodes).toEqual([stale]);
		expect(group({ rows, preferences, nodeId: "a" }).nodes).toHaveLength(1);
	});

	it("filters to one node without changing how its subtitles match", () => {
		const context = { nodeId: "a", runId: "run-1" };
		const video = row(context);
		const matched = sidecar(context);
		const unmatched = sidecar({ nodeId: "a", runId: "run-2" });
		const rows = [
			video,
			matched,
			unmatched,
			row({ nodeId: "b", runId: "run-1" }),
			sidecar({ nodeId: "b", runId: "run-3" }),
			row(),
		];
		const result = group({ rows, nodeId: "a" });
		expect(result.nodes.map(({ nodeId }) => nodeId)).toEqual(["a"]);
		expect(
			result.nodes[0].versions[0].subtitles.map(({ assetId }) => assetId)
		).toEqual([matched.assetId]);
		expect(result.unmatchedSubtitles.map(({ assetId }) => assetId)).toEqual([
			unmatched.assetId,
		]);
		expect(result.ungrouped).toEqual([]);
		expect(group({ rows, nodeId: "missing" }).nodes).toEqual([]);
	});

	it("limits a response to 2000 versions and lets a node filter reach the rest", () => {
		const large = Array.from({ length: 2000 }, () =>
			row({ nodeId: "a", nodeLabel: "a" })
		);
		const last = row({ nodeId: "b", nodeLabel: "b" });
		expect(group({ rows: large }).truncated).toBe(false);

		const rows = [last, ...large];
		const all = group({ rows });
		const count = all.nodes.reduce(
			(total, { versions }) => total + versions.length,
			all.ungrouped.length
		);
		expect(count).toBe(2000);
		expect(all.truncated).toBe(true);

		const filtered = group({ rows, nodeId: "b" });
		expect(filtered.truncated).toBe(false);
		expect(filtered.nodes[0].versions[0].assetId).toBe(last.assetId);
	});
});
