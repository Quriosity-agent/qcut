import { createHash } from "node:crypto";
import { timelineFingerprint } from "./editor-timeline-apply-transaction.js";
import { timelineVerificationKeys } from "./editor-timeline-apply-verify.js";
import {
	type JsonRecord,
	type TimelineManifest,
	type TimelineSnapshot,
	isRecord,
	valuesMatch,
} from "./editor-timeline-manifest.js";

export function editRevision({
	projectId,
	timeline,
}: {
	projectId: string;
	timeline: TimelineSnapshot & { fps?: number };
}) {
	return createHash("sha256")
		.update(
			JSON.stringify([
				projectId,
				timeline.fps,
				timelineFingerprint({ timeline }),
			])
		)
		.digest("hex");
}

export function normalizeEditBatch({ updates }: { updates: unknown[] }) {
	return updates.map((update, index) => {
		if (!isRecord(update)) throw new Error(`Update ${index} must be an object`);
		if (!Object.hasOwn(update, "changes")) return update;
		const { elementId, changes, ...rest } = update;
		if (
			!isRecord(changes) ||
			Object.keys(rest).length ||
			Object.hasOwn(changes, "elementId")
		)
			throw new Error(
				`Update ${index} requires elementId and a single changes object`
			);
		return { elementId, ...changes };
	});
}

export function isEditBatch({
	manifest,
	replace,
}: {
	manifest: TimelineManifest;
	replace: boolean;
}) {
	return (
		!replace &&
		manifest.tracks?.length === 0 &&
		Boolean(manifest.updates?.length) &&
		Object.keys(manifest).every((key) =>
			["projectId", "tracks", "updates", "replace"].includes(key)
		)
	);
}

function projectChanges({
	before,
	requested,
}: {
	before: unknown;
	requested: unknown;
}): unknown {
	if (!isRecord(requested)) return before ?? null;
	const record = isRecord(before) ? before : {};
	return Object.fromEntries(
		Object.entries(requested).map(([key, value]) => [
			key,
			projectChanges({ before: record[key], requested: value }),
		])
	);
}

function validateField({ key, value }: { key: string; value: unknown }) {
	if (
		["startTime", "endTime", "duration", "trimStart", "trimEnd"].includes(key)
	) {
		if (
			typeof value !== "number" ||
			!Number.isFinite(value) ||
			value < 0 ||
			(key === "duration" && value === 0)
		) {
			throw new Error(`Invalid ${key}`);
		}
	}
	if (key === "audio") {
		if (!isRecord(value) || !Object.keys(value).length)
			throw new Error("Provide a nonempty audio object");
		if (
			value.volumeDb !== undefined &&
			(typeof value.volumeDb !== "number" ||
				value.volumeDb < -60 ||
				value.volumeDb > 12)
		)
			throw new Error("audio.volumeDb must be in [-60, 12]");
	}
	if ((key === "content" || key === "text") && typeof value !== "string")
		throw new Error(`${key} must be a string`);
}

/** Read only the requested old values, even for clips carrying a large colour cube. */
export function planTimelineEdits({
	timeline,
	updates,
}: {
	timeline: TimelineSnapshot;
	updates: JsonRecord[];
}) {
	const elements = new Map(
		timeline.tracks.flatMap((track) =>
			track.elements.map((element) => [element.id, { element, track }] as const)
		)
	);
	const seen = new Set<string>();
	return updates.map((update) => {
		const { elementId, ...changes } = update;
		const item = typeof elementId === "string" && elements.get(elementId);
		if (!item) throw new Error(`Unknown element '${String(elementId)}'`);
		const { element, track } = item;
		if (track.locked) throw new Error(`Track '${track.name}' is locked`);
		if (seen.has(element.id))
			throw new Error(`Combine changes to '${element.id}' in one update`);
		seen.add(element.id);
		const keys = Object.keys(changes);
		if (!keys.length) throw new Error(`No changes given for '${element.id}'`);
		const supported = timelineVerificationKeys({ elementType: element.type });
		const style = isRecord(element.style) ? element.style : {};
		const before: JsonRecord = {};
		for (const key of keys) {
			if (
				!supported.includes(key) ||
				["timelineDuration", "volume", "audioFadeIn", "audioFadeOut"].includes(
					key
				)
			)
				throw new Error(
					`Cannot verify '${key}' on ${element.type}. Use supported patch fields and nested audio settings.`
				);
			validateField({ key, value: changes[key] });
			const previous =
				key === "text"
					? (element.text ?? element.content)
					: (element[key] ?? style[key]);
			before[key] = projectChanges({
				before: previous,
				requested: changes[key],
			});
		}
		return {
			elementId,
			trackId: track.id,
			before,
			requested: changes,
			wouldChange: !valuesMatch(changes, before),
		};
	});
}
