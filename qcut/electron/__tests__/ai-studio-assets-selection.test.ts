import { createHash, randomUUID } from "node:crypto";
import {
	copyFile,
	lstat,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStudioAssets } from "../ai-studio/asset-library";
import { readPreferences } from "../ai-studio/asset-preferences";
import { parseAssetsRequest } from "../ai-studio/asset-request";
import type { StudioAssetList } from "../ai-studio/contract";
import { createMediaId } from "../claude/handlers/claude-media-names";

vi.mock("electron", () => ({ app: {} }));

const projectId = "local-1";
const otherProjectId = "local-2";
const cloudProjectId = "05e66931-f86a-44ab-bf61-4396dc518033";
const otherCloudProjectId = "7a1c2f50-3b64-4e0d-9d21-6f0f5b8c1e42";
const isWindows = process.platform === "win32";
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	await Promise.all(cleanups.splice(0).map((clean) => clean()));
});

interface Row {
	file: string;
	body: string;
	type: string;
	nodeId?: string;
	runId?: string;
	nodeResultIndex?: number;
	assetId: string;
}

function row({
	file,
	...fields
}: Partial<Omit<Row, "file">> & { file: string }): Row {
	return {
		file,
		body: file,
		type: "video",
		assetId: randomUUID(),
		...fields,
	};
}

function checksum({ body }: { body: string }) {
	return createHash("sha256").update(body).digest("hex");
}

/** The name that a sync gives the library copy of a mirror file. */
function mediaName({ body, file }: Pick<Row, "body" | "file">) {
	return `clip-${checksum({ body }).slice(0, 12)}${extname(file)}`;
}

/** Every path below a folder with its content, or null if it does not exist. */
async function snapshot({ folder }: { folder: string }) {
	let names: string[];
	try {
		names = await readdir(folder, { recursive: true });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		return null;
	}
	return Promise.all(
		names.sort().map(async (name) => {
			const path = join(folder, name);
			const info = await lstat(path);
			if (!info.isFile()) return { name };
			const content = await readFile(path, "utf8");
			return { name, content, mtimeMs: info.mtimeMs, mode: info.mode };
		})
	);
}

function findNode({ list, nodeId }: { list: StudioAssetList; nodeId: string }) {
	const node = list.nodes.find((item) => item.nodeId === nodeId);
	if (!node) throw new Error(`Missing node ${nodeId}`);
	return node;
}

function selectedIds({ list }: { list: StudioAssetList }) {
	return list.nodes
		.flatMap(({ versions }) => versions)
		.filter(({ selected }) => selected)
		.map(({ assetId }) => assetId);
}

