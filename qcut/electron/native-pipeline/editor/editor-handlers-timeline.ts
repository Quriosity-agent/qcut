/**
 * Editor Handlers — Timeline + Editing
 *
 * CLI handlers for editor:timeline:* and editor:editing:* commands.
 * Each handler proxies to the QCut HTTP API via EditorApiClient.
 *
 * @module electron/native-pipeline/editor-handlers-timeline
 */

import type { EditorApiClient } from "../editor/editor-api-client.js";
import {
	TIMELINE_BATCH_CLIENT_TIMEOUT_MS,
	withTimelineBatchTimeoutContext,
} from "../../claude/utils/timeline-batch-deadline.js";
import {
	timelineJobStatus,
	timelineShotSplit,
} from "./editor-handlers-shot-split.js";
import { timelineSnap } from "./editor-handlers-beats.js";
import {
	editingInsertGap,
	snapCommandTimes,
	summarizeFrameAlignment,
} from "./editor-handlers-time-edit.js";
import { timelineReplaceMedia } from "./editor-handlers-replace-media.js";
import type { CLIRunOptions, CLIResult } from "../cli/cli-runner/types.js";
import { resolveJsonInput } from "./editor-api-types.js";
import {
	elementColor,
	elementFilter,
} from "./editor-handlers-element-grade.js";
import { jsonPending } from "../cli/json-output.js";
import { seekPresentedFrame } from "./editor-frame-seek.js";
import { isRecord } from "./editor-timeline-manifest.js";
import { normalizeEditBatch } from "./editor-timeline-edit-plan.js";
import { timelineApplyManifest } from "./editor-timeline-apply.js";
import {
	readColorOption,
	timelineColorLabel,
	timelineSelectByColor,
} from "./editor-handlers-timeline-color.js";

import {
	TRACK_AUDIO_ACTIONS,
	handleAudioMixCommand,
	handleTrackAudioCommand,
} from "./editor-handlers-audio-mix.js";

type ProgressFn = (progress: {
	stage: string;
	percent: number;
	message: string;
}) => void;

const BATCH_LIMIT = 50;
const TIMELINE_ACTIONS = [
	"export",
	"import",
	"apply",
	"add-element",
	"batch-add",
	"update-element",
	"replace-media",
	"batch-update",
	"delete-element",
	"batch-delete",
	"split",
	"move",
	"arrange",
	"select",
	"color-label",
	"get-selection",
	"clear-selection",
	"play",
	"pause",
	"toggle-play",
	"seek",
] as const;

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

/** Dispatch timeline and editing sub-commands to their handlers. */
export async function handleTimelineEditingCommand(
	client: EditorApiClient,
	options: CLIRunOptions,
	onProgress: ProgressFn
): Promise<CLIResult> {
	const parts = options.command.split(":");
	const module = parts[1];
	const action = parts.slice(2).join(":");

	try {
		if (module === "timeline") {
			const guarded = ["apply", "update-element", "batch-update"].includes(
				action
			);
			if (!guarded && options.ifRevision !== undefined)
				return {
					success: false,
					error: "This timeline command does not support --if-revision",
				};
			if (
				!guarded &&
				options.dryRun &&
				!["snap", "shot-split"].includes(action)
			)
				return {
					success: false,
					error: "This timeline command does not support --dry-run",
				};
			return await dispatchTimeline(client, action, options);
		}
		if (module === "editing") {
			return await dispatchEditing(client, action, options, onProgress);
		}
		if (module === "track") {
			return await dispatchTrack(client, action, options);
		}
		if (module === "mix") {
			const projectId = await resolveProjectId(client, options);
			if (!projectId) {
				return {
					success: false,
					error: "No active project; pass --project-id",
				};
			}
			return await handleAudioMixCommand({ client, projectId, opts: options });
		}
		if (module === "element" && action === "patch") {
			const projectId = await resolveProjectId(client, options);
			return timelineUpdateElement(client, { ...options, projectId });
		}
		if (module === "element" && action === "color") {
			const projectId = await resolveProjectId(client, options);
			return elementColor(client, { ...options, projectId });
		}
		if (module === "element" && action === "filter") {
			const projectId = await resolveProjectId(client, options);
			return elementFilter(client, { ...options, projectId });
		}
		return { success: false, error: `Unknown module: ${module}` };
	} catch (err) {
		return {
			success: false,
			error: err instanceof Error ? err.message : String(err),
		};
	}
}

