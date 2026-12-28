import { type AssetRow, versionKey } from "./asset-manifest.js";
import type { LocalMedia } from "./asset-media.js";
import { matchSubtitles } from "./asset-subtitles.js";
import { cleanText } from "./asset-text.js";
import type {
	StudioAssetList,
	StudioAssetNode,
	StudioAssetVersion,
	StudioSubtitle,
} from "./contract.js";

const MAX_VERSIONS = 2000;
const MAX_SUBTITLES = 2000;

export interface AssetPreference {
	assetId: string;
	sha256: string;
}

type MediaRow = AssetRow & { type: StudioAssetVersion["type"] };
type SortKey = string | number | undefined;

function isMediaRow(row: AssetRow): row is MediaRow {
	return row.type === "image" || row.type === "video" || row.type === "audio";
}

/** Locale independent. A missing key sorts after every present one. */
function compareKeys({ a, b }: { a: SortKey[]; b: SortKey[] }) {
	for (const [index, left] of a.entries()) {
		const right = b[index];
		if (left === right) continue;
		if (left === undefined) return 1;
		if (right === undefined) return -1;
		return left < right ? -1 : 1;
	}
	return 0;
}

// The keys after assetId only decide which of several duplicate rows is shown.
function rowKeys(row: MediaRow): SortKey[] {
	return [
		row.resultIndex,
		row.createdAt,
		row.assetId,
		row.runId,
		row.taskId,
		row.name,
		row.label,
		row.category,
		row.type,
		row.file,
	];
}

/** One row per version. An asset ID with conflicting checksums is left out. */
function uniqueRows(sorted: MediaRow[]) {
	const unique = new Map<string, MediaRow>();
	const conflicts = new Set<string>();
	for (const row of sorted) {
		const key = versionKey(row);
		const first = unique.get(key);
		if (!first) unique.set(key, row);
		else if (first.sha256 !== row.sha256) conflicts.add(key);
	}
	for (const key of conflicts) unique.delete(key);
	return unique;
}

/** The label of the newest row, then the first label in code unit order. */
function nodeLabel(rows: MediaRow[]) {
	let newest: MediaRow | undefined;
	for (const row of rows) {
		if (row.nodeLabel === undefined) continue;
		const order = newest
			? compareKeys({
					a: [newest.createdAt ?? "", row.nodeLabel],
					b: [row.createdAt ?? "", newest.nodeLabel],
				})
			: -1;
		if (order < 0) newest = row;
	}
	return newest?.nodeLabel;
}

function selectionOf({
	preference,
	rows,
	media,
}: {
	preference: AssetPreference | undefined;
	rows: MediaRow[];
	media: Map<string, LocalMedia>;
}): StudioAssetNode["selection"] {
	if (!preference) return { state: "none" };
	const { assetId, sha256 } = preference;
	const usable =
		media.has(sha256) &&
		rows.some((row) => row.assetId === assetId && row.sha256 === sha256);
	return { state: usable ? "selected" : "unavailable", assetId };
}

export function groupAssets({
	rows,
	blockedRuns,
	media,
	preferences,
	nodeId,
}: {
	rows: AssetRow[];
	blockedRuns?: Set<string>;
	media: Map<string, LocalMedia>;
	preferences: Map<string, AssetPreference>;
	nodeId?: string;
}): Pick<
	StudioAssetList,
	"nodes" | "ungrouped" | "unmatchedSubtitles" | "truncated"
> {
	const { byVersion, unmatched } = matchSubtitles({ rows, blockedRuns });
	const sorted = rows
		.filter(isMediaRow)
		.sort((a, b) => compareKeys({ a: rowKeys(a), b: rowKeys(b) }));
	const unique = uniqueRows(sorted);

	const labelRows = new Map<string, MediaRow[]>();
	for (const row of sorted) {
		if (row.nodeId === undefined) continue;
		const group = labelRows.get(row.nodeId);
		if (group) group.push(row);
		else labelRows.set(row.nodeId, [row]);
	}
	const versionRows = new Map<string, MediaRow[]>();
	const ungroupedRows: MediaRow[] = [];
	for (const row of unique.values()) {
		if (row.nodeId === undefined) {
			ungroupedRows.push(row);
			continue;
		}
		const group = versionRows.get(row.nodeId);
		if (group) group.push(row);
		else versionRows.set(row.nodeId, [row]);
	}

	// A chosen node that left the manifest still has to report its stale choice.
	const groups = [...new Set([...labelRows.keys(), ...preferences.keys()])]
		.filter((id) => nodeId === undefined || id === nodeId)
		.map((id) => ({
			id,
			label: nodeLabel(labelRows.get(id) ?? []),
			rows: versionRows.get(id) ?? [],
		}))
		.sort((a, b) => compareKeys({ a: [a.label, a.id], b: [b.label, b.id] }));

	let remaining = MAX_VERSIONS;
	let remainingSubtitles = MAX_SUBTITLES;
	let truncated = false;
	const takeSubtitles = (from: StudioSubtitle[]) => {
		const taken = from.slice(0, remainingSubtitles);
		remainingSubtitles -= taken.length;
		if (taken.length < from.length) truncated = true;
		return taken;
	};
	const takeVersions = ({
		from,
		selectedId,
	}: {
		from: MediaRow[];
		selectedId?: string;
	}) => {
		const taken = from.slice(0, remaining);
		remaining -= taken.length;
		if (taken.length < from.length) truncated = true;
		// A chosen version past the limit takes the last slot. It sorts after
		// every row before it, so the order stays the same.
		const hidden = from
			.slice(taken.length)
			.find(({ assetId }) => assetId === selectedId);
		if (hidden && taken.length) taken[taken.length - 1] = hidden;
		return taken.map((row): StudioAssetVersion => {
			const local = media.get(row.sha256);
			return {
				assetId: row.assetId,
				type: row.type,
				category: row.category,
				mediaId: local?.mediaId ?? null,
				mediaName: cleanText(local?.name),
				resultIndex: row.resultIndex,
				runId: row.runId,
				taskId: row.taskId,
				name: row.name,
				label: row.label,
				createdAt: row.createdAt,
				selected: row.assetId === selectedId,
				subtitles: takeSubtitles(byVersion.get(versionKey(row)) ?? []),
			};
		});
	};

	const nodes: StudioAssetNode[] = [];
	for (const group of groups) {
		const preference = preferences.get(group.id);
		// Without versions, a node only matters when it explains a stale choice.
		if (!group.rows.length && !preference) continue;
		const selection = selectionOf({ preference, rows: group.rows, media });
		const versions = takeVersions({
			from: group.rows,
			selectedId:
				selection.state === "selected" ? selection.assetId : undefined,
		});
		if (group.rows.length && !versions.length) continue;
		nodes.push({ nodeId: group.id, label: group.label, selection, versions });
	}

	const ungrouped =
		nodeId === undefined ? takeVersions({ from: ungroupedRows }) : [];
	const unmatchedSubtitles = takeSubtitles(
		unmatched.filter(
			(subtitle) => nodeId === undefined || subtitle.nodeId === nodeId
		)
	);
	return { nodes, ungrouped, unmatchedSubtitles, truncated };
}
