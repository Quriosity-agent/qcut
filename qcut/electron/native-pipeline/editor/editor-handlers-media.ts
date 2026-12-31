/**
 * Editor Handlers — Media + Project
 *
 * CLI handlers for editor:health, editor:media:*, and editor:project:*
 * commands. Each handler proxies to the QCut HTTP API via EditorApiClient.
 *
 * @module electron/native-pipeline/editor-handlers-media
 */

import * as fs from "fs";
import * as path from "path";
import type { EditorApiClient } from "../editor/editor-api-client.js";
import type { CLIRunOptions, CLIResult } from "../cli/cli-runner/types.js";
import {
	describeCliInstall,
	describeVersionMismatch,
} from "../cli/cli-version.js";
import { resolveJsonInput } from "./editor-api-types.js";
import {
	CANVAS_PRESET_NAMES,
	findCanvasPresetByName,
} from "./canvas-presets.js";
import {
	buildProjectJSON,
	buildProjectJSONMinimal,
} from "../cli/project-json-builder.js";
import {
	ensureEditorProjectReady,
	resolveActiveProjectId,
} from "./editor-project-readiness.js";
import { navigationTimeouts } from "../../claude/utils/navigation-timeout.js";
import {
	MEDIA_RENAME_CLIENT_TIMEOUT_MS,
	MEDIA_IMPORT_BATCH,
	MEDIA_IMPORT_CLIENT_TIMEOUT_MS,
} from "../../claude/handlers/claude-media-deadlines.js";
import { mediaRefresh } from "./editor-handlers-media-refresh.js";
import { mediaReplace } from "./editor-handlers-media-replace.js";
import { appendImportedMedia } from "./editor-media-append.js";
import {
	type ProjectCreateSettings,
	resolveProjectCreateSettings,
} from "./editor-project-create-settings.js";
import { assertRestrictedMediaExportAllowed } from "../../types/restricted-media-export-policy.js";

type ProgressFn = (progress: {
	stage: string;
	percent: number;
	message: string;
}) => void;

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

/** Route an `editor:media:*` or `editor:project:*` command to its handler. */
export async function handleMediaProjectCommand(
	client: EditorApiClient,
	options: CLIRunOptions,
	_onProgress: ProgressFn
): Promise<CLIResult> {
	const parts = options.command.split(":");
	const module = parts[1]; // "media" or "project"
	const action = parts[2]; // e.g. "list", "import", "settings"

	try {
		if (module === "media") {
			return await dispatchMedia(client, action, options);
		}
		if (module === "project") {
			return await dispatchProject(client, action, options);
		}
		return { success: false, error: `Unknown module: ${module}` };
	} catch (err) {
		return {
			success: false,
			error: err instanceof Error ? err.message : String(err),
		};
	}
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

/**
 * The running command's version beside the app's, with a warning when they
 * differ: an old qcut lacks the app's newer commands.
 */
function describeCliVersions({ appVersion }: { appVersion: unknown }): {
	cliVersion: string;
	cliPath: string;
	versionWarning?: string;
} {
	const cli = describeCliInstall();
	const versionWarning = describeVersionMismatch({
		cliVersion: cli.version,
		appVersion: typeof appVersion === "string" ? appVersion : undefined,
		cliPath: cli.scriptPath,
	});
	return {
		cliVersion: cli.version,
		cliPath: cli.scriptPath,
		...(versionWarning ? { versionWarning } : {}),
	};
}

/** Check editor health via the `/api/claude/health` endpoint. */
export async function handleEditorHealth(
	client: EditorApiClient,
	opts?: CLIRunOptions
): Promise<CLIResult> {
	try {
		const healthQuery = opts?.deep === true ? { deep: "1" } : undefined;
		const data = await client.get<Record<string, unknown>>(
			"/api/claude/health",
			healthQuery
		);
		const versions = describeCliVersions({ appVersion: data?.version });
		if (opts?.statusOnly) {
			return {
				success: true,
				data: {
					status: data?.status ?? "ok",
					version: data?.version,
					apiVersion: data?.apiVersion,
					uptime: data?.uptime,
					deepStatus: data?.deepStatus,
					...versions,
				},
			};
		}
		return { success: true, data: { ...data, ...versions } };
	} catch (err) {
		return {
			success: false,
			error: err instanceof Error ? err.message : String(err),
		};
	}
}

// ---------------------------------------------------------------------------
// Media handlers
// ---------------------------------------------------------------------------

/** Handle dispatch media. */
async function dispatchMedia(
	client: EditorApiClient,
	action: string,
	opts: CLIRunOptions
): Promise<CLIResult> {
	switch (action) {
		case "list":
			return mediaList(client, opts);
		case "info":
			return mediaInfo(client, opts);
		case "import":
			return mediaImport(client, opts);
		case "import-url":
			return mediaImportUrl(client, opts);
		case "batch-import":
			return mediaBatchImport(client, opts);
		case "extract-frame":
			return mediaExtractFrame(client, opts);
		case "replace":
			return mediaReplace(client, opts);
		case "rename":
			return mediaRename(client, opts);
		case "refresh":
			return mediaRefresh(client, opts);
		case "delete":
			return mediaDelete(client, opts);
		default:
			return { success: false, error: `Unknown media action: ${action}` };
	}
}

/** Handle media list. */
async function mediaList(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.get(`/api/claude/media/${opts.projectId}`);
	return { success: true, data };
}

/** Handle media info. */
async function mediaInfo(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { mediaId?: string };
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!o.mediaId) return { success: false, error: "Missing --media-id" };
	const data = await client.get(
		`/api/claude/media/${opts.projectId}/${o.mediaId}`
	);
	return { success: true, data };
}