async function resolveProjectId(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<string | undefined> {
	if (opts.projectId) return opts.projectId;
	const navigator = await client.get<{ activeProjectId?: string | null }>(
		"/api/claude/navigator/projects"
	);
	return navigator.activeProjectId ?? undefined;
}

async function dispatchTrack(
	client: EditorApiClient,
	action: string,
	opts: CLIRunOptions
): Promise<CLIResult> {
	const projectId = await resolveProjectId(client, opts);
	if (!projectId) {
		return { success: false, error: "No active project; pass --project-id" };
	}
	const basePath = `/api/claude/timeline/${encodeURIComponent(projectId)}`;

	if (TRACK_AUDIO_ACTIONS.has(action)) {
		return handleTrackAudioCommand({ client, action, projectId, opts });
	}

	if (action === "list") {
		const timeline = await client.get<{
			tracks: Array<{
				id?: string;
				index: number;
				name: string;
				type: string;
				isMain?: boolean;
				colorLabel?: string;
				elements: unknown[];
			}>;
		}>(basePath);
		return {
			success: true,
			data: {
				projectId,
				tracks: timeline.tracks.map((track, index) => ({
					id: track.id,
					index,
					name: track.name,
					type: track.type,
					isMain: track.isMain,
					...(track.colorLabel ? { colorLabel: track.colorLabel } : {}),
					elementCount: track.elements.length,
				})),
			},
		};
	}

	// "none" clears a track colour; anything else must be a label.
	const trackColor =
		opts.color?.trim().toLowerCase() === "none"
			? { colorLabel: null }
			: readColorOption(opts.color);
	if ("error" in trackColor && trackColor.error) {
		return { success: false, error: `${trackColor.error}, or none` };
	}
	const colorBody =
		opts.color === undefined ? {} : { colorLabel: trackColor.colorLabel };

	if (action === "create") {
		if (!opts.trackType) return { success: false, error: "Missing --type" };
		const data = await client.post(`${basePath}/tracks`, {
			type: opts.trackType,
			name: opts.trackName,
			index: opts.index,
			...colorBody,
		});
		return { success: true, data };
	}

	if (action === "update") {
		if (!opts.trackId) return { success: false, error: "Missing --track-id" };
		if (opts.lock && opts.unlock) {
			return { success: false, error: "Pass --lock or --unlock, not both" };
		}
		if (opts.hide && opts.unhide) {
			return { success: false, error: "Pass --hide or --unhide, not both" };
		}
		const switches = {
			...(opts.lock ? { locked: true } : opts.unlock ? { locked: false } : {}),
			...(opts.hide ? { hidden: true } : opts.unhide ? { hidden: false } : {}),
		};
		if (
			opts.index === undefined &&
			!opts.trackName?.trim() &&
			opts.color === undefined &&
			Object.keys(switches).length === 0
		) {
			return {
				success: false,
				error:
					"Pass --index, --name, --color, --lock/--unlock or --hide/--unhide",
			};
		}
		const data = await client.patch(
			`${basePath}/tracks/${encodeURIComponent(opts.trackId)}`,
			{ index: opts.index, name: opts.trackName, ...colorBody, ...switches }
		);
		return { success: true, data };
	}

	if (action === "move") {
		if (!opts.trackId) return { success: false, error: "Missing --track-id" };
		const targets = [
			opts.index !== undefined,
			opts.above !== undefined,
			opts.below !== undefined,
		].filter(Boolean).length;
		if (targets !== 1) {
			return {
				success: false,
				error:
					"Give exactly one of --index, --above <trackId> or --below <trackId>",
			};
		}
		// The answer carries the track's resulting `index` and the whole order.
		const data = await client.patch(
			`${basePath}/tracks/${encodeURIComponent(opts.trackId)}`,
			opts.above !== undefined
				? { aboveTrackId: opts.above }
				: opts.below !== undefined
					? { belowTrackId: opts.below }
					: { index: opts.index }
		);
		return { success: true, data };
	}

	if (action === "delete") {
		if (!opts.trackId) return { success: false, error: "Missing --track-id" };
		const data = await client.delete(
			`${basePath}/tracks/${encodeURIComponent(opts.trackId)}`,
			{ force: opts.force === true, ripple: opts.ripple === true }
		);
		return { success: true, data };
	}

	return {
		success: false,
		error: `Unknown track action: ${action}. Available: list, create, update, move, delete, audio-get, audio-set, audio-automation, mute, solo`,
	};
}

// ---------------------------------------------------------------------------
// Timeline dispatcher
// ---------------------------------------------------------------------------

/** Handle dispatch timeline. */
async function dispatchTimeline(
	client: EditorApiClient,
	action: string,
	opts: CLIRunOptions
): Promise<CLIResult> {
	switch (action) {
		case "export":
			return timelineExport(client, opts);
		case "import":
			return timelineImport(client, opts);
		case "apply":
			return timelineApplyManifest(client, opts);
		case "add-element":
			return timelineAddElement(client, opts);
		case "batch-add":
			return timelineBatchAdd(client, opts);
		case "update-element":
			return timelineUpdateElement(client, opts);
		case "replace-media":
			return timelineReplaceMedia(client, opts);
		case "batch-update":
			return timelineBatchUpdate(client, opts);
		case "delete-element":
			return timelineDeleteElement(client, opts);
		case "batch-delete":
			return timelineBatchDelete(client, opts);
		case "split":
			return timelineSplit(client, opts);
		case "snap":
			return timelineSnap(client, opts);
		case "shot-split":
			return timelineShotSplit(client, opts);
		case "job-status":
			return timelineJobStatus(client, opts);
		case "move":
			return timelineMove(client, opts);
		case "arrange":
			return timelineArrange(client, opts);
		case "select":
			return opts.color
				? timelineSelectByColor(client, opts)
				: timelineSelect(client, opts);
		case "color-label":
			return timelineColorLabel(client, opts);
		case "get-selection":
			return timelineGetSelection(client, opts);
		case "clear-selection":
			return timelineClearSelection(client, opts);
		case "play":
			return timelinePlayback(client, opts, "play");
		case "pause":
			return timelinePlayback(client, opts, "pause");
		case "toggle-play":
			return timelinePlayback(client, opts, "toggle");
		case "seek":
			return timelineSeek(client, opts);
		case "info":
			return timelineInfo(client, opts);
		case "add-clip":
			return timelineAddClip(client, opts);
		case "trim":
			return timelineTrim(client, opts);
		default:
			return {
				success: false,
				error: `Unknown timeline action: ${action}. Available: ${TIMELINE_ACTIONS.join(", ")}, info, add-clip, trim`,
			};
	}
}

// ---------------------------------------------------------------------------
// Timeline read/export
// ---------------------------------------------------------------------------

/** Handle timeline export. */
async function timelineExport(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	// A read: without --project-id it is the project the editor has open.
	const projectId = await resolveProjectId(client, opts);
	if (!projectId) {
		return { success: false, error: "No active project; pass --project-id" };
	}

	const query: Record<string, string> = {};
	const fmt = opts.outputFormat ?? opts.mode;
	if (
		opts.timelineSummary ||
		opts.timelineFields !== undefined ||
		fmt === "summary"
	) {
		if (fmt && fmt !== "json" && fmt !== "summary") {
			return { success: false, error: "Timeline summaries require JSON" };
		}
		const summary = await client.get<{ format?: string }>(
			`/api/claude/timeline/${encodeURIComponent(projectId)}`,
			{
				format: "summary",
				...(opts.timelineFields !== undefined
					? { fields: opts.timelineFields }
					: {}),
			}
		);
		if (summary.format !== "qcut-timeline-summary") {
			return {
				success: false,
				error: "This editor does not support timeline summaries",
			};
		}
		return { success: true, data: summary };
	}
	if (fmt) query.format = fmt;

	const data = await client.get(
		`/api/claude/timeline/${projectId}`,
		Object.keys(query).length > 0 ? query : undefined
	);
	if (fmt && fmt !== "json") return { success: true, data };
	// Which clips start or end between frames, so a script can tell before
	// it exports; `timeline apply` reads past it.
	const frameAlignment = summarizeFrameAlignment({
		timeline: data as Parameters<typeof summarizeFrameAlignment>[0]["timeline"],
	});
	const timeline = {
		...(data as Record<string, unknown>),
		...(frameAlignment ? { frameAlignment } : {}),
	};
	// The buses and master ride along so the export can be applied back as a
	// whole timeline (tracks already carry their own `audio`).
	try {
		const mix = await client.get<{ master: unknown; buses: unknown[] }>(
			`/api/claude/mix/${encodeURIComponent(projectId)}`
		);
		return {
			success: true,
			data: { ...timeline, mix: { master: mix.master, buses: mix.buses } },
		};
	} catch {
		// An editor without the mixer route still exports its timeline.
		return { success: true, data: timeline };
	}
}

/** Handle timeline import. */
async function timelineImport(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const raw = opts.data ?? opts.input;
	if (!raw)
		return {
			success: false,
			error: "Missing --data (JSON, markdown, @file, or - for stdin)",
		};

	// If starts with @ or -, use resolveJsonInput for file/stdin
	// Otherwise try parsing as JSON; if that fails, treat as raw markdown
	let payload: unknown;
	if (raw.startsWith("@") || raw === "-") {
		try {
			payload = await resolveJsonInput(raw);
		} catch {
			// File might be markdown, read raw
			const fs = await import("fs");
			const content = raw.startsWith("@")
				? fs.readFileSync(raw.slice(1), "utf-8")
				: raw;
			payload = content;
		}
	} else {
		try {
			payload = JSON.parse(raw);
		} catch {
			payload = raw; // treat as markdown string
		}
	}

	const body: Record<string, unknown> = { data: payload };
	const fmt = opts.outputFormat ?? opts.mode;
	if (fmt) body.format = fmt;
	if (opts.replace) body.replace = true;

	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/import`,
		body
	);
	return { success: true, data };
}

// ---------------------------------------------------------------------------
// Timeline element CRUD
// ---------------------------------------------------------------------------

/** Handle timeline add element. */
async function timelineAddElement(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const raw = opts.data ?? opts.input;
	if (!raw)
		return {
			success: false,
			error: "Missing --data (JSON element definition)",
		};

	const element = await resolveJsonInput(raw);
	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/elements`,
		element
	);
	return { success: true, data };
}

