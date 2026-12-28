import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
	StudioAssetList,
	StudioAssetNode,
} from "../../../ai-studio/contract";
import { registerStudioRoutes } from "../../../claude/http/claude-http-studio-routes";
import { createRouter } from "../../../claude/utils/http-router";
import type { EditorApiClient } from "../../editor/editor-api-client";
import { handleStudioCommand } from "../../editor/editor-handlers-studio";
import type { StudioRunner } from "../../editor/studio-wzrd";
import { parseCliArgs } from "../cli";
import { getCommandGroup } from "../command-groups";
import { getCommand } from "../command-registry";

const PATH = "/api/claude/studio/assets";
const cloudProjectId = "1cc11f6c-49e7-4726-a907-79b8cbc51db5";
const otherCanvas = "2cc11f6c-49e7-4726-a907-79b8cbc51db5";
const assetId = "3ab11f6c-49e7-4726-a907-79b8cbc51db5";
const otherAsset = "4ab11f6c-49e7-4726-a907-79b8cbc51db5";
const projectId = "local";
const nodeId = "video-1";

const selectFlags: Record<string, string> = {
	"--project-id": projectId,
	"--cloud-project-id": cloudProjectId,
	"--node": nodeId,
	"--asset-id": assetId,
};
// "--flag=value" also carries values that start with a dash.
const argsOf = (flags: Record<string, string>) =>
	Object.entries(flags).map(([flag, value]) => `${flag}=${value}`);
const selectArgs = argsOf(selectFlags);

const parse = (...args: string[]) =>
	parseCliArgs(["studio", "assets", ...args, "--json"]);

function assetNode(selection: StudioAssetNode["selection"]): StudioAssetNode {
	return { nodeId, selection, versions: [] };
}

function assetList(overrides: Partial<StudioAssetList> = {}): StudioAssetList {
	return {
		projectId,
		cloudProjectId,
		synced: true,
		nodes: [assetNode({ state: "selected", assetId })],
		ungrouped: [],
		unmatchedSubtitles: [],
		skipped: 0,
		truncated: false,
		...overrides,
	};
}

function fixture(response: unknown = assetList()) {
	const get = vi.fn();
	const post = vi.fn().mockResolvedValue(response);
	const run = vi.fn<StudioRunner>().mockResolvedValue([]);
	const client = { get, post } as unknown as EditorApiClient;
	const execute = (...args: string[]) =>
		handleStudioCommand({ options: parse(...args), client, run });
	const expectOnlyRequest = (body: Record<string, unknown>) => {
		// The wire body: JSON drops the optional keys that were not given.
		const sent = post.mock.calls.map(([path, value]) => [
			path,
			JSON.parse(JSON.stringify(value)),
		]);
		expect(sent).toEqual([[PATH, body]]);
		expect(get).not.toHaveBeenCalled();
		expect(run).not.toHaveBeenCalled();
	};
	const expectNoRequest = () => {
		expect(post).not.toHaveBeenCalled();
		expect(get).not.toHaveBeenCalled();
		expect(run).not.toHaveBeenCalled();
	};
	return { post, execute, expectOnlyRequest, expectNoRequest };
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("studio assets arguments", () => {
	it("maps both actions to their command and options", () => {
		expect(parse("list", "--project-id", projectId)).toMatchObject({
			command: "editor:studio:assets-list",
			projectId,
			json: true,
		});
		expect(parse("select", ...selectArgs)).toMatchObject({
			command: "editor:studio:assets-select",
			projectId,
			cloudProjectId,
			node: nodeId,
			assetId,
		});
	});

	it("rejects unknown flags and stray arguments", () => {
		expect(() => parse("list", "--project-id", projectId, "--bogus")).toThrow(
			"--bogus"
		);
		expect(() => parse("select", ...selectArgs, "extra")).toThrow("extra");
	});

	it("rejects an unknown action", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(process, "exit").mockImplementation((code) => {
			throw new Error(`exit ${code}`);
		});
		expect(() => parse("delete", ...selectArgs)).toThrow("exit 2");
	});

	it.each([
		["list", ["--project-id"], ["--cloud-project-id", "--node"]],
		["select", Object.keys(selectFlags), []],
	])("registers %s with its required flags", (action, required, optional) => {
		const command = `editor:studio:assets-${action}`;
		expect(getCommandGroup("studio")?.actions[`assets ${action}`]).toBe(
			command
		);
		const flags = getCommand(command)?.flags ?? [];
		const names = (wanted: boolean) =>
			flags
				.filter((flag) => Boolean(flag.required) === wanted)
				.map(({ name }) => name)
				.sort();
		expect(names(true)).toEqual([...required].sort());
		expect(names(false)).toEqual([...optional].sort());
	});
});