async function setup() {
	const base = await mkdtemp(join(tmpdir(), "qcut-assets-test-"));
	cleanups.push(() => rm(base, { recursive: true, force: true }));
	const root = join(base, "Projects");
	const settings = join(base, "user");
	const first = row({
		file: "videos/first.mp4",
		nodeId: "node-1",
		runId: "run-1",
		nodeResultIndex: 1,
	});
	const second = row({
		file: "videos/second.mp4",
		nodeId: "node-1",
		runId: "run-1",
		nodeResultIndex: 2,
	});
	const pending = row({
		file: "videos/pending.mp4",
		nodeId: "node-1",
		runId: "run-2",
		nodeResultIndex: 1,
	});
	const subtitle = row({
		file: "subtitles/subtitles-en.srt",
		type: "subtitle",
		nodeId: "node-1",
		runId: "run-2",
	});
	const other = row({
		file: "images/other.png",
		type: "image",
		nodeId: "node-2",
	});
	const imported = [first, second, other];
	const files = [...imported, pending, subtitle];

	// Undefined is an open project without a canvas, no entry a closed one.
	const bindings = new Map<string, string | undefined>([
		[projectId, cloudProjectId],
	]);
	const binding = vi.fn((input: { projectId: string }) => {
		if (!bindings.has(input.projectId))
			throw new Error("Open the requested local QCut project first");
		return bindings.get(input.projectId);
	});

	async function writeMirror({
		rows = files,
		local = projectId,
		cloud = cloudProjectId,
	}: {
		rows?: Row[];
		local?: string;
		cloud?: string;
	} = {}) {
		const directory = join(root, local, "ai-studio", cloud);
		await Promise.all(
			rows.map(async ({ file, body }) => {
				const path = join(directory, file);
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, body);
			})
		);
		const manifest = {
			format: "wzrd.project-sync",
			version: 2,
			projectId: cloud,
			revision: 1,
			files: rows.map(({ body, ...fields }) => ({
				...fields,
				bytes: Buffer.byteLength(body),
				sha256: checksum({ body }),
				category: "generated",
			})),
		};
		await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
	}

	async function importMedia({
		rows = imported,
		local = projectId,
	}: {
		rows?: Row[];
		local?: string;
	} = {}) {
		const media = join(root, local, "media");
		await mkdir(media, { recursive: true });
		await Promise.all(
			rows.map((item) => writeFile(join(media, mediaName(item)), item.body))
		);
	}

	await writeMirror();
	await importMedia();

	/** Every file on disk still has its library item. */
	const library = async (input: { projectId: string }) => {
		const media = join(root, input.projectId, "media");
		return (await readdir(media)).map((name) => ({
			id: createMediaId({ fileName: name }),
			path: join(media, name),
		}));
	};
	const restart = () =>
		createStudioAssets({ root: () => root, settings, binding, library });
	const preferenceFile = ({
		local = projectId,
		cloud = cloudProjectId,
	}: {
		local?: string;
		cloud?: string;
	} = {}) => join(settings, "selections", `${local}.${cloud}.json`);

	return {
		base,
		root,
		settings,
		media: join(root, projectId, "media"),
		first,
		second,
		pending,
		subtitle,
		other,
		files,
		bindings,
		binding,
		writeMirror,
		importMedia,
		restart,
		preferenceFile,
	};
}

function choose({
	version,
	nodeId = "node-1",
	local = projectId,
	cloud = cloudProjectId,
}: {
	version: Row;
	nodeId?: string;
	local?: string;
	cloud?: string;
}) {
	return {
		action: "select" as const,
		projectId: local,
		cloudProjectId: cloud,
		nodeId,
		assetId: version.assetId,
	};
}

const listAll = { action: "list" as const, projectId };

describe("Studio assets request", () => {
	const assetId = "0b9f7a52-6f0e-4d4c-8c35-0c7c1d1f2a90";
	const select = {
		action: "select",
		projectId,
		cloudProjectId,
		nodeId: "node-1",
		assetId,
	};

	it.each([
		["a project", { action: "list", projectId }],
		["a node", { action: "list", projectId, nodeId: "node-1" }],
		["a canvas", { action: "list", projectId, cloudProjectId }],
		["a version choice", select],
		["the longest node ID", { ...select, nodeId: "n".repeat(200) }],
		["a node ID named like a prototype", { ...select, nodeId: "__proto__" }],
	])("accepts %s", (_, request) => {
		expect(parseAssetsRequest(request)).toEqual(request);
	});

	it("lowercases UUIDs, keeps node ID case and drops unknown keys", () => {
		expect(
			parseAssetsRequest({
				...select,
				cloudProjectId: cloudProjectId.toUpperCase(),
				assetId: assetId.toUpperCase(),
				nodeId: "Node-A",
				root: "/private",
				sha256: "0".repeat(64),
			})
		).toEqual({ ...select, nodeId: "Node-A" });
	});

	it.each([
		["nothing", undefined, "action"],
		["null", null, "action"],
		["text", "list", "action"],
		["an unknown action", { ...select, action: "delete" }, "action"],
		["an inherited action", { ...select, action: "toString" }, "action"],
		["no project", { action: "list" }, "--project-id"],
		["a project path", { ...select, projectId: "../other" }, "--project-id"],
		[
			"a list with a bad canvas",
			{ action: "list", projectId, cloudProjectId: "--other" },
			"--cloud-project-id",
		],
		[
			"a choice without a canvas",
			{ ...select, cloudProjectId: undefined },
			"--cloud-project-id",
		],
		["a choice without a node", { ...select, nodeId: undefined }, "--node"],
		["an empty node ID", { ...select, nodeId: "" }, "--node"],
		["a blank node ID", { ...select, nodeId: "  " }, "--node"],
		["a flag as node ID", { ...select, nodeId: "--json" }, "--node"],
		["a control character", { ...select, nodeId: "a\nb" }, "--node"],
		["a long node ID", { ...select, nodeId: "n".repeat(201) }, "--node"],
		["a numeric node ID", { ...select, nodeId: 1 }, "--node"],
		[
			"a list with a bad node ID",
			{ action: "list", projectId, nodeId: "" },
			"--node",
		],
		[
			"a choice without an asset",
			{ ...select, assetId: undefined },
			"--asset-id",
		],
		[
			"a path as asset ID",
			{ ...select, assetId: "videos/a.mp4" },
			"--asset-id",
		],
	])("rejects %s", (_, request, hint) => {
		expect(() => parseAssetsRequest(request)).toThrow(hint);
	});
});