/** Handle timeline batch add. */
async function timelineBatchAdd(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elements)
		return {
			success: false,
			error: "Missing --elements (JSON array or @file.json)",
		};

	const parsed = await resolveJsonInput(opts.elements);
	const elements = Array.isArray(parsed)
		? parsed
		: (parsed as { elements?: unknown[] }).elements;
	if (!Array.isArray(elements))
		return { success: false, error: "--elements must be a JSON array" };
	if (elements.length > BATCH_LIMIT)
		return {
			success: false,
			error: `Batch limit: ${BATCH_LIMIT} elements (got ${elements.length})`,
		};

	// Validate trackId is present on each element
	for (const el of elements) {
		if (typeof el !== "object" || el === null || !el.trackId) {
			return {
				success: false,
				error:
					"Each element must be an object with 'trackId'. Use editor:timeline:export to find track IDs.",
			};
		}
	}

	return sendBatch({ client, opts, body: { elements }, method: "post" });
}

async function sendBatch({
	client,
	opts,
	body,
	method,
}: {
	client: EditorApiClient;
	opts: CLIRunOptions;
	body: Record<string, unknown>;
	method: "post" | "patch" | "delete";
}): Promise<CLIResult> {
	try {
		const data = await client[method](
			`/api/claude/timeline/${encodeURIComponent(opts.projectId ?? "")}/elements/batch`,
			body,
			{
				timeout:
					opts.timeout === undefined
						? TIMELINE_BATCH_CLIENT_TIMEOUT_MS
						: Number(opts.timeout) * 1000,
			}
		);
		return { success: true, data };
	} catch (error) {
		throw withTimelineBatchTimeoutContext({ error });
	}
}

