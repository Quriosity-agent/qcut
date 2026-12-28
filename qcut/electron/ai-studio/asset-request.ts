import type { StudioAssetsRequest } from "./contract.js";
import { isSafeId } from "./asset-text.js";
import { isCloudProjectId, isLocalProjectId } from "./control.js";

/** A leading "-" is refused because the CLI would read the ID as a flag. */
export function isNodeId(value: unknown): value is string {
	return isSafeId(value) && !value.startsWith("-");
}

/** Input arrives untrusted from IPC, HTTP and the utility bridge. */
export function parseAssetsRequest(value: unknown): StudioAssetsRequest {
	const { action, projectId, cloudProjectId, nodeId, assetId } = (value ??
		{}) as Record<string, unknown>;
	if (action !== "list" && action !== "select")
		throw new Error("Invalid Studio assets action");
	if (!isLocalProjectId(projectId))
		throw new Error("Expected a local --project-id");
	if (action === "select") {
		if (!isCloudProjectId(cloudProjectId))
			throw new Error("Expected a --cloud-project-id UUID");
		if (!isNodeId(nodeId)) throw new Error("Expected a canvas --node ID");
		// Asset IDs are UUIDs, the same shape as cloud project IDs.
		if (!isCloudProjectId(assetId))
			throw new Error("Expected an --asset-id UUID");
		return {
			action,
			projectId,
			cloudProjectId: cloudProjectId.toLowerCase(),
			nodeId,
			assetId: assetId.toLowerCase(),
		};
	}
	if (cloudProjectId !== undefined && !isCloudProjectId(cloudProjectId))
		throw new Error("Expected a --cloud-project-id UUID");
	if (nodeId !== undefined && !isNodeId(nodeId))
		throw new Error("Expected a canvas --node ID");
	return {
		action,
		projectId,
		cloudProjectId: cloudProjectId?.toLowerCase(),
		nodeId,
	};
}