describe("Studio version choice", () => {
	it("resolves the same version after a restart", async () => {
		const { restart, second } = await setup();
		const saved = await restart()(choose({ version: second }));
		expect(saved.nodes.map(({ nodeId }) => nodeId)).toEqual(["node-1"]);
		expect(selectedIds({ list: saved })).toEqual([second.assetId]);

		const list = await restart()(listAll);
		expect(list).toMatchObject({ projectId, cloudProjectId, synced: true });
		expect(selectedIds({ list })).toEqual([second.assetId]);
		const node = findNode({ list, nodeId: "node-1" });
		expect(node.selection).toEqual({
			state: "selected",
			assetId: second.assetId,
		});
		expect(node.versions.find(({ selected }) => selected)).toMatchObject({
			mediaId: createMediaId({ fileName: mediaName(second) }),
			resultIndex: 2,
		});
		expect(findNode({ list, nodeId: "node-2" }).selection).toEqual({
			state: "none",
		});
	});

	it("replaces the earlier choice of the same node", async () => {
		const { restart, first, second } = await setup();
		const assets = restart();
		await assets(choose({ version: first }));
		await assets(choose({ version: second }));
		expect(selectedIds({ list: await restart()(listAll) })).toEqual([
			second.assetId,
		]);
	});

	it("keeps choices apart per local and per cloud project", async () => {
		const { restart, bindings, writeMirror, importMedia, first, second } =
			await setup();
		await writeMirror({ cloud: otherCloudProjectId });
		await writeMirror({ local: otherProjectId });
		await importMedia({ local: otherProjectId });
		bindings.set(otherProjectId, cloudProjectId);
		const assets = restart();
		await assets(choose({ version: first }));

		const otherLocal = { action: "list" as const, projectId: otherProjectId };
		expect(selectedIds({ list: await assets(otherLocal) })).toEqual([]);
		await assets(choose({ version: second, local: otherProjectId }));

		bindings.set(projectId, otherCloudProjectId);
		expect(selectedIds({ list: await assets(listAll) })).toEqual([]);
		await assets(choose({ version: second, cloud: otherCloudProjectId }));

		bindings.set(projectId, cloudProjectId);
		expect(selectedIds({ list: await assets(listAll) })).toEqual([
			first.assetId,
		]);
		expect(selectedIds({ list: await assets(otherLocal) })).toEqual([
			second.assetId,
		]);
	});

	it("writes one settings file and nothing in the project or mirror", async () => {
		const { restart, root, settings, first, preferenceFile } = await setup();
		const before = await snapshot({ folder: root });
		await restart()(listAll);
		expect(await snapshot({ folder: settings })).toBeNull();
		await restart()(choose({ version: first }));
		expect(await snapshot({ folder: root })).toEqual(before);
		expect(await readdir(settings)).toEqual(["selections"]);
		expect(
			(await readdir(join(settings, "selections"))).map((name) =>
				join(settings, "selections", name)
			)
		).toEqual([preferenceFile()]);
	});

	it.skipIf(isWindows)("keeps the settings file private", async () => {
		const { restart, first, second, preferenceFile } = await setup();
		const assets = restart();
		for (const version of [first, second]) {
			await assets(choose({ version }));
			expect((await stat(preferenceFile())).mode & 0o777).toBe(0o600);
		}
	});

	it("saves simultaneous choices for different nodes", async () => {
		const { restart, first, other } = await setup();
		const assets = restart();
		await Promise.all([
			assets(choose({ version: first })),
			assets(choose({ version: other, nodeId: "node-2" })),
		]);
		expect(selectedIds({ list: await restart()(listAll) }).sort()).toEqual(
			[first.assetId, other.assetId].sort()
		);
	});

	it("treats node IDs named like object members as plain text", async () => {
		const { restart, writeMirror, importMedia } = await setup();
		const nodeIds = ["__proto__", "constructor", "toString"];
		const rows = nodeIds.map((nodeId, index) =>
			row({ file: `videos/member-${index}.mp4`, nodeId })
		);
		await writeMirror({ rows });
		await importMedia({ rows });
		const before = await restart()(listAll);
		expect(before.nodes.map(({ nodeId }) => nodeId).sort()).toEqual(
			[...nodeIds].sort()
		);
		for (const { selection } of before.nodes)
			expect(selection).toEqual({ state: "none" });

		await restart()(choose({ version: rows[0], nodeId: "__proto__" }));
		const list = await restart()(listAll);
		expect(findNode({ list, nodeId: "__proto__" }).selection).toEqual({
			state: "selected",
			assetId: rows[0].assetId,
		});
		expect(selectedIds({ list })).toEqual([rows[0].assetId]);
	});
});