/** Handle timeline update element. */
async function timelineUpdateElement(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };

	const raw = opts.changes ?? opts.set ?? opts.data;
	if (!raw)
		return {
			success: false,
			error: "Missing --changes (JSON object)",
		};

	const changes = await resolveJsonInput(raw);
	if (opts.dryRun || opts.ifRevision !== undefined) {
		if (!isRecord(changes) || Object.hasOwn(changes, "elementId"))
			return {
				success: false,
				error: "Provide changes as an object without elementId",
			};
		return guardedEditBatch({
			client,
			opts,
			updates: [{ elementId: opts.elementId, ...changes }],
		});
	}
	const data = await client.patch(
		`/api/claude/timeline/${opts.projectId}/elements/${opts.elementId}`,
		changes
	);
	return { success: true, data };
}

function guardedEditBatch({
	client,
	opts,
	updates,
}: {
	client: EditorApiClient;
	opts: CLIRunOptions;
	updates: unknown[];
}) {
	return timelineApplyManifest(client, {
		...opts,
		manifest: JSON.stringify({
			tracks: [],
			updates: normalizeEditBatch({ updates }),
		}),
	});
}

/** Handle timeline batch update. */
async function timelineBatchUpdate(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const raw = opts.updates ?? opts.data;
	if (!raw)
		return {
			success: false,
			error: "Missing --updates (JSON array or @file.json)",
		};

	const parsed = await resolveJsonInput(raw);
	const updates = Array.isArray(parsed)
		? parsed
		: isRecord(parsed)
			? parsed.updates
			: undefined;
	if (!Array.isArray(updates))
		return { success: false, error: "--updates must be a JSON array" };
	if (updates.length > BATCH_LIMIT)
		return {
			success: false,
			error: `Batch limit: ${BATCH_LIMIT} updates (got ${updates.length})`,
		};

	if (opts.dryRun || opts.ifRevision !== undefined)
		return guardedEditBatch({ client, opts, updates });

	return sendBatch({ client, opts, body: { updates }, method: "patch" });
}

