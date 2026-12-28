import { basename } from "node:path";
import { type AssetRow, runKey, versionKey } from "./asset-manifest.js";
import type { StudioSubtitle } from "./contract.js";

const EXTENSION = /\.(?:srt|vtt|ass|ssa|sbv|ttml|lrc|txt)$/;
const REPAIR_SUFFIX = / \(\d+\)$/;
const TRUSTED_STEM = /^subtitles?-(.+)$/;
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?$/;
const ROLE_ORDER = { source: 0, translation: 1, unknown: 2 };

function describeRole({
	name,
	file,
	assetId,
}: Pick<AssetRow, "name" | "file" | "assetId">): Pick<
	StudioSubtitle,
	"role" | "language"
> {
	const stem = (name ?? basename(file))
		.trim()
		.toLowerCase()
		.replace(EXTENSION, "")
		.replace(REPAIR_SUFFIX, "");
	const shortId = "-" + assetId.slice(0, 8);
	const label = stem.endsWith(shortId)
		? stem.slice(0, -shortId.length).replace(REPAIR_SUFFIX, "")
		: stem;
	const kind = TRUSTED_STEM.exec(label)?.[1].replaceAll("_", "-");
	if (kind === "source") return { role: "source" };
	if (!kind || !LANGUAGE_TAG.test(kind)) return { role: "unknown" };
	return {
		role: "translation",
		language: Intl.getCanonicalLocales(kind)[0],
	};
}

function toSubtitle(row: AssetRow): StudioSubtitle {
	return {
		assetId: row.assetId,
		file: row.file,
		...describeRole(row),
		available: row.available,
		...(row.nodeId === undefined ? {} : { nodeId: row.nodeId }),
		...(row.runId === undefined ? {} : { runId: row.runId }),
	};
}

function compareText(left: string, right: string) {
	if (left === right) return 0;
	return left < right ? -1 : 1;
}

function compareSubtitles(left: StudioSubtitle, right: StudioSubtitle) {
	return (
		ROLE_ORDER[left.role] - ROLE_ORDER[right.role] ||
		compareText(left.language ?? "", right.language ?? "") ||
		compareText(left.file, right.file) ||
		compareText(left.assetId, right.assetId) ||
		compareText(left.nodeId ?? "", right.nodeId ?? "") ||
		compareText(left.runId ?? "", right.runId ?? "")
	);
}

/** Repeated manifest rows describe one sidecar, so list it once. */
function sortUnique(subtitles: StudioSubtitle[]) {
	const unique: StudioSubtitle[] = [];
	for (const subtitle of subtitles.sort(compareSubtitles)) {
		const previous = unique.at(-1);
		if (!previous || compareSubtitles(previous, subtitle) !== 0)
			unique.push(subtitle);
	}
	return unique;
}

function runOf({ nodeId, runId }: Pick<AssetRow, "nodeId" | "runId">) {
	return nodeId && runId ? runKey({ nodeId, runId }) : undefined;
}

/** An unusable ID (null) may stand for any node or run, this one included. */
function isBlocked({
	row,
	blockedRuns,
}: {
	row: AssetRow;
	blockedRuns: Set<string>;
}) {
	const nodeId = row.nodeId ?? null;
	const runId = row.runId ?? null;
	return (
		row.uncertain ||
		blockedRuns.has(runKey({ nodeId, runId })) ||
		blockedRuns.has(runKey({ nodeId, runId: null })) ||
		blockedRuns.has(runKey({ nodeId: null, runId })) ||
		blockedRuns.has(runKey({ nodeId: null, runId: null }))
	);
}

function agrees<Value>(left: Value | undefined, right: Value | undefined) {
	return left === undefined || right === undefined || left === right;
}

function findVideo({
	subtitle,
	videos,
}: {
	subtitle: AssetRow;
	videos: AssetRow[];
}) {
	let match: string | undefined;
	for (const video of videos) {
		if (
			!agrees(video.taskId, subtitle.taskId) ||
			!agrees(video.resultIndex, subtitle.resultIndex)
		)
			continue;
		const key = versionKey(video);
		if (match !== undefined && match !== key) return;
		match = key;
	}
	return match;
}

/**
 * Links subtitle sidecars to the one video they can belong to. Missing videos
 * still count as candidates, so a partial sync cannot create a false match.
 */
export function matchSubtitles({
	rows,
	blockedRuns = new Set(),
}: {
	rows: AssetRow[];
	blockedRuns?: Set<string>;
}): {
	byVersion: Map<string, StudioSubtitle[]>;
	unmatched: StudioSubtitle[];
} {
	const videosByRun = new Map<string, AssetRow[]>();
	const digests = new Map<string, string>();
	const conflicting = new Set<string>();
	for (const row of rows) {
		if (row.type === "subtitle" || row.type === "document") continue;
		const version = versionKey(row);
		const digest = digests.get(version);
		if (digest !== undefined && digest !== row.sha256) conflicting.add(version);
		digests.set(version, row.sha256);
		const run = runOf(row);
		if (row.type !== "video" || !run) continue;
		const videos = videosByRun.get(run);
		if (videos) videos.push(row);
		else videosByRun.set(run, [row]);
	}

	const byVersion = new Map<string, StudioSubtitle[]>();
	const unmatched: StudioSubtitle[] = [];
	for (const row of rows) {
		if (row.type !== "subtitle") continue;
		const subtitle = toSubtitle(row);
		const run = isBlocked({ row, blockedRuns }) ? undefined : runOf(row);
		const videos = run ? videosByRun.get(run) : undefined;
		const version = videos && findVideo({ subtitle: row, videos });
		// One asset ID with two digests is not a usable version, so it owns nothing.
		if (!version || conflicting.has(version)) {
			unmatched.push(subtitle);
			continue;
		}
		const matched = byVersion.get(version);
		if (matched) matched.push(subtitle);
		else byVersion.set(version, [subtitle]);
	}

	for (const [version, subtitles] of byVersion)
		byVersion.set(version, sortUnique(subtitles));
	return { byVersion, unmatched: sortUnique(unmatched) };
}
