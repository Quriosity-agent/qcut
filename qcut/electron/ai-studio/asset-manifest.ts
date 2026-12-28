import { lstat } from "node:fs/promises";
import { runIndependently } from "../claude/handlers/claude-export-handler/task-pool.js";
import { isNodeId } from "./asset-request.js";
import { cleanText, isSafeId } from "./asset-text.js";
import {
	type Entry,
	hasValidSource,
	libraryType,
	type Mirror,
	mirrorPaths,
	readManifest,
	sourceFile,
} from "./sync-library.js";

const MAX_ROWS = 20_000;
const NOT_VIDEO = new Set<unknown>(["image", "audio", "subtitle", "document"]);
// Longer than any folder prefix plus the 255 bytes a filename can have on disk.
const MAX_FILE_LENGTH = 512;
const FILE_CHECKS = 32;

export interface AssetRow extends Entry {
	category: "generated" | "upload";
	/** The mirror file is present with the expected size. */
	available: boolean;
	/** A context ID was present but unusable, which is not the same as absent. */
	uncertain?: boolean;
	nodeId?: string;
	nodeLabel?: string;
	resultIndex?: number;
	runId?: string;
	taskId?: string;
	name?: string;
	label?: string;
	createdAt?: string;
}

export interface AssetManifest {
	title?: string;
	revision?: number;
	rows: AssetRow[];
	/** runKey of each run whose videos are not all known for certain. */
	blockedRuns?: Set<string>;
	/** Rows left out because a required field is malformed. */
	skipped: number;
	media: string;
}

/** Node IDs hold no control characters, so the newline keeps keys distinct. */
export function versionKey({
	nodeId,
	assetId,
}: {
	nodeId?: string;
	assetId: string;
}) {
	return `${nodeId ?? ""}\n${assetId}`;
}

/** Its message is fixed text without paths, so callers may show it. */
export class StudioFilesError extends Error {}

function isMissing(error: unknown) {
	return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}

/** Identifies one run. `null` stands for an ID that is present but unusable. */
export function runKey({
	nodeId,
	runId,
}: {
	nodeId: string | null;
	runId: string | null;
}) {
	return JSON.stringify([nodeId, runId]);
}

/** undefined when absent, null when present but unusable. */
function readField<Value>({
	value,
	accepts,
}: {
	value: unknown;
	accepts: (value: unknown) => value is Value;
}) {
	if (value === undefined || value === null) return;
	return accepts(value) ? value : null;
}

// One UTC format, so equal instants compare equal whatever offset was written.
function cleanDate(value: unknown) {
	if (typeof value !== "string") return;
	const time = Date.parse(value);
	return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

function isIndex(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function readContext(fields: Record<string, unknown>) {
	return {
		nodeId: readField({ value: fields.nodeId, accepts: isNodeId }),
		runId: readField({ value: fields.runId, accepts: isSafeId }),
		taskId: readField({ value: fields.taskId, accepts: isSafeId }),
		resultIndex: readField({
			value: fields.nodeResultIndex,
			accepts: isIndex,
		}),
	};
}

/**
 * The run of a row that may be a video but cannot be compared reliably. Its
 * subtitles must stay unmatched, or they could go to the wrong video.
 */
function blockedRun({ value, row }: { value: unknown; row?: AssetRow }) {
	if (typeof value !== "object" || value === null) return;
	const fields = value as Record<string, unknown>;
	if (NOT_VIDEO.has(fields.type) || (row && !row.uncertain)) return;
	const { nodeId, runId } = readContext(fields);
	if (nodeId === undefined || runId === undefined) return;
	return runKey({ nodeId, runId });
}

function parseRow(value: unknown): AssetRow | undefined {
	if (typeof value !== "object" || value === null) return;
	const entry = value as Entry;
	if (!hasValidSource(entry) || entry.file.length > MAX_FILE_LENGTH) return;
	const { file, type, bytes, sha256, assetId } = entry;
	if (
		type !== "subtitle" &&
		type !== "document" &&
		!libraryType({ file, type })
	)
		return;
	const fields = value as Record<string, unknown>;
	// Older CLI versions left the category out for generated files.
	const { category = "generated" } = fields;
	if (category !== "generated" && category !== "upload") return;
	const context = readContext(fields);
	const uncertain = Object.values(context).includes(null);
	return {
		file,
		type,
		bytes,
		sha256,
		assetId: assetId.toLowerCase(),
		category,
		available: false,
		uncertain: uncertain || undefined,
		nodeId: context.nodeId ?? undefined,
		nodeLabel: cleanText(fields.nodeLabel),
		resultIndex: context.resultIndex ?? undefined,
		runId: context.runId ?? undefined,
		taskId: context.taskId ?? undefined,
		name: cleanText(fields.originalName),
		label: cleanText(fields.resultLabel),
		createdAt: cleanDate(fields.createdAt),
	};
}

// Parents come first, so a link higher up is refused before anything below it.
// A removed media folder only means that nothing is imported.
async function hasFolders({
	chain,
	media,
}: {
	chain: string[];
	media: string;
}) {
	for (const path of chain) {
		let isFolder: boolean;
		try {
			isFolder = (await lstat(path)).isDirectory();
		} catch (error) {
			if (isMissing(error) && path === media) continue;
			if (isMissing(error)) return false;
			throw new StudioFilesError("Could not read the Studio sync folder");
		}
		if (!isFolder)
			throw new StudioFilesError(
				"The Studio sync folder must be a real local folder"
			);
	}
	return true;
}

// File system and JSON errors quote paths and manifest text, so neither the
// message nor a cause is passed on.
async function loadManifest({
	directory,
	cloudProjectId,
}: {
	directory: string;
	cloudProjectId: string;
}) {
	try {
		return await readManifest({ directory, cloudProjectId });
	} catch (error) {
		if (isMissing(error)) return null;
		throw new StudioFilesError(
			"The Studio sync manifest is invalid or unreadable. Sync the canvas again."
		);
	}
}

/** Reads the local mirror only. Returns null until the canvas has synced. */
export async function readAssetManifest(
	mirror: Mirror
): Promise<AssetManifest | null> {
	const { directory, media, chain } = mirrorPaths(mirror);
	if (!(await hasFolders({ chain, media }))) return null;
	const manifest = await loadManifest({
		directory,
		cloudProjectId: mirror.cloudProjectId,
	});
	if (!manifest) return null;
	const { title, revision, entries } = manifest;
	if (entries.length > MAX_ROWS)
		throw new StudioFilesError(
			`The Studio sync manifest has over ${MAX_ROWS} files`
		);

	const rows: AssetRow[] = [];
	const blockedRuns = new Set<string>();
	for (const entry of entries) {
		const row = parseRow(entry);
		if (row) rows.push(row);
		const blocked = blockedRun({ value: entry, row });
		if (blocked) blockedRuns.add(blocked);
	}
	await runIndependently({
		limit: FILE_CHECKS,
		tasks: rows.map((row) => async () => {
			try {
				await sourceFile({ directory, entry: row });
				row.available = true;
			} catch {
				// Missing, linked or incomplete: the row still counts for ambiguity.
			}
		}),
	});
	return {
		title: cleanText(title),
		revision,
		rows,
		blockedRuns: blockedRuns.size ? blockedRuns : undefined,
		skipped: entries.length - rows.length,
		media,
	};
}