/** Handle timeline delete element. */
async function timelineDeleteElement(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };

	const data = await client.delete(
		`/api/claude/timeline/${opts.projectId}/elements/${opts.elementId}`
	);
	return { success: true, data };
}

/** Handle timeline batch delete. */
async function timelineBatchDelete(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	// `--cuts` is what the docs used to name it (N17); both are read.
	const input = opts.elements ?? opts.cuts;
	if (!input)
		return {
			success: false,
			error: "Missing --elements (JSON array or @file.json)",
		};

	const parsed = await resolveJsonInput(input);
	let elements = Array.isArray(parsed)
		? parsed
		: (parsed as { elements?: unknown[] }).elements;
	if (!Array.isArray(elements))
		return { success: false, error: "--elements must be a JSON array" };
	if (elements.length > BATCH_LIMIT)
		return {
			success: false,
			error: `Batch limit: ${BATCH_LIMIT} elements (got ${elements.length})`,
		};

	// If plain string IDs, resolve trackId from current timeline
	if (elements.length > 0 && typeof elements[0] === "string") {
		const timeline = await client.get<{
			tracks: Array<{
				id: string;
				elements: Array<{ id: string }>;
			}>;
		}>(`/api/claude/timeline/${opts.projectId}`);
		elements = (elements as string[]).map((id) => {
			for (const track of timeline.tracks) {
				if (track.elements.some((e) => e.id === id)) {
					return { trackId: track.id, elementId: id };
				}
			}
			return { trackId: "", elementId: id };
		});
	}

	const body: Record<string, unknown> = { elements };
	if (opts.ripple) body.ripple = true;

	return sendBatch({ client, opts, body: body, method: "delete" });
}

// ---------------------------------------------------------------------------
// Timeline manipulation
// ---------------------------------------------------------------------------

/** Handle timeline split. */
async function timelineSplit(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };
	if (opts.splitTime === undefined || Number.isNaN(opts.splitTime))
		return { success: false, error: "Missing or invalid --split-time" };

	const { times, snapped } = await snapCommandTimes({
		client,
		opts,
		times: { splitTime: opts.splitTime },
	});
	const body: Record<string, unknown> = { splitTime: times.splitTime };
	if (opts.mode) body.mode = opts.mode;

	const data = await client.post<Record<string, unknown>>(
		`/api/claude/timeline/${opts.projectId}/elements/${opts.elementId}/split`,
		body
	);
	return { success: true, data: snapped ? { ...data, snapped } : data };
}

/** Handle timeline move. */
async function timelineMove(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };

	// The command's flag is --time (seekTime); reading startTime alone once
	// dropped the requested position, so the move only ever changed tracks.
	const { time: targetTime, error: timeError } = readTimeFlag(
		opts.seekTime ?? opts.startTime
	);
	if (timeError) return { success: false, error: timeError };

	const hasTargetTime = targetTime !== undefined;
	if (!opts.toTrack && !hasTargetTime) {
		return {
			success: false,
			error: "Give --time, --to-track, or both",
		};
	}
	// Omitting the track keeps the element on its own; omitting the time keeps
	// it where it is on the new track.
	const { times, snapped } = await snapCommandTimes({
		client,
		opts,
		times: { newStartTime: targetTime },
	});
	const body: Record<string, unknown> = {};
	if (opts.toTrack) body.toTrackId = opts.toTrack;
	if (hasTargetTime) body.newStartTime = times.newStartTime;

	const data = await client.post<Record<string, unknown>>(
		`/api/claude/timeline/${opts.projectId}/elements/${opts.elementId}/move`,
		body
	);
	return {
		success: true,
		data: snapped && hasTargetTime ? { ...data, snapped } : data,
	};
}

/**
 * `--time` as seconds. The parsers pass text that is not a number through
 * unchanged, so "15oops" is refused here instead of being read as 15.
 */
function readTimeFlag(value: number | string | undefined): {
	time?: number;
	error?: string;
} {
	if (value === undefined) return {};
	const time =
		typeof value === "string"
			? value.trim() === ""
				? Number.NaN
				: Number(value)
			: value;
	if (Number.isFinite(time) && time >= 0) return { time };
	return {
		error: `--time must be a number of seconds, 0 or more (got "${value}")`,
	};
}