describe("Studio version choice that went stale", () => {
	async function chooseFirst() {
		const context = await setup();
		const assets = context.restart();
		await assets(choose({ version: context.first }));
		const saved = await readFile(context.preferenceFile(), "utf8");

		async function expectState(state: "selected" | "unavailable") {
			// The running instance has cached digests, a restarted one has none.
			for (const read of [assets, context.restart()]) {
				const list = await read(listAll);
				expect(findNode({ list, nodeId: "node-1" }).selection).toEqual({
					state,
					assetId: context.first.assetId,
				});
				expect(selectedIds({ list })).toEqual(
					state === "selected" ? [context.first.assetId] : []
				);
			}
			expect(await readFile(context.preferenceFile(), "utf8")).toBe(saved);
		}

		await expectState("selected");
		return { ...context, expectState };
	}

	it("is unavailable while its asset is missing from the canvas", async () => {
		const { files, first, writeMirror, expectState } = await chooseFirst();
		await writeMirror({ rows: files.filter((item) => item !== first) });
		await expectState("unavailable");
		await writeMirror();
		await expectState("selected");
	});

	it("is unavailable when the asset ID now has other bytes", async () => {
		const { files, first, writeMirror, importMedia, expectState } =
			await chooseFirst();
		const changed = { ...first, body: "different bytes" };
		await importMedia({ rows: [changed] });
		await writeMirror({
			rows: files.map((item) => (item === first ? changed : item)),
		});
		await expectState("unavailable");
		await writeMirror();
		await expectState("selected");
	});

	it("is unavailable until its deleted library file is restored", async () => {
		const { first, media, restart, importMedia, expectState } =
			await chooseFirst();
		await rm(join(media, mediaName(first)));
		await expectState("unavailable");
		const { versions } = findNode({
			list: await restart()(listAll),
			nodeId: "node-1",
		});
		expect(
			versions.find(({ assetId }) => assetId === first.assetId)?.mediaId
		).toBeNull();
		await importMedia({ rows: [first] });
		await expectState("selected");
	});

	it("is unavailable when its library file was edited in place", async () => {
		const { first, media, expectState } = await chooseFirst();
		const edited = "x".repeat(first.body.length);
		await writeFile(join(media, mediaName(first)), edited);
		await expectState("unavailable");
	});
});

