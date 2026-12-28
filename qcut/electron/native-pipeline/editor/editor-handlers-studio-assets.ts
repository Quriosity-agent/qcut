import { parseAssetsRequest } from "../../ai-studio/asset-request.js";
import type { StudioAssetList } from "../../ai-studio/contract.js";
import type { CLIRunOptions, CLIResult } from "../cli/cli-runner/types.js";
import type { EditorApiClient } from "./editor-api-client.js";

/** The first read hashes the synced media, which can outlast the usual 30 s. */
const ASSETS_TIMEOUT_MS = 125_000;

/** Offline: reads the bound canvas mirror, never the visible canvas. */
export async function handleStudioAssets({
	client,
	options,
}: {
	client: EditorApiClient;
	options: CLIRunOptions;
}): Promise<CLIResult> {
	const request = parseAssetsRequest({
		action: options.command.slice("editor:studio:assets-".length),
		projectId: options.projectId,
		cloudProjectId: options.cloudProjectId,
		nodeId: options.node,
		assetId: options.assetId,
	});
	const data = await client.post<StudioAssetList>(
		"/api/claude/studio/assets",
		request,
		// An explicit --timeout is already the client's own default.
		options.timeout === undefined ? { timeout: ASSETS_TIMEOUT_MS } : undefined
	);
	if (
		data?.projectId !== request.projectId ||
		!data.cloudProjectId ||
		(request.cloudProjectId !== undefined &&
			data.cloudProjectId !== request.cloudProjectId)
	) {
		throw new Error("Studio assets returned a different project or canvas");
	}
	if (request.action === "select") {
		const selection = data.nodes.find(
			(node) => node.nodeId === request.nodeId
		)?.selection;
		if (
			selection?.state !== "selected" ||
			selection.assetId !== request.assetId
		) {
			throw new Error(
				"Studio did not confirm the selected version. Check studio assets list."
			);
		}
	}
	return { success: true, data };
}