describe("studio assets list", () => {
	it("reads the bound canvas without a cloud ID or node", async () => {
		const data = assetList();
		const { execute, expectOnlyRequest } = fixture(data);
		expect(await execute("list", "--project-id", projectId)).toEqual({
			success: true,
			data,
		});
		expectOnlyRequest({ action: "list", projectId });
	});

	it("passes the canvas and node filters, with a lowercase UUID", async () => {
		const { execute, expectOnlyRequest } = fixture();
		await execute(
			"list",
			"--project-id",
			projectId,
			"--cloud-project-id",
			cloudProjectId.toUpperCase(),
			"--node",
			nodeId
		);
		expectOnlyRequest({ action: "list", projectId, cloudProjectId, nodeId });
	});

	it.each([
		["another project", { projectId: "other" }],
		["another canvas", { cloudProjectId: otherCanvas }],
		["no canvas", { cloudProjectId: undefined }],
	])("fails when the response is for %s", async (_name, overrides) => {
		const { execute } = fixture(assetList(overrides));
		await expect(
			execute(
				"list",
				"--project-id",
				projectId,
				"--cloud-project-id",
				cloudProjectId
			)
		).rejects.toThrow("different project or canvas");
	});

	it("fails on an empty response", async () => {
		const { execute } = fixture(null);
		await expect(execute("list", "--project-id", projectId)).rejects.toThrow(
			"different project or canvas"
		);
	});
});

describe("studio assets select", () => {
	it("posts the exact choice once, with lowercase UUIDs", async () => {
		const data = assetList();
		const { execute, expectOnlyRequest } = fixture(data);
		const result = await execute(
			"select",
			...argsOf({
				...selectFlags,
				"--cloud-project-id": cloudProjectId.toUpperCase(),
				"--asset-id": assetId.toUpperCase(),
			})
		);
		expect(result).toEqual({ success: true, data });
		expectOnlyRequest({
			action: "select",
			projectId,
			cloudProjectId,
			nodeId,
			assetId,
		});
	});

	it.each([
		["another project", { projectId: "other" }],
		["another canvas", { cloudProjectId: otherCanvas }],
	])("fails when the response is for %s", async (_name, overrides) => {
		const { execute } = fixture(assetList(overrides));
		await expect(execute("select", ...selectArgs)).rejects.toThrow(
			"different project or canvas"
		);
	});

	it.each<[string, StudioAssetNode[]]>([
		["omits the node", []],
		["has no selection", [assetNode({ state: "none" })]],
		[
			"reports the choice as unavailable",
			[assetNode({ state: "unavailable", assetId })],
		],
		[
			"selected another version",
			[assetNode({ state: "selected", assetId: otherAsset })],
		],
		[
			"selected it on another node",
			[
				{
					...assetNode({ state: "selected", assetId }),
					nodeId: "video-2",
				},
			],
		],
	])("fails when the response %s", async (_name, nodes) => {
		const { execute, post } = fixture(assetList({ nodes }));
		await expect(execute("select", ...selectArgs)).rejects.toThrow(
			"did not confirm"
		);
		expect(post).toHaveBeenCalledTimes(1);
	});

	it("surfaces an editor error without retrying", async () => {
		const { execute, post } = fixture();
		post.mockRejectedValueOnce(new Error("Project is not open"));
		await expect(execute("select", ...selectArgs)).rejects.toThrow(
			"Project is not open"
		);
		expect(post).toHaveBeenCalledTimes(1);
	});
});

