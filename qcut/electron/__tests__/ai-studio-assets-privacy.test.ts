import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStudioAssets } from "../ai-studio/asset-library";
import type { AssetRow } from "../ai-studio/asset-manifest";
import { createMediaResolver } from "../ai-studio/asset-media";
import { hasLocation, isSafeId } from "../ai-studio/asset-text";
import { createMediaId } from "../claude/handlers/claude-media-names";

const { reads } = vi.hoisted(() => ({ reads: [] as string[] }));
vi.mock("electron", () => ({ app: {} }));
vi.mock("node:fs", async (original) => {
	const fs = await original<typeof import("node:fs")>();
	const createReadStream: typeof fs.createReadStream = (path, options) => {
		reads.push(String(path));
		return fs.createReadStream(path, options);
	};
	return { ...fs, createReadStream, default: { ...fs, createReadStream } };
});

const projectId = "local-1";
const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const SIGNED = "https://example.invalid/file?token=QA_SIGNED_FIELD";
const PATH = "/Users/example/private/PATH_FAKE.png";
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	reads.length = 0;
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

const digest = (body: string) =>
	createHash("sha256").update(body).digest("hex");
const uuid = (value: number) =>
	`00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;

function source({
	id,
	body = `body-${id}`,
	...fields
}: {
	id: number;
	body?: string;
	[field: string]: unknown;
}) {
	return {
		assetId: uuid(id),
		file: `videos/clip-${id}.mp4`,
		type: "video",
		category: "generated",
		nodeId: "node-a",
		runId: "run-1",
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
		...fields,
	});

async function setup({ files, title }: { files: unknown[]; title?: string }) {
	const base = await mkdtemp(join(tmpdir(), "qcut-assets-privacy-"));
	cleanups.push(() => rm(base, { recursive: true, force: true }));
	const root = join(base, "Projects");
	const directory = join(root, projectId, "ai-studio", cloudProjectId);
	const media = join(root, projectId, "media");
	await mkdir(directory, { recursive: true });
	await mkdir(media);
	await writeFile(
		join(directory, "manifest.json"),
		JSON.stringify({
			format: "wzrd.project-sync",
			version: 2,
			projectId: cloudProjectId,
			title,
			files,
		})
	);
	const assets = createStudioAssets({
		root: () => root,
		settings: join(base, "settings"),
		binding: () => cloudProjectId,
		library: async () =>
			(await readdir(media)).map((name) => ({
				id: createMediaId({ fileName: name }),
				path: join(media, name),
			})),
	});
	return {
		media,
		list: (nodeId?: string) => assets({ action: "list", projectId, nodeId }),
	};
}

describe("locations in media filenames", () => {
	it.each([
		["a query", "clip&token=QA_SIGNED_FIELD", false],
		["an encoded URL", "https%3A%2F%2Fexample.invalid%2Fa", false],
		["plain text", "Shot 1", true],
	])("handles %s without losing the media ID", async (_, stem, shown) => {
		const row = source({ id: 1 });
		const { list, media } = await setup({ files: [row] });
		const name = `${stem}-${row.sha256.slice(0, 12)}.mp4`;
		await writeFile(join(media, name), "body-1");
		const { nodes, ungrouped } = await list();
		const [version] = [...nodes.flatMap((node) => node.versions), ...ungrouped];
		expect(version.mediaId).toBe(createMediaId({ fileName: name }));
		expect(version.mediaName).toBe(shown ? name : undefined);
	});
});

describe("locations in Studio metadata", () => {
	it.each([
		SIGNED,
		PATH,
		"see https://example.invalid/a",
		"https\u200b://example.invalid/a",
		"ｈｔｔｐｓ：／／example.invalid/a",
		"https%3A%2F%2Fexample.invalid%2Fa",
		"//example.invalid/a",
		"example.invalid/file",
		"file?token=secret",
		"file:/Users/example/a.png",
		"data:image/png;base64,AAAA",
		"C:\\Users\\example\\a.png",
		"C:/Users/example/a.png",
		"\\\\server\\share",
		"~/private/a.png",
		"../private/a.png",
		"path=/Users/example",
		"Users/example/private/a.png",
	])("recognises %s", (value) => {
		expect(hasLocation(value)).toBe(true);
		expect(isSafeId(value)).toBe(false);
	});

	it.each([
		"Shot 1/2",
		"A/B test",
		"12/29/2026",
		"16:9 v1.2",
		"Who? Me & you",
		"Episode 3: The File",
		"镜头 1/2：海边",
		"shot-1 (2).final.png",
		"100% done",
		"node-data:1",
	])("keeps %s", (value) => {
		expect(hasLocation(value)).toBe(false);
	});

	it("leaves URLs and paths out of the list but keeps subtitle files", async () => {
		const { list } = await setup({
			title: SIGNED,
			files: [
				source({
					id: 1,
					nodeLabel: SIGNED,
					resultLabel: SIGNED,
					originalName: PATH,
				}),
				subtitle(),
				source({ id: 2, nodeId: "node-b", taskId: SIGNED }),
				source({ id: 3, nodeId: "node-c", runId: SIGNED }),
				source({ id: 4, nodeId: SIGNED }),
			],
		});
		const result = await list();
		const text = JSON.stringify(result);
		for (const leak of ["://", "QA_SIGNED", "PATH_FAKE", "/Users"])
			expect(text).not.toContain(leak);
		expect(result.title).toBeUndefined();
		expect(result.nodes.map(({ nodeId }) => nodeId)).toEqual([
			"node-a",
			"node-b",
			"node-c",
		]);
		expect(result.ungrouped.map(({ assetId }) => assetId)).toEqual([uuid(4)]);
		expect(text).toContain("subtitles/subtitles-en.srt");
	});

	it.each([
		["subtitle task", [source({ id: 1 }), subtitle({ taskId: SIGNED })]],
		["subtitle run", [source({ id: 1 }), subtitle({ runId: SIGNED })]],
		[
			"subtitle result",
			[source({ id: 1 }), subtitle({ nodeResultIndex: "2" })],
		],
		["video task", [source({ id: 1, taskId: SIGNED }), subtitle()]],
		[
			"second video's run",
			[source({ id: 1 }), source({ id: 2, runId: SIGNED }), subtitle()],
		],
		[
			"second video's node",
			[source({ id: 1 }), source({ id: 2, nodeId: PATH }), subtitle()],
		],
	])("does not match on a dropped %s ID", async (_, files) => {
		const { list } = await setup({ files });
		const { nodes, ungrouped, unmatchedSubtitles } = await list();
		const versions = [...nodes.flatMap((node) => node.versions), ...ungrouped];
		expect(versions.flatMap(({ subtitles }) => subtitles)).toEqual([]);
		expect(unmatchedSubtitles).toHaveLength(1);
	});

	it("keeps matching in runs that an unusable ID cannot belong to", async () => {
		const { list } = await setup({
			files: [
				source({ id: 1 }),
				subtitle(),
				source({ id: 2, nodeId: "node-b", runId: SIGNED }),
			],
		});
		const { nodes, unmatchedSubtitles } = await list();
		expect(nodes[0].versions[0].subtitles).toHaveLength(1);
		expect(unmatchedSubtitles).toEqual([]);
	});
});

describe("work for one node", () => {
	it("reads only that node's files and keeps shared links", async () => {
		const shared = [
			source({ id: 1, body: "shared", file: "videos/a.mov", nodeId: "other" }),
			source({ id: 2, body: "shared", file: "videos/b.mp4" }),
		];
		const files = [...shared, source({ id: 3, nodeId: "other" })];
		const { media, list } = await setup({ files });
		const nameOf = ({ sha256, ext }: { sha256: string; ext: string }) =>
			`clip-${sha256.slice(0, 12)}${ext}`;
		const sharedName = nameOf({ sha256: shared[0].sha256, ext: ".mov" });
		const otherName = nameOf({ sha256: files[2].sha256, ext: ".mp4" });
		await writeFile(join(media, sharedName), "shared");
		await writeFile(join(media, otherName), "body-3");

		const filtered = await list("node-a");
		expect(filtered.nodes[0].versions[0].mediaId).toBe(
			createMediaId({ fileName: sharedName })
		);
		expect(reads).toEqual([join(media, sharedName)]);

		const all = await list();
		const ids = all.nodes.flatMap(({ versions }) =>
			versions.map(({ mediaId }) => mediaId)
		);
		expect(ids).not.toContain(null);
		expect(new Set(ids).size).toBe(2);
		expect(reads).toEqual([join(media, sharedName), join(media, otherName)]);
	});

	it("reads nothing for an empty set of checksums", async () => {
		const row = source({ id: 1 });
		const { media } = await setup({ files: [] });
		await writeFile(
			join(media, `clip-${row.sha256.slice(0, 12)}.mp4`),
			"body-1"
		);
		const resolved = await createMediaResolver()({
			media,
			rows: [{ ...row, available: true } as AssetRow],
			wanted: new Set(),
			findItem: ({ name }) => createMediaId({ fileName: name }),
		});
		expect(resolved.size).toBe(0);
		expect(reads).toEqual([]);
	});
});