describe("Studio version choice that is refused", () => {
	async function chooseFirst() {
		const context = await setup();
		const assets = context.restart();
		await assets(choose({ version: context.first }));
		const before = await snapshot({ folder: context.settings });

		async function expectRefused({
			request,
			message,
		}: {
			request: ReturnType<typeof choose>;
			message: RegExp;
		}) {
			const error: unknown = await assets(request).then(
				() => undefined,
				(reason) => reason
			);
			expect(error).toBeInstanceOf(Error);
			expect((error as Error).message).toMatch(message);
			expect((error as Error).message).not.toContain(context.base);
			expect(await snapshot({ folder: context.settings })).toEqual(before);
		}

		return { ...context, assets, expectRefused };
	}

	it("rejects versions that the node cannot use", async () => {
		const { expectRefused, first, other, pending, subtitle } =
			await chooseFirst();
		await expectRefused({
			request: choose({ version: first, nodeId: "node-9" }),
			message: /unknown node/i,
		});
		await expectRefused({
			request: choose({ version: row({ file: "videos/unknown.mp4" }) }),
			message: /unknown version/i,
		});
		await expectRefused({
			request: choose({ version: other }),
			message: /unknown version/i,
		});
		await expectRefused({
			request: choose({ version: subtitle }),
			message: /unknown version/i,
		});
		await expectRefused({
			request: choose({ version: pending }),
			message: /not in the media library/i,
		});
	});

	it("rejects another canvas, an unbound project and a closed project", async () => {
		const { expectRefused, assets, bindings, second } = await chooseFirst();
		await expectRefused({
			request: choose({ version: second, cloud: otherCloudProjectId }),
			message: /mismatch/i,
		});
		await expect(
			assets({ ...listAll, cloudProjectId: otherCloudProjectId })
		).rejects.toThrow(/mismatch/i);
		bindings.set(projectId, undefined);
		await expectRefused({
			request: choose({ version: second }),
			message: /bind/i,
		});
		bindings.delete(projectId);
		await expectRefused({
			request: choose({ version: second }),
			message: /open/i,
		});
	});

	it("rejects a canvas that has no local manifest", async () => {
		const { expectRefused, assets, bindings, second } = await chooseFirst();
		bindings.set(projectId, otherCloudProjectId);
		await expectRefused({
			request: choose({ version: second, cloud: otherCloudProjectId }),
			message: /not synced/i,
		});
		expect(await assets(listAll)).toMatchObject({ synced: false, nodes: [] });
	});

	it.each([
		["is bound to another canvas", () => otherCloudProjectId],
		["is unbound", () => undefined],
		[
			"is closed",
			() => {
				throw new Error("Open the requested local QCut project first");
			},
		],
	])("rejects when the project %s during the work", async (_, changed) => {
		const { assets, binding, settings, first, second } = await chooseFirst();
		binding.mockClear();
		await assets(choose({ version: first }));
		const checks = binding.mock.calls.length;
		expect(checks).toBeGreaterThan(1);
		const before = await snapshot({ folder: settings });

		// Change the binding right before each later check, up to the write.
		for (let unchanged = 1; unchanged < checks; unchanged++) {
			for (let call = 0; call < unchanged; call++)
				binding.mockImplementationOnce(() => cloudProjectId);
			binding.mockImplementationOnce(changed);
			await expect(assets(choose({ version: second }))).rejects.toThrow(
				/changed/i
			);
			expect(await snapshot({ folder: settings })).toEqual(before);
		}
		expect(selectedIds({ list: await assets(listAll) })).toEqual([
			first.assetId,
		]);
	});
});