/** Handle timeline arrange. */
async function timelineArrange(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.trackId) return { success: false, error: "Missing --track-id" };
	if (!opts.mode)
		return {
			success: false,
			error: "Missing --mode (sequential, spaced, or manual)",
		};

	const validModes = ["sequential", "spaced", "manual"];
	if (!validModes.includes(opts.mode))
		return {
			success: false,
			error: `Invalid --mode: ${opts.mode}. Must be: ${validModes.join(", ")}`,
		};

	const body: Record<string, unknown> = {
		trackId: opts.trackId,
		mode: opts.mode,
	};
	if (opts.gap !== undefined) body.gap = opts.gap;
	if (opts.startTime !== undefined) body.startOffset = opts.startTime;

	// For manual mode, parse order from --data
	if (opts.mode === "manual" && opts.data) {
		const parsed = await resolveJsonInput(opts.data);
		if (Array.isArray(parsed)) {
			body.order = parsed;
		} else if (
			typeof parsed === "object" &&
			parsed !== null &&
			"order" in parsed
		) {
			body.order = (parsed as { order: unknown }).order;
		}
	}

	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/arrange`,
		body
	);
	return { success: true, data };
}

/** Handle timeline select. */
async function timelineSelect(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elements)
		return {
			success: false,
			error: "Missing --elements (JSON array of {trackId, elementId})",
		};

	const parsed = await resolveJsonInput(opts.elements);
	const elements = Array.isArray(parsed) ? parsed : undefined;
	if (!elements)
		return { success: false, error: "--elements must be a JSON array" };

	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/selection`,
		{ elements }
	);
	return { success: true, data };
}

/** Handle timeline get selection. */
async function timelineGetSelection(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.get(
		`/api/claude/timeline/${opts.projectId}/selection`
	);
	return { success: true, data };
}

/** Handle timeline clear selection. */
async function timelineClearSelection(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.delete(
		`/api/claude/timeline/${opts.projectId}/selection`
	);
	return { success: true, data };
}

/** Handle timeline playback. */
async function timelinePlayback(
	client: EditorApiClient,
	opts: CLIRunOptions,
	action: "play" | "pause" | "toggle"
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/playback`,
		{ action }
	);
	return { success: true, data };
}

/** Handle timeline seek. */
async function timelineSeek(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const { time: seekTime, error: timeError } = readTimeFlag(
		opts.seekTime ?? opts.startTime
	);
	if (timeError) return { success: false, error: timeError };
	if (opts.seekFrame !== undefined || opts.waitReady || opts.output) {
		return seekPresentedFrame({
			client,
			projectId: opts.projectId,
			opts,
			seconds: seekTime,
		});
	}
	if (seekTime === undefined) {
		return { success: false, error: "Missing --time" };
	}

	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/playback`,
		{ action: "seek", time: seekTime }
	);
	return { success: true, data };
}

// ---------------------------------------------------------------------------
// Timeline info / add-clip / trim (unified JSON API)
// ---------------------------------------------------------------------------

/** Handle timeline info. */
async function timelineInfo(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	// A read: without --project-id it is the project the editor has open.
	const projectId = await resolveProjectId(client, opts);
	if (!projectId) {
		return { success: false, error: "No active project; pass --project-id" };
	}
	const data = await client.get(
		`/api/claude/timeline/${encodeURIComponent(projectId)}`
	);
	return { success: true, data };
}

/** Handle timeline add clip. */
async function timelineAddClip(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.mediaId) return { success: false, error: "Missing --media-id" };

	const body: Record<string, unknown> = {
		type: "media",
		sourceId: opts.mediaId,
	};
	if (opts.trackId) body.trackId = opts.trackId;
	if (opts.startTime !== undefined) body.startTime = opts.startTime;

	const data = await client.post(
		`/api/claude/timeline/${encodeURIComponent(opts.projectId)}/elements`,
		body
	);
	return { success: true, data };
}

