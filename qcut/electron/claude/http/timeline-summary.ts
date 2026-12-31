import type { ClaudeElement, ClaudeTimeline } from "../../types/claude-api.js";
import { HttpError } from "../utils/http-router.js";

const DEFAULT_FIELDS = [
	"id",
	"type",
	"sourceName",
	"sourceId",
	"startTime",
	"endTime",
	"duration",
	"timelineDuration",
	"trimStart",
	"trimEnd",
	"playbackRate",
	"rotation",
	"fitMode",
	"content",
];
const FIELDS = new Set([
	...DEFAULT_FIELDS,
	"name",
	"trackId",
	"trackIndex",
	"mediaId",
	"x",
	"y",
	"scaleX",
	"scaleY",
	"opacity",
	"volume",
	"muted",
	"fontSize",
	"fontFamily",
	"width",
	"height",
	"colorLabel",
]);

function projectElement({
	element,
	fields,
}: {
	element: ClaudeElement;
	fields: string[];
}) {
	const result: Record<string, string | number | boolean> = {};
	for (const field of fields) {
		const value = element[field as keyof ClaudeElement];
		if (
			typeof value === "number" ||
			typeof value === "string" ||
			typeof value === "boolean"
		) {
			result[field] = value;
		}
	}
	return result;
}

/** Read-only inspection. Deliberately omit the manifest's tracks key. */
export function timelineSummary({
	timeline,
	fields,
}: {
	timeline: ClaudeTimeline;
	fields?: string;
}) {
	const selected =
		fields === undefined
			? DEFAULT_FIELDS
			: [...new Set(fields.split(",").map((field) => field.trim()))];
	const unknown = selected.filter((field) => !FIELDS.has(field));
	if (unknown.length)
		throw new HttpError(
			400,
			`Unknown timeline fields: ${unknown.join(", ")}. Allowed: ${[...FIELDS].join(", ")}`
		);
	const { projectId, name, duration, width, height, fps, tracks } = timeline;
	return {
		format: "qcut-timeline-summary",
		projectId,
		name,
		duration,
		width,
		height,
		fps,
		trackCount: tracks.length,
		elementCount: tracks.reduce(
			(total, track) => total + track.elements.length,
			0
		),
		trackSummaries: tracks.map(
			({
				id,
				index,
				name,
				type,
				isMain,
				hidden,
				muted,
				locked,
				elements,
				transitions,
			}) => ({
				id,
				index,
				name,
				type,
				isMain,
				hidden,
				muted,
				locked,
				elementCount: elements.length,
				transitionCount: transitions?.length ?? 0,
				clips: elements.map((element) =>
					projectElement({ element, fields: selected })
				),
			})
		),
	};
}