describe("Studio choice file that cannot be trusted", () => {
	it.each([
		["broken JSON", "{"],
		["null", "null"],
		["an array", "[]"],
		["an object without its project", '{"selections":[]}'],
		["no records", JSON.stringify({ projectId, cloudProjectId })],
		[
			"records keyed by node",
			JSON.stringify({ projectId, cloudProjectId, selections: {} }),
		],
	])("ignores %s and can save again", async (_, text) => {
		const { restart, settings, first, preferenceFile } = await setup();
		await mkdir(join(settings, "selections"), { recursive: true });
		await writeFile(preferenceFile(), text);
		const list = await restart()(listAll);
		expect(findNode({ list, nodeId: "node-1" }).selection).toEqual({
			state: "none",
		});
		await restart()(choose({ version: first }));
		expect(selectedIds({ list: await restart()(listAll) })).toEqual([
			first.assetId,
		]);
	});

	it("ignores a file that belongs to another project", async () => {
		const { restart, bindings, writeMirror, importMedia, ...context } =
			await setup();
		await writeMirror({ local: otherProjectId });
		await importMedia({ local: otherProjectId });
		bindings.set(otherProjectId, cloudProjectId);
		await restart()(choose({ version: context.first, local: otherProjectId }));
		await copyFile(
			context.preferenceFile({ local: otherProjectId }),
			context.preferenceFile()
		);
		expect(selectedIds({ list: await restart()(listAll) })).toEqual([]);
	});

	it("drops malformed records and keeps the valid ones", async () => {
		const { restart, settings, first, preferenceFile } = await setup();
		await restart()(choose({ version: first }));
		const saved = JSON.parse(await readFile(preferenceFile(), "utf8"));
		const [valid] = saved.selections;
		saved.selections = [
			null,
			"node-2",
			{ ...valid, nodeId: "" },
			{ ...valid, nodeId: "--flag" },
			{ ...valid, nodeId: "bad-asset", assetId: "../file" },
			{ ...valid, nodeId: "bad-checksum", sha256: "abc" },
			valid,
		];
		await writeFile(preferenceFile(), JSON.stringify(saved));
		expect([
			...readPreferences({ settings, projectId, cloudProjectId }),
		]).toEqual([
			[
				"node-1",
				{ assetId: first.assetId, sha256: checksum({ body: first.body }) },
			],
		]);
	});

	it.skipIf(isWindows)("refuses a linked file", async () => {
		const { base, restart, first, second, preferenceFile } = await setup();
		await restart()(choose({ version: first }));
		const target = join(base, "elsewhere.json");
		await rename(preferenceFile(), target);
		await symlink(target, preferenceFile());
		const before = await readFile(target, "utf8");
		await expect(restart()(listAll)).rejects.toThrow(/version choices/i);
		await expect(restart()(choose({ version: second }))).rejects.toThrow(
			/version choice/i
		);
		expect((await lstat(preferenceFile())).isSymbolicLink()).toBe(true);
		expect(await readFile(target, "utf8")).toBe(before);
	});

	it("refuses a linked folder", async () => {
		const { base, settings, restart, first, second } = await setup();
		await restart()(choose({ version: first }));
		const target = join(base, "elsewhere");
		await rename(join(settings, "selections"), target);
		await symlink(target, join(settings, "selections"), "junction");
		const before = await snapshot({ folder: target });
		await expect(restart()(listAll)).rejects.toThrow(/version choices/i);
		await expect(restart()(choose({ version: second }))).rejects.toThrow(
			/version choice/i
		);
		expect(await snapshot({ folder: target })).toEqual(before);
	});
});