/** Handle media import. */
async function mediaImport(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.source) return { success: false, error: "Missing --source" };

	if (!fs.existsSync(opts.source)) {
		return { success: false, error: `File not found: ${opts.source}` };
	}

	const data = await client.post<{
		id?: string;
		mediaId?: string;
		[key: string]: unknown;
	}>(`/api/claude/media/${encodeURIComponent(opts.projectId)}/import`, {
		source: opts.source,
	});
	if (opts.addToTimeline) {
		const mediaId = data.id ?? data.mediaId;
		if (!mediaId) {
			return {
				success: false,
				error: "Media imported, but the response did not include a media ID",
			};
		}
		const timelineElement = await client.post<{ elementId: string }>(
			`/api/claude/timeline/${encodeURIComponent(opts.projectId)}/elements`,
			{ type: "media", sourceId: mediaId }
		);
		return {
			success: true,
			data: { ...data, timelineElementId: timelineElement.elementId },
		};
	}
	return { success: true, data };
}

/** Handle media import url. */
async function mediaImportUrl(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { url?: string; filename?: string };
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	// Check both the dedicated url field and the imageUrl field for flexibility
	const url = o.url ?? opts.imageUrl;
	if (!url) return { success: false, error: "Missing --url" };

	const body: Record<string, string> = { url };
	if (o.filename) body.filename = o.filename;

	const data = await client.post(
		`/api/claude/media/${opts.projectId}/import-from-url`,
		body
	);
	return { success: true, data };
}

/** With --append-to-track, lay the imported files end to end on that track. */
async function withAppendedMedia({
	client,
	projectId,
	opts,
	imported,
}: {
	client: EditorApiClient;
	projectId: string;
	opts: CLIRunOptions;
	imported: unknown;
}): Promise<CLIResult> {
	if (!opts.appendToTrack) return { success: true, data: imported };
	const data = await appendImportedMedia({
		client,
		projectId,
		trackId: opts.appendToTrack,
		imported,
	});
	return { success: true, data };
}