/** Handle timeline trim. */
async function timelineTrim(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };
	if (opts.startTime === undefined && opts.endTime === undefined) {
		return {
			success: false,
			error: "Missing --start-time and/or --end-time",
		};
	}
	if (opts.startTime !== undefined && !Number.isFinite(opts.startTime)) {
		return { success: false, error: "--start-time must be a finite number" };
	}
	if (opts.endTime !== undefined && !Number.isFinite(opts.endTime)) {
		return { success: false, error: "--end-time must be a finite number" };
	}
	if (
		opts.startTime !== undefined &&
		opts.endTime !== undefined &&
		opts.startTime >= opts.endTime
	) {
		return {
			success: false,
			error: "--start-time must be less than --end-time",
		};
	}

	const { times, snapped } = await snapCommandTimes({
		client,
		opts,
		times: { startTime: opts.startTime, endTime: opts.endTime },
	});
	if (
		times.startTime !== undefined &&
		times.endTime !== undefined &&
		times.startTime >= times.endTime
	) {
		return {
			success: false,
			error: `--snap-frames puts both edges on ${times.startTime} s, which leaves no clip`,
		};
	}
	const changes: Record<string, unknown> = {};
	if (times.startTime !== undefined) changes.startTime = times.startTime;
	if (times.endTime !== undefined) changes.endTime = times.endTime;

	const data = await client.patch<Record<string, unknown>>(
		`/api/claude/timeline/${encodeURIComponent(opts.projectId)}/elements/${encodeURIComponent(opts.elementId)}`,
		changes
	);
	return { success: true, data: snapped ? { ...data, snapped } : data };
}

// ---------------------------------------------------------------------------
// Editing dispatcher
// ---------------------------------------------------------------------------

/** Handle dispatch editing. */
async function dispatchEditing(
	client: EditorApiClient,
	action: string,
	opts: CLIRunOptions,
	onProgress: ProgressFn
): Promise<CLIResult> {
	switch (action) {
		case "batch-cuts":
			return editingBatchCuts(client, opts);
		case "delete-range":
			return editingDeleteRange(client, opts);
		case "insert-gap":
			return editingInsertGap(client, opts);
		case "auto-edit":
			return editingAutoEdit(client, opts, onProgress);
		case "auto-edit-status":
			return editingAutoEditStatus(client, opts);
		case "auto-edit-list":
			return editingAutoEditList(client, opts);
		case "suggest-cuts":
			return editingSuggestCuts(client, opts, onProgress);
		case "suggest-status":
			return editingSuggestStatus(client, opts);
		default:
			return {
				success: false,
				error: `Unknown editing action: ${action}`,
			};
	}
}

// ---------------------------------------------------------------------------
// Editing — Cuts & Range
// ---------------------------------------------------------------------------

