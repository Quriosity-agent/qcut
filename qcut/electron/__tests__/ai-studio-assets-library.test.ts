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
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStudioAssets } from "../ai-studio/asset-library";
import type { StudioAssetList } from "../ai-studio/contract";
import { createMediaId } from "../claude/handlers/claude-media-names";

vi.mock("electron", () => ({ app: {} }));

const projectId = "local-1";
const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const FIRST = "00000000-0000-4000-8000-000000000001";
const SECOND = "00000000-0000-4000-8000-000000000002";
/** Has the bytes of the first version, on another node. */
const SHARED = "00000000-0000-4000-8000-000000000003";
const PENDING = "00000000-0000-4000-8000-000000000004";
const listAll = { action: "list" as const, projectId };
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

const digest = (body: string) =>
	createHash("sha256").update(body).digest("hex");
const mediaName = (body: string, stem = "clip") =>
	`${stem}-${digest(body).slice(0, 12)}.mp4`;
const mediaIdOf = (name: string) => createMediaId({ fileName: name });

function choose({
	assetId,
	nodeId = "node-1",
}: {
	assetId: string;
	nodeId?: string;
}) {
	return {
		action: "select" as const,
		projectId,
		cloudProjectId,
		nodeId,
		assetId,
	};
}

/** Two versions of node-1 and one of node-2, all in the media library. */
async function setup() {
	const base = await mkdtemp(join(tmpdir(), "qcut-assets-library-"));
	cleanups.push(() => rm(base, { recursive: true, force: true }));
	const root = join(base, "Projects");
	const settings = join(base, "user");
	const media = join(root, projectId, "media");
	const directory = join(root, projectId, "ai-studio", cloudProjectId);
	await mkdir(media, { recursive: true });
	await mkdir(directory, { recursive: true });
	const files = [
		{ assetId: FIRST, nodeId: "node-1", body: "first" },
		{ assetId: SECOND, nodeId: "node-1", body: "second" },
		{ assetId: PENDING, nodeId: "node-1", body: "pending" },
		{ assetId: SHARED, nodeId: "node-2", body: "first" },
	].map(({ body, ...fields }, index) => ({
		...fields,
		file: `videos/${index}.mp4`,
		type: "video",
		nodeResultIndex: index + 1,
		bytes: Buffer.byteLength(body),
		sha256: digest(body),
	}));
	await writeFile(
		join(directory, "manifest.json"),
		JSON.stringify({
			format: "wzrd.project-sync",
			version: 2,
			projectId: cloudProjectId,
			files,
		})
	);
	for (const body of ["first", "second"])
		await writeFile(join(media, mediaName(body)), body);

	/** Names removed in the editor, which leaves their files on disk. */
	const removed = new Set<string>();
	async function readItems(): Promise<unknown> {
		return (await readdir(media))
			.filter((name) => !removed.has(name))
			.map((name) => ({ id: mediaIdOf(name), path: join(media, name) }));
	}
	const library = vi.fn(readItems);
	const assets = createStudioAssets({
		root: () => root,
		settings,
		binding: () => cloudProjectId,
		library,
	});

	/** Holds the next request at its last check, as if its hashing were slow. */
	function holdNext() {
		const reached = Promise.withResolvers<void>();
		const released = Promise.withResolvers<void>();
		library.mockImplementationOnce(readItems);
		library.mockImplementationOnce(async () => {
			reached.resolve();
			await released.promise;
			return readItems();
		});
		return { reached: reached.promise, release: () => released.resolve() };
	}

	return {
		assets,
		holdNext,
		library,
		media,
		removed,
		preferenceFile: join(
			settings,
			"selections",
			`${projectId}.${cloudProjectId}.json`
		),
		expectNothingSaved: () =>
			expect(readdir(settings)).rejects.toThrow("ENOENT"),
	};
}

function mediaIds(list: StudioAssetList) {
	return Object.fromEntries(
		list.nodes
			.flatMap(({ versions }) => versions)
			.map(({ assetId, mediaId }) => [assetId, mediaId])
	);
}

function selections(list: StudioAssetList) {
	return list.nodes.map(({ selection }) => selection);
}

