import { parseAssetsRequest } from "../../ai-studio/asset-request.js";
import { isCloudProjectId, parseSyncRequest } from "../../ai-studio/control.js";
import type {
	StudioAssetsRequest,
	StudioSyncRequest,
} from "../../ai-studio/contract.js";
import { type createRouter, HttpError } from "../utils/http-router.js";

export function registerStudioRoutes(
	router: ReturnType<typeof createRouter>,
	studio: {
		current: () => Promise<unknown>;
		open: (options: { cloudProjectId?: string }) => Promise<unknown>;
		sync: (request: StudioSyncRequest) => Promise<unknown>;
		assets: (request: StudioAssetsRequest) => Promise<unknown>;
	}
) {
	router.get("/api/claude/studio/current", async () => studio.current());
	router.post("/api/claude/studio/sync", async (req) => {
		let request: StudioSyncRequest;
		try {
			request = parseSyncRequest(req.body);
		} catch (error) {
			throw new HttpError(400, (error as Error).message);
		}
		return studio.sync(request);
	});
	router.post("/api/claude/studio/assets", async (req) => {
		let request: StudioAssetsRequest;
		try {
			request = parseAssetsRequest(req.body);
		} catch (error) {
			throw new HttpError(400, (error as Error).message);
		}
		return studio.assets(request);
	});
	router.post("/api/claude/studio/open", async (req) => {
		const cloudProjectId = req.body?.cloudProjectId;
		if (cloudProjectId !== undefined && !isCloudProjectId(cloudProjectId)) {
			throw new HttpError(400, "Expected a cloud project UUID");
		}
		return studio.open({ cloudProjectId });
	});
}
