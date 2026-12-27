import { lstat, mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { StudioContext } from "../../ai-studio/contract.js";
import { isCloudProjectId } from "../../ai-studio/control.js";
import type { CLIRunOptions, CLIResult } from "../cli/cli-runner/types.js";
import type { EditorApiClient } from "./editor-api-client.js";
import { ensureEditorProjectReady } from "./editor-project-readiness.js";
import {
	nodeRef,
	runWzrd,
	studioArgs,
	type StudioRunner,
} from "./studio-wzrd.js";

interface StudioRequest {
	client: EditorApiClient;
	options: CLIRunOptions;
	signal?: AbortSignal;
	run?: StudioRunner;
}

async function importResult({
	client,
	options,
	signal,
	run = runWzrd,
	cloudProjectId,
}: StudioRequest & { cloudProjectId: string }): Promise<CLIResult> {
	const { projectId, index = 1 } = options;
	if (!projectId || !/^[\w-]+$/.test(projectId)) {
		throw new Error("Specify a local QCut project with --project-id");
	}
	if (!Number.isSafeInteger(index) || index < 1)
		throw new Error("--index must be a positive integer");
	const ref = nodeRef({ value: options.node });
	const dir = await mkdtemp(join(tmpdir(), "qcut-studio-"));
	try {
		const [result, extra] = await run({
			args: ["node", "download", ref, "--index", String(index), "--out", dir],
			cloudProjectId,
			signal,
		});
		if (
			!result ||
			extra ||
			result.failed ||
			typeof result.path !== "string" ||
			result.index !== index
		) {
			throw new Error("Expected one downloaded Studio output");
		}
		const source = await realpath(result.path);
		const file = await lstat(result.path);
		if (
			dirname(source) !== (await realpath(dir)) ||
			!file.isFile() ||
			!file.size ||
			file.size !== result.bytes
		) {
			throw new Error("Invalid Studio output path or byte count");
		}
		signal?.throwIfAborted();
		await ensureEditorProjectReady({ client, projectId });
		signal?.throwIfAborted();
		// The editor copies the source into its project before responding.
		const media = await client.post(
			`/api/claude/media/${encodeURIComponent(projectId)}/import`,
			{ source }
		);
		return {
			success: true,
			data: { cloudProjectId, projectId, nodeId: result.nodeId, index, media },
		};
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

export async function handleStudioCommand({
	client,
	options,
	signal,
	run = runWzrd,
}: StudioRequest): Promise<CLIResult> {
	const expected = options.cloudProjectId;
	if (
		options.command !== "editor:studio:run" &&
		(options.dryRun || options.confirm || options.requestId !== undefined)
	) {
		throw new Error(
			"--dry-run, --confirm and --request-id are only valid for studio run"
		);
	}
	if (expected !== undefined && !isCloudProjectId(expected))
		throw new Error("Invalid --cloud-project-id");
	if (options.projectId && options.command !== "editor:studio:import") {
		throw new Error(
			"--project-id is for local imports. Use --cloud-project-id for Studio"
		);
	}
	if (options.command === "editor:studio:open") {
		const data = await client.post<StudioContext>("/api/claude/studio/open", {
			cloudProjectId: expected,
		});
		return { success: true, data };
	}
	const context = await client.get<StudioContext>("/api/claude/studio/current");
	if (options.command === "editor:studio:current")
		return { success: true, data: context };
	const { cloudProjectId } = context;
	if (
		!context.visible ||
		context.status !== "ready" ||
		context.page !== "canvas" ||
		!isCloudProjectId(cloudProjectId)
	) {
		throw new Error(
			"Open a canvas in AI Studio first: qcut studio open --cloud-project-id <uuid>"
		);
	}
	if (expected !== undefined && expected !== cloudProjectId) {
		throw new Error("The visible canvas does not match --cloud-project-id");
	}
	if (options.command === "editor:studio:import") {
		return importResult({ client, options, signal, run, cloudProjectId });
	}
	const args = studioArgs({ options });
	const records = await run({ args, cloudProjectId, signal });
	return { success: true, data: { cloudProjectId, records } };
}