describe("Studio version removed from the media library", () => {
	it("is unavailable and refused although its file is still on disk", async () => {
		const { assets, removed, media, preferenceFile } = await setup();
		const shared = mediaIdOf(mediaName("first"));
		const second = mediaIdOf(mediaName("second"));
		await assets(choose({ assetId: FIRST }));
		const saved = await readFile(preferenceFile, "utf8");
		expect(mediaIds(await assets(listAll))).toEqual({
			[FIRST]: shared,
			[SECOND]: second,
			[PENDING]: null,
			[SHARED]: shared,
		});

		removed.add(mediaName("first"));
		expect(await readdir(media)).toContain(mediaName("first"));
		const list = await assets(listAll);
		// Every link to the shared file ends, the other version stays.
		expect(mediaIds(list)).toEqual({
			[FIRST]: null,
			[SECOND]: second,
			[PENDING]: null,
			[SHARED]: null,
		});
		expect(selections(list)).toEqual([
			{ state: "unavailable", assetId: FIRST },
			{ state: "none" },
		]);
		await expect(assets(choose({ assetId: FIRST }))).rejects.toThrow(
			/not in the media library/i
		);
		expect(await readFile(preferenceFile, "utf8")).toBe(saved);

		removed.clear();
		expect(selections(await assets(listAll))[0]).toEqual({
			state: "selected",
			assetId: FIRST,
		});
	});

	it("uses the item that is left when one of two copies was removed", async () => {
		const { assets, removed, media } = await setup();
		const original = mediaName("first");
		const copy = mediaName("first", "a-copy");
		await writeFile(join(media, copy), "first");
		for (const [gone, left] of [
			[copy, original],
			[original, copy],
		]) {
			removed.clear();
			removed.add(gone);
			const list = await assets(choose({ assetId: FIRST }));
			expect(mediaIds(list)[FIRST]).toBe(mediaIdOf(left));
		}
	});

	it("returns the editor's own ID for an item found by its path", async () => {
		const { assets, library, media } = await setup();
		library.mockResolvedValue([
			{ id: "editor-item", path: join(media, mediaName("first")) },
		]);
		const list = await assets(choose({ assetId: FIRST }));
		expect(mediaIds(list)).toEqual({
			[FIRST]: "editor-item",
			[SECOND]: null,
			[PENDING]: null,
		});
	});

	it.each([
		["was relinked to another file", "/elsewhere/other.mp4"],
		["has no path", undefined],
	])("is refused when its item %s", async (_, path) => {
		const { assets, library, preferenceFile } = await setup();
		await assets(choose({ assetId: FIRST }));
		const saved = await readFile(preferenceFile, "utf8");
		// Relinking keeps the ID that sync gave the item.
		library.mockResolvedValue([{ id: mediaIdOf(mediaName("first")), path }]);
		const list = await assets(listAll);
		expect(mediaIds(list)[FIRST]).toBeNull();
		expect(selections(list)[0]).toEqual({
			state: "unavailable",
			assetId: FIRST,
		});
		await expect(assets(choose({ assetId: FIRST }))).rejects.toThrow(
			/not in the media library/i
		);
		expect(await readFile(preferenceFile, "utf8")).toBe(saved);
	});

	it("is found in any registered copy that still has its bytes", async () => {
		const { assets, media } = await setup();
		const names = [mediaName("first"), mediaName("first", "a-copy")];
		// Folder order differs between systems, so each copy is the bad one once.
		for (const [bad, good] of [names, [...names].reverse()]) {
			await writeFile(join(media, good), "first");
			await writeFile(join(media, bad), "wrong");
			const list = await assets(choose({ assetId: FIRST }));
			expect(mediaIds(list)[FIRST]).toBe(mediaIdOf(good));
		}
	});

	it("is refused when its file changes during the last check", async () => {
		const { assets, holdNext, media, expectNothingSaved } = await setup();
		const { reached, release } = holdNext();
		const choice = assets(choose({ assetId: FIRST }));
		await reached;
		await writeFile(join(media, mediaName("first")), "wrong");
		release();
		await expect(choice).rejects.toThrow(/file changed/i);
		await expectNothingSaved();
	});

	it("is refused when it is removed while the files are checked", async () => {
		const { assets, removed, holdNext, expectNothingSaved } = await setup();
		const { reached, release } = holdNext();
		const choice = assets(choose({ assetId: FIRST }));
		await reached;
		removed.add(mediaName("first"));
		release();
		await expect(choice).rejects.toThrow(/not in the media library/i);
		await expectNothingSaved();
	});

	it.each([
		["does not answer", () => Promise.reject(new Error("/private timeout"))],
		["answers with something else", () => Promise.resolve([{ id: 1 }])],
	])("lists and saves nothing when the editor %s", async (_, answer) => {
		const { assets, library, expectNothingSaved } = await setup();
		library.mockImplementation(answer);
		for (const request of [listAll, choose({ assetId: FIRST })]) {
			const error: unknown = await assets(request).catch((reason) => reason);
			expect(String(error)).toMatch(/cannot check the media library/i);
			expect(String(error)).not.toContain("/private");
		}
		await expectNothingSaved();
	});
});

describe("Studio choice that finishes late", () => {
	it("does not replace a newer choice for the same node", async () => {
		const { assets, holdNext } = await setup();
		const { reached, release } = holdNext();
		const older = assets(choose({ assetId: FIRST }));
		await reached;
		await assets(choose({ assetId: SECOND }));
		release();
		await expect(older).rejects.toThrow(/newer choice/i);
		expect(selections(await assets(listAll))[0]).toEqual({
			state: "selected",
			assetId: SECOND,
		});
		// Only the outdated request is refused, not the version.
		const again = await assets(choose({ assetId: FIRST }));
		expect(selections(again)).toEqual([{ state: "selected", assetId: FIRST }]);
	});

	it("is kept when the newer choice failed or was for another node", async () => {
		const { assets, holdNext } = await setup();
		const { reached, release } = holdNext();
		const older = assets(choose({ assetId: FIRST }));
		await reached;
		await expect(assets(choose({ assetId: PENDING }))).rejects.toThrow();
		await assets(choose({ assetId: SHARED, nodeId: "node-2" }));
		release();
		await older;
		expect(selections(await assets(listAll))).toEqual([
			{ state: "selected", assetId: FIRST },
			{ state: "selected", assetId: SHARED },
		]);
	});

	it("is not saved after its caller stopped waiting", async () => {
		const { assets, holdNext, expectNothingSaved } = await setup();
		const { reached, release } = holdNext();
		const choice = assets(choose({ assetId: FIRST }));
		await reached;
		const now = performance.now();
		const clock = vi.spyOn(performance, "now").mockReturnValue(now + 115_000);
		try {
			release();
			await expect(choice).rejects.toThrow(/took too long/i);
		} finally {
			clock.mockRestore();
		}
		await expectNothingSaved();
	});
});