/** Batch-import media files via --sources (comma-separated paths) or --items (JSON). */
async function mediaBatchImport(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { items?: string; sources?: string };
	const projectId = opts.projectId;
	if (!projectId) return { success: false, error: "Missing --project-id" };

	// Convenience: --sources "file1.png,file2.png" → auto-build items array
	if (o.sources && !o.items) {
		const paths = o.sources
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean);
		if (paths.length === 0) {
			return {
				success: false,
				error: "--sources must contain at least one file path",
			};
		}
		if (paths.length > MEDIA_IMPORT_BATCH) {
			return {
				success: false,
				error: `Batch limit exceeded: ${paths.length} items (max ${MEDIA_IMPORT_BATCH})`,
			};
		}
		const missing = paths.filter((p) => !fs.existsSync(p));
		if (missing.length > 0) {
			return {
				success: false,
				error: `File(s) not found: ${missing.join(", ")}`,
			};
		}
		const items = paths.map((p) => ({ path: p }));
		const data = await client.post(
			`/api/claude/media/${opts.projectId}/batch-import`,
			{ items },
			{ timeout: opts.timeoutMs ?? MEDIA_IMPORT_CLIENT_TIMEOUT_MS }
		);
		return withAppendedMedia({ client, projectId, opts, imported: data });
	}

	if (!o.items)
		return {
			success: false,
			error:
				"Missing --items or --sources (JSON array, @file.json, or comma-separated paths)",
		};

	const parsed = await resolveJsonInput(o.items);
	const items = Array.isArray(parsed)
		? parsed
		: (parsed as { items?: unknown[] }).items;
	if (!Array.isArray(items)) {
		return { success: false, error: "--items must be a JSON array" };
	}
	if (items.length > MEDIA_IMPORT_BATCH) {
		return {
			success: false,
			error: `Batch limit exceeded: ${items.length} items (max ${MEDIA_IMPORT_BATCH})`,
		};
	}

	// Normalize: accept "source" field as alias for "path"
	const normalizedItems = items.map((item: Record<string, unknown>) => {
		if (item.source && !item.path && !item.url) {
			const { source, ...rest } = item;
			return { ...rest, path: source };
		}
		return item;
	});

	const data = await client.post(
		`/api/claude/media/${opts.projectId}/batch-import`,
		{ items: normalizedItems },
		{ timeout: opts.timeoutMs ?? MEDIA_IMPORT_CLIENT_TIMEOUT_MS }
	);
	return withAppendedMedia({ client, projectId, opts, imported: data });
}

/** Handle media extract frame. */
async function mediaExtractFrame(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & {
		mediaId?: string;
		timestamp?: string;
	};
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!o.mediaId) return { success: false, error: "Missing --media-id" };
	// Accept timestamp from the dedicated field or from startTime
	const tsStr =
		o.timestamp ??
		String((opts as CLIRunOptions & { startTime?: string }).startTime ?? "");
	const timestamp = parseFloat(tsStr);
	if (Number.isNaN(timestamp)) {
		return { success: false, error: "Missing or invalid --timestamp" };
	}

	const body: Record<string, unknown> = { timestamp };
	if (opts.outputFormat) body.format = opts.outputFormat;

	const data = await client.post(
		`/api/claude/media/${opts.projectId}/${o.mediaId}/extract-frame`,
		body
	);
	return { success: true, data };
}

/** Handle media rename. */
async function mediaRename(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & {
		mediaId?: string;
		newName?: string;
	};
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!o.mediaId) return { success: false, error: "Missing --media-id" };
	if (!o.newName) return { success: false, error: "Missing --new-name" };

	// The editor copies the file under its new id: outlast its wait.
	const data = await client.patch(
		`/api/claude/media/${opts.projectId}/${o.mediaId}/rename`,
		{ newName: o.newName },
		{ timeout: MEDIA_RENAME_CLIENT_TIMEOUT_MS }
	);
	return { success: true, data };
}

/** Handle media delete. */
async function mediaDelete(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { mediaId?: string };
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!o.mediaId) return { success: false, error: "Missing --media-id" };

	const data = await client.delete(
		`/api/claude/media/${opts.projectId}/${o.mediaId}`
	);
	return { success: true, data };
}

// ---------------------------------------------------------------------------
// Project handlers
// ---------------------------------------------------------------------------

/** Handle dispatch project. */
async function dispatchProject(
	client: EditorApiClient,
	action: string,
	opts: CLIRunOptions
): Promise<CLIResult> {
	switch (action) {
		case "settings":
			return projectSettings(client, opts);
		case "update-settings":
			return projectUpdateSettings(client, opts);
		case "stats":
			return projectStats(client, opts);
		case "summary":
			return projectSummary(client, opts);
		case "report":
			return projectReport(client, opts);
		case "create":
			return projectCreate(client, opts);
		case "delete":
			return projectDelete(client, opts);
		case "rename":
			return projectRename(client, opts);
		case "duplicate":
			return projectDuplicate(client, opts);
		case "list":
			return projectList(client);
		case "info":
			return projectInfo(client, opts);
		case "export-state":
			return projectExportState(client, opts);
		case "import-state":
			return projectImportState();
		case "reveal":
			return projectReveal(client, opts);
		default:
			return {
				success: false,
				error: `Unknown project action: ${action}. Available: settings, update-settings, stats, summary, report, create, delete, rename, duplicate, list, info, export-state, import-state, reveal`,
			};
	}
}