/** Handle editing batch cuts. */
async function editingBatchCuts(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };
	if (!opts.cuts)
		return {
			success: false,
			error: "Missing --cuts (JSON array of {start, end})",
		};

	const parsed = await resolveJsonInput(opts.cuts);
	if (!Array.isArray(parsed))
		return { success: false, error: "--cuts must be a JSON array" };

	const body: Record<string, unknown> = {
		elementId: opts.elementId,
		cuts: parsed,
	};
	if (opts.ripple) body.ripple = true;

	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/cuts`,
		body
	);
	return { success: true, data };
}

/** Handle editing delete range. */
async function editingDeleteRange(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (opts.startTime === undefined)
		return { success: false, error: "Missing --start-time" };
	if (opts.endTime === undefined)
		return { success: false, error: "Missing --end-time" };
	if (opts.startTime >= opts.endTime)
		return {
			success: false,
			error: "--start-time must be less than --end-time",
		};

	const { times, snapped } = await snapCommandTimes({
		client,
		opts,
		times: { startTime: opts.startTime, endTime: opts.endTime },
	});
	if ((times.startTime as number) >= (times.endTime as number)) {
		return {
			success: false,
			error: `--snap-frames puts both ends of the range on ${times.startTime} s, which leaves nothing to delete`,
		};
	}
	const body: Record<string, unknown> = {
		startTime: times.startTime,
		endTime: times.endTime,
	};

	if (opts.trackId) {
		body.trackIds = opts.trackId.split(",").map((s) => s.trim());
	}
	// The editor ripples by default; only --no-ripple turns it off.
	if (opts.noRipple) body.ripple = false;
	else if (opts.ripple) body.ripple = true;
	if (opts.crossTrackRipple) body.crossTrackRipple = true;
	if (opts.keepAutomation) body.keepAutomation = true;

	const data = await client.delete<Record<string, unknown>>(
		`/api/claude/timeline/${opts.projectId}/range`,
		body
	);
	return { success: true, data: snapped ? { ...data, snapped } : data };
}

// ---------------------------------------------------------------------------
// Editing — Auto-Edit
// ---------------------------------------------------------------------------

/** Handle editing auto edit. */
async function editingAutoEdit(
	client: EditorApiClient,
	opts: CLIRunOptions,
	onProgress: ProgressFn
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.elementId) return { success: false, error: "Missing --element-id" };
	if (!opts.mediaId) return { success: false, error: "Missing --media-id" };

	const body: Record<string, unknown> = {
		elementId: opts.elementId,
		mediaId: opts.mediaId,
	};
	if (opts.removeFillers) body.removeFillers = true;
	if (opts.removeSilences) body.removeSilences = true;
	if (opts.dryRun) body.dryRun = true;
	if (opts.provider) body.provider = opts.provider;
	if (opts.language) body.language = opts.language;
	if (opts.threshold !== undefined) body.silenceThreshold = opts.threshold;

	// Async mode with polling
	if (opts.poll) {
		const startResult = await client.post<{ jobId: string }>(
			`/api/claude/timeline/${opts.projectId}/auto-edit/start`,
			body
		);

		if (opts.json) jsonPending(startResult.jobId);
		onProgress({
			stage: "polling",
			percent: 0,
			message: `Auto-edit job ${startResult.jobId} started...`,
		});

		const result = await client.pollJob(
			`/api/claude/timeline/${opts.projectId}/auto-edit/jobs/${startResult.jobId}`,
			{
				debugTrace: opts.debugTrace === true,
				interval: (opts.pollInterval ?? 3) * 1000,
				timeout: (opts.timeout ?? 300) * 1000,
				onProgress: (job) => {
					onProgress({
						stage: "polling",
						percent: job.progress ?? 0,
						message: job.message ?? `Status: ${job.status}`,
					});
				},
			}
		);

		return { success: true, data: result };
	}

	// Sync mode
	const data = await client.post(
		`/api/claude/timeline/${opts.projectId}/auto-edit`,
		body
	);
	return { success: true, data };
}

/** Handle editing auto edit status. */
async function editingAutoEditStatus(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.jobId) return { success: false, error: "Missing --job-id" };

	const data = await client.get(
		`/api/claude/timeline/${opts.projectId}/auto-edit/jobs/${opts.jobId}`
	);
	return { success: true, data };
}

/** Handle editing auto edit list. */
async function editingAutoEditList(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };

	const data = await client.get(
		`/api/claude/timeline/${opts.projectId}/auto-edit/jobs`
	);
	return { success: true, data };
}

// ---------------------------------------------------------------------------
// Editing — Suggest Cuts
// ---------------------------------------------------------------------------

/** Handle editing suggest cuts. */
async function editingSuggestCuts(
	client: EditorApiClient,
	opts: CLIRunOptions,
	onProgress: ProgressFn
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.mediaId) return { success: false, error: "Missing --media-id" };

	const body: Record<string, unknown> = { mediaId: opts.mediaId };
	if (opts.provider) body.provider = opts.provider;
	if (opts.language) body.language = opts.language;
	if (opts.threshold !== undefined) body.sceneThreshold = opts.threshold;
	if (opts.includeFillers) body.includeFillers = true;
	if (opts.includeSilences) body.includeSilences = true;
	if (opts.includeScenes) body.includeScenes = true;

	// Note: suggest-cuts lives under /analyze/ on the server
	if (opts.poll) {
		const startResult = await client.post<{ jobId: string }>(
			`/api/claude/analyze/${opts.projectId}/suggest-cuts/start`,
			body
		);

		if (opts.json) jsonPending(startResult.jobId);
		onProgress({
			stage: "polling",
			percent: 0,
			message: `Suggest-cuts job ${startResult.jobId} started...`,
		});

		const result = await client.pollJob(
			`/api/claude/analyze/${opts.projectId}/suggest-cuts/jobs/${startResult.jobId}`,
			{
				interval: (opts.pollInterval ?? 3) * 1000,
				timeout: (opts.timeout ?? 300) * 1000,
				onProgress: (job) => {
					onProgress({
						stage: "polling",
						percent: job.progress ?? 0,
						message: job.message ?? `Status: ${job.status}`,
					});
				},
			}
		);

		return { success: true, data: result };
	}

	// Sync mode
	const data = await client.post(
		`/api/claude/analyze/${opts.projectId}/suggest-cuts`,
		body
	);
	return { success: true, data };
}

/** Handle editing suggest status. */
async function editingSuggestStatus(
	client: EditorApiClient,
	opts: CLIRunOptions
): Promise<CLIResult> {
	if (!opts.projectId) return { success: false, error: "Missing --project-id" };
	if (!opts.jobId) return { success: false, error: "Missing --job-id" };

	const data = await client.get(
		`/api/claude/analyze/${opts.projectId}/suggest-cuts/jobs/${opts.jobId}`
	);
	return { success: true, data };
}
