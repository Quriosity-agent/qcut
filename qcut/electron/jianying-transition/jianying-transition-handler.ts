import { INDEPENDENT_TRANSITIONS } from "../native-pipeline/transitions/independent-presets.js";
import {
	inspectIndependentRuntime,
	verifyStandardTransitionIds,
} from "../native-pipeline/transitions/independent-runtime.js";
import { app, ipcMain } from "electron";
import {
	JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL,
	JIANYING_TRANSITION_INSPECT_CHANNEL,
	JIANYING_TRANSITION_PREVIEW_CHANNEL,
	JIANYING_TRANSITION_REGISTER_PREVIEW_SOURCE_CHANNEL,
	JIANYING_TRANSITION_RENDER_CHANNEL,
	JIANYING_TRANSITION_RENDER_TIMELINE_CHANNEL,
	JIANYING_TRANSITION_TIMELINE_PREVIEW_CHANNEL,
	type JianyingTimelineRenderRequest,
	type JianyingTimelinePreviewRequest,
	type JianyingTransitionPreviewRequest,
	type JianyingTransitionRenderRequest,
} from "./jianying-transition-contract.js";
import {
	renderJianyingTimelineTransitions,
	renderDesktopTransition,
} from "./render.js";
import { inspectJianyingTransitionRuntime } from "./runtime-discovery.js";
import { getJianyingTransitionPreview } from "./preview-cache.js";
import { getJianyingTimelineTransitionPreview } from "./timeline-preview-cache.js";
import {
	authorizeJianyingTimelinePreviewRequest,
	registerJianyingTimelinePreviewSource,
} from "./preview-source-authorization.js";

const PREVIEW_ERROR_MESSAGE = "转场预览生成失败，请检查本机渲染器和输入素材。";

function listIndependentIds() {
	return INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
}

// Strict Mode and multiple windows can request the same multi-gigabyte scan.
function sharePending<T>({ run }: { run: () => Promise<T> }) {
	let pending: Promise<T> | undefined;
	return () => {
		pending ??= run().finally(() => {
			pending = undefined;
		});
		return pending;
	};
}

async function inspectCatalog({ signal }: { signal: AbortSignal }) {
	const [inspection, independentIds] = await Promise.all([
		inspectJianyingTransitionRuntime(),
		inspectIndependentRuntime({ signal })
			.then(listIndependentIds)
			.catch(() => []),
	]);
	return { ...inspection.status, independentIds };
}

export function setupJianyingTransitionIPC(): void {
	const shutdown = new AbortController();
	app.once("will-quit", () => shutdown.abort());
	const verifyStandard = sharePending({
		run: () => verifyStandardTransitionIds({ signal: shutdown.signal }),
	});
	ipcMain.handle(
		JIANYING_TRANSITION_INDEPENDENT_IDS_CHANNEL,
		(_event, mode: unknown) =>
			mode === "verify-standard" ? verifyStandard() : listIndependentIds()
	);
	ipcMain.on(
		JIANYING_TRANSITION_REGISTER_PREVIEW_SOURCE_CHANNEL,
		(_event, inputPath: unknown) => {
			if (typeof inputPath !== "string") return;
			try {
				registerJianyingTimelinePreviewSource({ inputPath });
			} catch {
				return;
			}
		}
	);
	ipcMain.handle(
		JIANYING_TRANSITION_INSPECT_CHANNEL,
		sharePending({ run: () => inspectCatalog({ signal: shutdown.signal }) })
	);
	ipcMain.handle(
		JIANYING_TRANSITION_PREVIEW_CHANNEL,
		async (_event, request: JianyingTransitionPreviewRequest) => {
			try {
				return await getJianyingTransitionPreview({ request });
			} catch {
				throw new Error(PREVIEW_ERROR_MESSAGE);
			}
		}
	);
	ipcMain.handle(
		JIANYING_TRANSITION_TIMELINE_PREVIEW_CHANNEL,
		async (_event, request: JianyingTimelinePreviewRequest) => {
			try {
				const authorizedRequest = await authorizeJianyingTimelinePreviewRequest(
					{
						request,
					}
				);
				return await getJianyingTimelineTransitionPreview({
					request: authorizedRequest,
				});
			} catch {
				throw new Error(PREVIEW_ERROR_MESSAGE);
			}
		}
	);
	ipcMain.handle(
		JIANYING_TRANSITION_RENDER_CHANNEL,
		async (_event, request: JianyingTransitionRenderRequest) =>
			renderDesktopTransition({ request })
	);
	ipcMain.handle(
		JIANYING_TRANSITION_RENDER_TIMELINE_CHANNEL,
		async (_event, request: JianyingTimelineRenderRequest) =>
			renderJianyingTimelineTransitions({ request })
	);
}