/** Handle project settings. */
async function projectSettings(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.get(
		`/api/claude/project/${encodeURIComponent(opts.projectId)}/settings`
	);
	return { success: true, data };
}

/** Handle project update settings. */
async function projectUpdateSettings(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { data?: string };
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	// Accept --data as the JSON settings, --ratio as a catalog preset, or both
	const dataStr = o.data ?? opts.input;
	const ratioName = opts.aspectRatio?.trim();
	if (!dataStr && !ratioName)
		return {
			success: false,
			error: "Missing --data (JSON settings object) or --ratio <preset>",
		};

	const parsed: unknown = dataStr ? await resolveJsonInput(dataStr) : {};
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
		return { success: false, error: "--data must be a JSON object" };
	const settings = parsed as Record<string, unknown>;
	if (ratioName) {
		const preset = findCanvasPresetByName({ name: ratioName });
		if (!preset)
			return {
				success: false,
				error: `Unknown --ratio "${ratioName}". Known presets: ${CANVAS_PRESET_NAMES.join(", ")}`,
			};
		settings.width = preset.width;
		settings.height = preset.height;
		settings.aspectRatio = preset.name;
	}
	const data = await client.patch(
		`/api/claude/project/${encodeURIComponent(opts.projectId)}/settings`,
		settings
	);
	return { success: true, data };
}

/** Handle project stats. */
async function projectStats(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.get(
		`/api/claude/project/${encodeURIComponent(opts.projectId)}/stats`
	);
	return { success: true, data };
}

/** Handle project summary. */
async function projectSummary(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.get(
		`/api/claude/project/${encodeURIComponent(opts.projectId)}/summary`
	);
	return { success: true, data };
}

/** Handle project report. */
async function projectReport(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const o = opts as CLIRunOptions & { clearLog?: boolean };
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const body: Record<string, unknown> = {};
	if (opts.outputDir && opts.outputDir !== "./output") {
		body.outputDir = opts.outputDir;
	}
	if (o.clearLog) body.clearLog = true;

	const data = await client.post(
		`/api/claude/project/${encodeURIComponent(opts.projectId)}/report`,
		body
	);
	return { success: true, data };
}

/** Handle project create. */
async function projectCreate(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const name = opts.name || opts.newName || "New Project";
	// Resolved first, so a bad flag or unreadable --match-media file fails
	// before a project exists.
	let settings: ProjectCreateSettings;
	try {
		settings = await resolveProjectCreateSettings({
			width: opts.width,
			height: opts.height,
			fps: opts.fps,
			matchMedia: opts.matchMedia,
		});
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : String(error),
		};
	}
	const budgets = navigationTimeouts({ timeoutMs: opts.timeoutMs });
	let created: {
		projectId?: string;
		id?: string;
		[key: string]: unknown;
	};
	try {
		created = await client.post<typeof created>(
			"/api/claude/project/create",
			{ name, timeoutMs: budgets.renderer },
			{ timeout: budgets.client }
		);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (!/timed?\s*out|timeout/i.test(message)) throw error;
		return {
			success: false,
			error: `Project creation was not confirmed. Check editor:navigator:projects before retrying. ${message}`,
		};
	}
	const projectId = created.projectId ?? created.id;
	const wantsSettings = Object.keys(settings).length > 0;
	if ((opts.open || opts.waitReady || wantsSettings) && !projectId) {
		return {
			success: false,
			error: "Project created, but QCut did not return its project ID",
			data: created,
		};
	}
	if (projectId && wantsSettings) {
		try {
			await client.patch(
				`/api/claude/project/${encodeURIComponent(projectId)}/settings`,
				{ ...settings, name },
				{ timeout: budgets.client }
			);
		} catch (error) {
			// The project exists by now, so hand back its id with the failure.
			return {
				success: false,
				error: `Project ${projectId} was created, but its settings were not applied: ${error instanceof Error ? error.message : String(error)}`,
				data: created,
			};
		}
	}
	const data = wantsSettings ? { ...created, settings } : created;
	let readiness;
	if (projectId && (opts.open || opts.waitReady)) {
		try {
			readiness = await ensureEditorProjectReady({
				client,
				projectId,
				open: true,
				timeoutMs: budgets.renderer,
			});
		} catch (error) {
			return {
				success: false,
				error: `Project ${projectId} was created, but opening it was not confirmed: ${error instanceof Error ? error.message : String(error)}`,
				data,
			};
		}
		opts.projectId = projectId;
	}
	return {
		success: true,
		data: readiness ? { ...data, readiness } : data,
	};
}