describe("studio assets validation before any request", () => {
	it.each(
		Object.keys(selectFlags)
	)("requires %s to select a version", async (flag) => {
		const { execute, expectNoRequest } = fixture();
		const { [flag]: _missing, ...rest } = selectFlags;
		await expect(execute("select", ...argsOf(rest))).rejects.toThrow(flag);
		expectNoRequest();
	});

	it("requires --project-id to list", async () => {
		const { execute, expectNoRequest } = fixture();
		await expect(execute("list")).rejects.toThrow("--project-id");
		expectNoRequest();
	});

	const invalid = [
		["--project-id", ""],
		["--project-id", "../outside"],
		["--cloud-project-id", ""],
		["--cloud-project-id", "../../home"],
		["--node", ""],
		["--node", "--run"],
		["--node", "a\nb"],
		["--node", "n".repeat(201)],
	];
	it.each([
		...invalid.map(([flag, value]) => ["list", flag, value]),
		...invalid.map(([flag, value]) => ["select", flag, value]),
		["select", "--asset-id", ""],
		["select", "--asset-id", "result-2"],
	])("rejects %s with %s=%j", async (action, flag, value) => {
		const { execute, expectNoRequest } = fixture();
		const { "--asset-id": asset, ...shared } = selectFlags;
		const flags =
			action === "select" ? { ...shared, "--asset-id": asset } : shared;
		await expect(
			execute(action, ...argsOf({ ...flags, [flag]: value }))
		).rejects.toThrow(flag);
		expectNoRequest();
	});

	it.each([
		["list", "--dry-run"],
		["list", "--confirm"],
		["list", "--request-id=one"],
		["select", "--dry-run"],
		["select", "--confirm"],
		["select", "--request-id=one"],
	])("rejects the run-only flag on %s %s", async (action, flag) => {
		const { execute, expectNoRequest } = fixture();
		await expect(execute(action, ...selectArgs, flag)).rejects.toThrow(
			"only valid for studio run"
		);
		expectNoRequest();
	});
});

describe("studio assets HTTP route", () => {
	async function request(body: unknown) {
		const studio = {
			current: vi.fn(),
			open: vi.fn(),
			sync: vi.fn(),
			assets: vi.fn().mockResolvedValue(assetList()),
		};
		const router = createRouter();
		registerStudioRoutes(router, studio);
		const text = body === undefined ? [] : [Buffer.from(JSON.stringify(body))];
		const req = Object.assign(Readable.from(text), {
			method: "POST",
			url: PATH,
			headers: {},
		}) as unknown as IncomingMessage;
		const response = await new Promise<{ status: number; body: unknown }>(
			(resolve) => {
				let status = 0;
				const res = {
					headersSent: false,
					writableEnded: false,
					writeHead: (code: number) => {
						status = code;
					},
					end: (value: string) => resolve({ status, body: JSON.parse(value) }),
				} as unknown as ServerResponse;
				router.handle(req, res);
			}
		);
		return { ...response, studio };
	}

	const select = {
		action: "select",
		projectId,
		cloudProjectId,
		nodeId,
		assetId,
	};

	it("passes on only the parsed request", async () => {
		const { status, body, studio } = await request({
			...select,
			cloudProjectId: cloudProjectId.toUpperCase(),
			assetId: assetId.toUpperCase(),
			directory: "/outside",
		});
		expect(status).toBe(200);
		expect(body).toMatchObject({ success: true, data: assetList() });
		expect(studio.assets.mock.calls).toEqual([[select]]);
		expect(studio.sync).not.toHaveBeenCalled();
		expect(studio.open).not.toHaveBeenCalled();
	});

	it("accepts a list request without filters", async () => {
		const { status, studio } = await request({ action: "list", projectId });
		expect(status).toBe(200);
		expect(studio.assets.mock.calls).toEqual([[{ action: "list", projectId }]]);
	});

	it.each<[string, unknown, string]>([
		["no body", undefined, "action"],
		["an unknown action", { ...select, action: "delete" }, "action"],
		["a path as project", { ...select, projectId: "../x" }, "--project-id"],
		[
			"no canvas",
			{ ...select, cloudProjectId: undefined },
			"--cloud-project-id",
		],
		["a non-string node", { ...select, nodeId: ["a"] }, "--node"],
		["a malformed asset", { ...select, assetId: "result-2" }, "--asset-id"],
		[
			"a malformed list filter",
			{ action: "list", projectId, nodeId: "" },
			"--node",
		],
	])("answers 400 for %s", async (_name, body, message) => {
		const response = await request(body);
		expect(response.status).toBe(400);
		expect(response.body).toMatchObject({
			success: false,
			error: expect.stringContaining(message),
		});
		expect(response.studio.assets).not.toHaveBeenCalled();
	});
});
