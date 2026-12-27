import { isCloudProjectId } from "../../ai-studio/control.js";
import { type createRouter, HttpError } from "../utils/http-router.js";

export function registerStudioRoutes(
	router: ReturnType<typeof createRouter>,
	studio: {
		current: () => Promise<unknown>;
		open: (options: { cloudProjectId?: string }) => Promise<unknown>;
	}
) {
	router.get("/api/claude/studio/current", async () => studio.current());
	router.post("/api/claude/studio/open", async (req) => {
		const cloudProjectId = req.body?.cloudProjectId;
		if (cloudProjectId !== undefined && !isCloudProjectId(cloudProjectId)) {
			throw new HttpError(400, "Expected a cloud project UUID");
		}
		return studio.open({ cloudProjectId });
	});
}