/** Handle project delete. */
async function projectDelete(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.post("/api/claude/project/delete", {
		projectId: opts.projectId,
	});
	return { success: true, data };
}

/** Handle project rename. */
async function projectRename(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.newName) return { success: false, error: "Missing --new-name" };
	const data = await client.post("/api/claude/project/rename", {
		projectId: opts.projectId,
		name: opts.newName,
	});
	return { success: true, data };
}

/** Handle project duplicate. */
async function projectDuplicate(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.post(
		"/api/claude/project/duplicate",
		{ projectId: opts.projectId },
		{ timeout: 195_000 }
	);
	return { success: true, data };
}

/** Handle project list. */
async function projectList(client: EditorApiClient): Promise<CLIResult> {
	const data = await client.get("/api/claude/navigator/projects");
	return { success: true, data };
}

/** Handle project info. */
async function projectInfo(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	// Without --project-id it is the project the editor has open, as for the
	// timeline and element commands; `isActive` says whether the one asked
	// for is that project.
	const activeProjectId = await resolveActiveProjectId({ client }).catch(
		() => undefined
	);
	const projectId = opts.projectId ?? activeProjectId;
	if (!projectId) {
		return {
			success: false,
			error:
				"No project is open in the editor; pass --project-id (see `qcut editor project list`)",
		};
	}
	const data =
		opts.full === true
			? await buildProjectJSON(client, projectId)
			: await buildProjectJSONMinimal(client, projectId);
	return {
		success: true,
		data: { ...data, isActive: projectId === activeProjectId },
	};
}

/** Handle project export state. */
async function projectExportState(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const fullState = await buildProjectJSON(client, opts.projectId);
	assertRestrictedMediaExportAllowed({
		mediaItems: fullState.media,
		operation: "project-state",
		scope: "all-media",
	});
	// The timeline (tracks, transitions, track audio, buses) comes from the
	// open editor; a project that is not open says so instead of exporting
	// a state without one.
	try {
		fullState.timeline = await client.get(
			`/api/claude/timeline/${opts.projectId}`
		);
	} catch (error) {
		fullState.timelineUnavailable =
			error instanceof Error ? error.message : String(error);
	}
	const json = JSON.stringify(fullState, null, 2);

	const outputPath =
		opts.output ?? path.join(opts.outputDir, `project-${opts.projectId}.json`);

	const dir = path.dirname(outputPath);
	if (!fs.existsSync(dir)) {
		fs.mkdirSync(dir, { recursive: true });
	}

	fs.writeFileSync(outputPath, json, "utf-8");

	return {
		success: true,
		data: { path: outputPath, size: json.length },
		outputPath,
	};
}

/** Handle project import state. */
function projectImportState(): CLIResult {
	// TODO: Implement import-state (P1) — read project.json and apply to editor
	return {
		success: false,
		error:
			"editor:project:import-state is not yet implemented. Coming in a future release.",
	};
}

/** Handle project reveal — opens the project folder in the OS file manager. */
async function projectReveal(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	let projectId = opts.projectId;
	if (!projectId) {
		try {
			const nav = await client.get<{ activeProjectId: string | null }>(
				"/api/claude/navigator/projects"
			);
			projectId = nav?.activeProjectId ?? undefined;
		} catch {
			// Renderer didn't answer (editor not ready / IPC stuck). Fall through
			// to revealing the parent Projects folder so the command still helps.
		}
	}
	if (!projectId) {
		const data = await client.post("/api/claude/project/reveal-root", {});
		return { success: true, data };
	}
	const data = await client.post(
		`/api/claude/project/${encodeURIComponent(projectId)}/reveal`,
		{}
	);
	return { success: true, data };
}
