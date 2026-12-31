/**
 * Editor Command Registry — definitions for all `editor:*` commands.
 *
 * Split from command-registry.ts to stay within the 800-line limit.
 * Imported and merged into the main COMMANDS_REGISTRY.
 *
 * @module electron/native-pipeline/cli/command-registry-editor
 */

import type { FlagDef, CommandDef } from "./command-registry-types.js";
import { createExtraEditorCommands } from "./command-registry-editor-extra.js";
import { createAudioMixEditorCommands } from "./command-registry-editor-mix.js";
import { JIANYING_TRANSITION_COMMANDS } from "./command-registry-editor-jianying.js";
import { JIANYING_IMPORT_COMMANDS } from "./command-registry-editor-jianying-import.js";
import { INTEROP_COMMANDS } from "./command-registry-editor-interop.js";
import { STUDIO_COMMANDS } from "./command-registry-studio.js";
import { CANVAS_PRESET_NAMES } from "../editor/canvas-presets.js";

/** Shorthand flag builder. */
function f(
	name: string,
	type: FlagDef["type"],
	desc: string,
	opts?: Partial<FlagDef>
): FlagDef {
	return { name, type, description: desc, ...opts };
}

// ─── Shared Flags ────────────────────────────────────────────────────

const PID = f("--project-id", "string", "Project ID", { required: true });
const PID_ACTIVE = f(
	"--project-id",
	"string",
	"Project ID (defaults to the active project)"
);
const MID = f("--media-id", "string", "Media ID", { required: true });
const EID = f("--element-id", "string", "Element ID", { required: true });
const JID = f("--job-id", "string", "Job ID", { required: true });
const TXN = f("--transaction-id", "string", "Transaction ID", {
	required: true,
});
const DATA = f("--data", "string", "JSON input (@file/inline/-)");
const DATA_REQ = f("--data", "string", "JSON input (@file/inline/-)", {
	required: true,
});
const EDIT_GUARDS = [
	f(
		"--dry-run",
		"boolean",
		"Validate without writing. For element edits, return the requested fields and the active timeline revision."
	),
	f(
		"--if-revision",
		"string",
		"Apply only element updates against the revision from --dry-run. Verify and group edits into one undo step."
	),
];
const EXPORT_CHECK_FLAGS = [
	f(
		"--verify-frames",
		"string",
		"Extract PNGs at comma-separated times in the output file"
	),
	f(
		"--audio-reference",
		"string",
		"Check timing and delayed copies against an aligned local mix starting at file time zero"
	),
	f(
		"--compare-preview",
		"boolean",
		"Compare --verify-frames with the active project preview and restore the playhead"
	),
];
const POLL = f("--poll", "boolean", "Auto-poll async jobs", { default: false });

/** Helper to build an editor command def. */
function ed(
	name: string,
	description: string,
	flags: FlagDef[],
	examples?: string[]
): CommandDef {
	const hasProjectId = flags.some((fl) => fl.name === "--project-id");
	const defaultExample = hasProjectId
		? `qcut-pipeline ${name} --project-id <id> --json`
		: `qcut-pipeline ${name} --json`;
	return {
		name,
		description,
		category: "editor",
		flags,
		examples: examples ?? [defaultExample],
	};
}

// ─── Editor Commands ─────────────────────────────────────────────────

export const EDITOR_COMMANDS: Record<string, CommandDef> = {
	...STUDIO_COMMANDS,
	...INTEROP_COMMANDS,
	...JIANYING_TRANSITION_COMMANDS,
	...JIANYING_IMPORT_COMMANDS,
	"editor:console": ed(
		"editor:console",
		"List captured renderer console messages",
		[
			f("--level", "string", "Filter by level: log, info, warn, error, debug"),
			f(
				"--since",
				"string",
				"Only include entries since a relative time or timestamp"
			),
			f("--limit", "number", "Maximum number of entries to return"),
			f(
				"--stream",
				"boolean",
				"Stream live console entries until interrupted",
				{
					default: false,
				}
			),
			f("--clear", "boolean", "Clear the console buffer instead of listing", {
				default: false,
			}),
		],
		[
			"qcut-pipeline editor:console --json",
			"qcut-pipeline editor:console --level error --since 30s --json",
			"qcut-pipeline editor:console --clear --json",
			"qcut-pipeline editor:console --stream",
		]
	),
	"editor:errors": ed(
		"editor:errors",
		"List captured renderer errors",
		[
			f(
				"--since",
				"string",
				"Only include entries since a relative time or timestamp"
			),
			f("--limit", "number", "Maximum number of entries to return"),
			f("--stream", "boolean", "Stream live error entries until interrupted", {
				default: false,
			}),
			f(
				"--clear",
				"boolean",
				"Clear the shared console buffer instead of listing",
				{
					default: false,
				}
			),
		],
		[
			"qcut-pipeline editor:errors --json",
			"qcut-pipeline editor:errors --since 10s --json",
			"qcut-pipeline editor:errors --clear --json",
			"qcut-pipeline editor:errors --stream",
		]
	),

	// ── Media ──
	"editor:media:list": ed("editor:media:list", "List media files", [PID]),
	"editor:media:info": ed(
		"editor:media:info",
		"Get media info (an id that is not in the project is an error)",
		[PID, MID]
	),
	"editor:media:import": ed("editor:media:import", "Import local file", [
		PID,
		f("--source", "string", "File path to import", { required: true }),
		f("--add-to-timeline", "boolean", "Add to timeline after import", {
			default: false,
		}),
	]),
	"editor:media:import-url": ed("editor:media:import-url", "Import from URL", [
		PID,
		f("--url", "string", "URL to import", { required: true }),
		f("--filename", "string", "Override filename"),
	]),
	"editor:media:batch-import": ed(
		"editor:media:batch-import",
		"Batch import (max 20)",
		[
			PID,
			f("--items", "string", "JSON array of items"),
			f("--sources", "string", "Comma-separated file paths"),
			f(
				"--timeout-ms",
				"number",
				"Override the client wait for copying and loading the batch"
			),
			f(
				"--append-to-track",
				"string",
				"Also lay the imported video/audio end to end at the end of this track"
			),
		]
	),
	"editor:media:extract-frame": ed(
		"editor:media:extract-frame",
		"Extract video frame",
		[
			PID,
			MID,
			f("--start-time", "number", "Timestamp in seconds", { required: true }),
			f("--output-format", "string", "Output format"),
		]
	),
	"editor:media:rename": ed(
		"editor:media:rename",
		"Rename a media file. Its id follows its name, so it gets a new id: the clips that play it are pointed at the new id, and the answer gives it (id, name, previousId, previousName). A taken name gets a suffix (name_1.ext)",
		[
			PID,
			MID,
			f(
				"--new-name",
				"string",
				"New file name; the extension is kept when it has none",
				{ required: true }
			),
		],
		[
			"qcut editor media rename --media-id <id> --new-name shake_v2 --project-id <id> --json",
		]
	),
	"editor:media:refresh": ed(
		"editor:media:refresh",
		"Have the editor read again the media files that were written over in the project folder. The editor plays its own copy of each file; the native export reads the folder. The editor checks on its own when its window is looked at again, before a timeline apply and before an export; this asks for it outright and says which files it read (refreshed) and which it could not (failed)",
		[PID],
		["qcut editor media refresh --project-id <id> --json"]
	),
	"editor:media:delete": ed("editor:media:delete", "Delete media", [PID, MID]),
	"editor:media:replace": ed(
		"editor:media:replace",
		"Put a new file in a media item's place: it is imported, every clip that played the old item plays it (one undo step), and the old item is removed (confirm tier, needs --force). A file with the old item's name ends up under that name, and so under its id",
		[
			PID,
			MID,
			f("--source", "string", "The file to import in its place", {
				required: true,
			}),
		],
		[
			"qcut editor media replace --media-id <id> --source ./shake_03.mov --project-id <id> --force --json",
		]
	),

	// ── Project ──
	"editor:project:settings": ed(
		"editor:project:settings",
		"Get project settings",
		[PID]
	),
	"editor:project:update-settings": ed(
		"editor:project:update-settings",
		"Update project settings",
		[
			PID,
			DATA,
			f(
				"--ratio",
				"string",
				`Canvas ratio preset, applied over --data: ${CANVAS_PRESET_NAMES.join(", ")}`
			),
		],
		[
			"qcut-pipeline editor:project:update-settings --project-id <id> --ratio 9:16 --json",
			"qcut-pipeline editor:project:update-settings --project-id <id> --data '{\"fps\":30}' --json",
		]
	),
	"editor:project:stats": ed("editor:project:stats", "Get project statistics", [
		PID,
	]),
	"editor:project:summary": ed(
		"editor:project:summary",
		"Get project summary (markdown)",
		[PID]
	),
	"editor:project:report": ed(
		"editor:project:report",
		"Generate pipeline report",
		[PID]
	),
	"editor:project:create": ed("editor:project:create", "Create project", [
		f("--name", "string", "Project name"),
		f("--new-name", "string", "Project name (legacy alias)"),
		f("--open", "boolean", "Open the new project in the editor", {
			default: false,
		}),
		f(
			"--wait-ready",
			"boolean",
			"Wait for project media and timeline services to be ready",
			{ default: false }
		),
		f("--timeout-ms", "number", "Readiness timeout in milliseconds", {
			default: 15000,
		}),
		f("--width", "number", "Canvas width in pixels (with --height)"),
		f("--height", "number", "Canvas height in pixels (with --width)"),
		f("--fps", "number", "Project frame rate"),
		f(
			"--match-media",
			"string",
			"Take canvas size and frame rate from this video file"
		),
	]),
	"editor:project:delete": ed("editor:project:delete", "Delete project", [PID]),
	"editor:project:rename": ed("editor:project:rename", "Rename project", [
		PID,
		f("--new-name", "string", "New name", { required: true }),
	]),
	"editor:project:duplicate": ed(
		"editor:project:duplicate",
		"Duplicate project",
		[PID]
	),
	"editor:project:list": ed("editor:project:list", "List all projects", []),
	"editor:project:info": ed(
		"editor:project:info",
		"Get project info as JSON; without --project-id, the project the editor has open (`isActive` says whether it is)",
		[
			PID_ACTIVE,
			f(
				"--full",
				"boolean",
				"Include all arrays (media, subtitles, generated, exports, jobs)",
				{ default: false }
			),
		],
		[
			"qcut editor project info --json",
			"qcut editor project info --project-id <id> --full --json",
		]
	),
	"editor:project:export-state": ed(
		"editor:project:export-state",
		"Dump full project.json to disk",
		[
			PID,
			f(
				"--output",
				"string",
				"Output file path (default: ./output/project-<id>.json)"
			),
		]
	),
	"editor:project:import-state": ed(
		"editor:project:import-state",
		"Load project.json into editor (not yet implemented)",
		[PID, DATA_REQ]
	),
	"editor:project:reveal": ed(
		"editor:project:reveal",
		"Reveal project folder in the OS file manager (defaults to the active project)",
		[f("--project-id", "string", "Project ID (defaults to the active project)")]
	),

	// ── Transition Lab ──
	"editor:transition-lab:list": ed(
		"editor:transition-lab:list",
		"List distributable QCut shader transition recipes",
		[],
		[
			"qcut editor transition-lab list --json",
			"qcut-pipeline editor:transition-lab:list --json",
		]
	),
	"editor:transition-lab:apply": ed(
		"editor:transition-lab:apply",
		"Apply a Transition Lab recipe between adjacent clips",
		[
			PID_ACTIVE,
			f("--preset", "string", "Transition Lab recipe ID", { required: true }),
			f("--track-id", "string", "Track containing both clips", {
				required: true,
			}),
			f("--from-element-id", "string", "Outgoing clip element ID", {
				required: true,
			}),
			f("--to-element-id", "string", "Incoming clip element ID", {
				required: true,
			}),
			f("--duration", "number", "Transition duration in seconds"),
		],
		[
			"qcut editor transition-lab apply --preset lab-page-curl --track-id track-1 --from-element-id clip-a --to-element-id clip-b --json",
			"qcut-pipeline editor:transition-lab:apply --preset lab-cube-rotate --track-id track-1 --from-element-id clip-a --to-element-id clip-b --duration 0.8 --json",
		]
	),

	// ── Timeline ──
	"editor:track:list": ed(
		"editor:track:list",
		"List timeline tracks in visual order",
		[PID_ACTIVE]
	),
	"editor:track:create": ed("editor:track:create", "Create a timeline track", [
		PID_ACTIVE,
		f("--type", "string", "Track type", { required: true }),
		f("--name", "string", "Track name"),
		f("--index", "number", "Zero-based insertion index"),
		f(
			"--color",
			"string",
			"Default clip colour: violet, blue, green, yellow, red, rose, orange, mango"
		),
	]),
	"editor:track:update": ed(
		"editor:track:update",
		"Rename, move, colour, lock or hide a timeline track",
		[
			PID_ACTIVE,
			f("--track-id", "string", "Track ID", { required: true }),
			f("--name", "string", "New track name"),
			f("--index", "number", "Zero-based destination index"),
			f(
				"--color",
				"string",
				"Default clip colour (violet, blue, green, yellow, red, rose, orange, mango), or none"
			),
			f("--lock", "boolean", "Lock the track (it refuses edits)"),
			f("--unlock", "boolean", "Unlock the track"),
			f("--hide", "boolean", "Hide the track from the preview and export"),
			f("--unhide", "boolean", "Show the track again"),
		]
	),
	"editor:track:move": ed(
		"editor:track:move",
		"Move a timeline track to an exact visual index, or directly above/below another track",
		[
			PID_ACTIVE,
			f("--track-id", "string", "Track ID", { required: true }),
			f("--index", "number", "Zero-based destination index (0 = top row)"),
			f("--above", "string", "Put the track directly above this track ID"),
			f("--below", "string", "Put the track directly below this track ID"),
		],
		[
			"qcut editor track move --project-id <id> --track-id <new> --above <main-track-id> --json",
		]
	),
	"editor:track:delete": ed("editor:track:delete", "Delete a timeline track", [
		PID_ACTIVE,
		f("--track-id", "string", "Track ID", { required: true }),
		f("--force", "boolean", "Delete a non-empty track", { default: false }),
		f("--ripple", "boolean", "Ripple remaining tracks", { default: false }),
	]),
	"editor:element:patch": ed(
		"editor:element:patch",
		"Patch timeline element fields. A clip takes: name, startTime, duration, trimStart, trimEnd, colorLabel, fitMode, x, y, rotation, scaleX, scaleY, opacity, blendMode (normal|multiply|screen|overlay|darken|lighten), blendEnabled, flipHorizontal, flipVertical, crop ({top,right,bottom,left} as fractions of the canvas), playbackRate, color, adjustments, filterStack, audio, keyframes; a refusal lists the fields the element's type takes",
		[
			...EDIT_GUARDS,
			PID_ACTIVE,
			f("--element-id", "string", "Element ID", { required: true }),
			f("--set", "string", "JSON object or @file", { required: true }),
		],
		[
			`qcut editor element patch --element-id <id> --set '{"blendMode":"overlay","blendEnabled":true,"opacity":0.8}' --json`,
		]
	),
	"editor:element:color": ed(
		"editor:element:color",
		"Grade clips: the colour panel's basic controls and a 3D LUT from a .cube file, merged into each clip's grade",
		[
			PID_ACTIVE,
			f("--element-id", "string", "One clip"),
			f(
				"--element-ids",
				"string",
				"Several clips (JSON array, @file, or repeat)"
			),
			f("--track-id", "string", "Every video clip on the track"),
			f("--exposure", "number", "Exposure stops (−5..5)"),
			f("--brightness", "number", "Brightness (−100..100)"),
			f("--contrast", "number", "Contrast (−100..100)"),
			f("--highlights", "number", "Highlights (−100..100)"),
			f("--shadows", "number", "Shadows (−100..100)"),
			f("--whites", "number", "Whites (−100..100)"),
			f("--blacks", "number", "Blacks (−100..100)"),
			f("--temperature", "number", "Temperature (−100..100)"),
			f("--tint", "number", "Tint (−100..100)"),
			f("--saturation", "number", "Saturation (−100..100)"),
			f("--vibrance", "number", "Vibrance (−100..100)"),
			f("--fade", "number", "Fade (0..100)"),
			f("--vignette", "number", "Vignette (0..100)"),
			f("--sharpness", "number", "Sharpness (0..100)"),
			f("--grain", "number", "Grain (0..100)"),
			f(
				"--lut-file",
				"string",
				"3D LUT for the clips: a .cube file, or a .json cube { size, values, domainMin?, domainMax? }"
			),
			f(
				"--lut-name",
				"string",
				"Name shown for the LUT (default: the file's TITLE or name)"
			),
			f("--lut-intensity", "number", "LUT strength 0–100 (default 100)"),
			f("--lut-clear", "boolean", "Remove the clips' 3D LUT"),
			f(
				"--set",
				"string",
				"Extra partial colour grade as JSON or @file, merged key by key. Keys: enabled, basic{exposure,contrast and the other controls}, lut{enabled,presetId,name,intensity,skinProtection,cube}, hsl, curves, secondaryCurves, wheels, smart, mask, management, keyframes. lut.cube = { size, values, domainMin?, domainMax? }: values holds size³ RGB triplets in .cube order (red changes fastest, then green, then blue); the domain defaults to 0..1"
			),
			f("--reset", "boolean", "Return every basic control to its default"),
		],
		[
			"qcut editor element color --track-id <track> --lut-file ./grade.cube --json",
			'qcut editor element color --element-ids \'["a","b"]\' --lut-file ./grade.cube --lut-intensity 80 --contrast 10 --json',
			"qcut editor element color --track-id <track> --lut-clear --json",
		]
	),
	"editor:element:filter": ed(
		"editor:element:filter",
		"Apply catalogue filters to clips by resource id (the filter panel's LUT path)",
		[
			PID_ACTIVE,
			f("--element-id", "string", "One clip"),
			f(
				"--element-ids",
				"string",
				"Several clips (JSON array, @file, or repeat)"
			),
			f("--track-id", "string", "Every video clip on the track"),
			f(
				"--resource-id",
				"string",
				"Filter resource id from filter-lab catalog / catalog-independent (repeat to stack)"
			),
			f("--intensity", "number", "Strength 0–100 (default 100)"),
			f(
				"--append",
				"boolean",
				"Keep the clip's current filters and add after them"
			),
			f("--clear", "boolean", "Remove every filter from the clips"),
		]
	),
	"editor:timeline:export": ed(
		"editor:timeline:export",
		"Export timeline. With --json the timeline (its tracks and mix) is always the object at .data.data; --flat prints that object alone",
		[
			PID_ACTIVE,
			f(
				"--output-format",
				"string",
				"json (default) or md; md puts Markdown text at .data.data instead",
				{ short: "-f" }
			),
			f("--mode", "string", "Export mode (alias of --output-format)"),
			f(
				"--summary",
				"boolean",
				"Read-only trackSummaries with clip timing, sources and text. Omits grades, mix and assets."
			),
			f(
				"--fields",
				"string",
				"Comma-separated clip fields, e.g. id,startTime,endTime,content. Implies --summary."
			),
		],
		[
			"qcut editor timeline export --json | jq '.data.data.tracks | length'",
			"qcut editor timeline export --json --flat > timeline.json",
		]
	),
	"editor:timeline:import": ed(
		"editor:timeline:import",
		"Import timeline data",
		[
			PID,
			DATA_REQ,
			f("--replace", "boolean", "Replace existing timeline", {
				default: false,
			}),
			f("--output-format", "string", "Output format"),
		]
	),
	"editor:timeline:apply": ed(
		"editor:timeline:apply",
		"Apply a complete timeline manifest atomically",
		[
			...EDIT_GUARDS,
			PID_ACTIVE,
			f("--manifest", "string", "Manifest JSON, @file, or -", {
				required: true,
			}),
			f("--replace", "boolean", "Replace existing tracks", { default: false }),
			f("--atomic", "boolean", "Rollback timeline on failure", {
				default: true,
			}),
			f("--verify", "boolean", "Read back and verify all requested state", {
				default: true,
			}),
		],
		[
			"qcut-pipeline editor:timeline:apply --manifest @timeline.json --replace --atomic --verify --json",
			"qcut-pipeline editor timeline apply --manifest @timeline.json --replace --json",
		]
	),
	"editor:timeline:add-element": ed(
		"editor:timeline:add-element",
		"Add element to timeline",
		[PID, DATA_REQ]
	),
	"editor:timeline:batch-add": ed(
		"editor:timeline:batch-add",
		"Batch add elements (max 50)",
		[
			PID,
			f("--elements", "string", "JSON array of elements", { required: true }),
		]
	),
	"editor:timeline:update-element": ed(
		"editor:timeline:update-element",
		"Update timeline element (incl. media volume over time)",
		[
			...EDIT_GUARDS,
			PID,
			EID,
			f(
				"--data",
				"string",
				"JSON changes (@file/inline/-). On media, `audio` merges into the clip's audio settings; audio.keyframes.<property> replaces that property's keyframes ([] removes them). volumeDb keyframes are {frame, value, easing?}: frames at the project rate from the clip's start, value in dB (-60..12)",
				{ required: true }
			),
		],
		[
			`qcut-pipeline editor:timeline:update-element --project-id <id> --element-id <id> --data '{"startTime":2}' --json`,
			// At 30 fps: down to -18 dB by 1 s, hold until 5 s, back to 0 dB at 6 s.
			`qcut-pipeline editor:timeline:update-element --project-id <id> --element-id <music-id> --data '{"audio":{"keyframes":{"volumeDb":[{"frame":0,"value":0},{"frame":30,"value":-18},{"frame":150,"value":-18},{"frame":180,"value":0}]}}}' --json`,
		]
	),
	"editor:timeline:replace-media": ed(
		"editor:timeline:replace-media",
		"Give a media clip another file in one step; it keeps its track, start, length, in-point and settings, and media too short for the clip is refused",
		[
			PID,
			EID,
			f("--source", "string", "File to import and use (or give --media-id)"),
			f(
				"--media-id",
				"string",
				"Media already in the project to use (or give --source)"
			),
			f(
				"--trim-start",
				"number",
				"Seconds into the new media where the clip starts reading it (default: the clip's current in-point)"
			),
			f(
				"--match-loudness",
				"boolean",
				"Move the clip's gain by the difference in loudness (EBU R 128) between the old and new file over the stretch the clip plays"
			),
		],
		[
			"qcut-pipeline editor:timeline:replace-media --project-id <id> --element-id <clip> --source ~/shots/05_v2.mp4 --json",
			"qcut editor timeline replace-media --project-id <id> --element-id <clip> --source ~/shots/05_final.mp4 --match-loudness --json",
			"qcut-pipeline editor:timeline:replace-media --project-id <id> --element-id <clip> --media-id <media> --trim-start 0 --json",
		]
	),
	"editor:timeline:batch-update": ed(
		"editor:timeline:batch-update",
		"Batch update elements",
		[
			...EDIT_GUARDS,
			PID,
			f("--updates", "string", "JSON array of updates", { required: true }),
		]
	),
	"editor:timeline:delete-element": ed(
		"editor:timeline:delete-element",
		"Delete timeline element",
		[PID, EID]
	),
	"editor:timeline:batch-delete": ed(
		"editor:timeline:batch-delete",
		"Batch delete elements; without --ripple every gap stays, on the main track too",
		[
			PID,
			f(
				"--elements",
				"string",
				'JSON array of element IDs or {"trackId","elementId"} (or @file.json); --cuts is accepted too',
				{ required: true }
			),
			f(
				"--ripple",
				"boolean",
				"Close each gap by moving the later clips on that track left"
			),
		],
		[
			'qcut editor timeline batch-delete --project-id <id> --elements \'[{"trackId":"<main>","elementId":"<clip>"}]\' --force --json',
		]
	),
	"editor:timeline:split": ed(
		"editor:timeline:split",
		"Split element at time",
		[
			PID,
			EID,
			f("--split-time", "number", "Split point in seconds", { required: true }),
			f(
				"--snap-frames",
				"boolean",
				"Round the split point to the project's nearest frame"
			),
		]
	),
	"editor:timeline:shot-split": ed(
		"editor:timeline:shot-split",
		"Split a video clip (or every video clip on a track) by its shots, as one undo step; a job that waits by default",
		[
			PID,
			f("--element-id", "string", "Clip to split (or give --track-id)"),
			f("--track-id", "string", "Split every video clip on this track"),
			f(
				"--engine",
				"string",
				"Detection engine: auto (default; jianying, then onnx, then ffmpeg), jianying, onnx or ffmpeg",
				{ enum: ["auto", "jianying", "onnx", "ffmpeg"] }
			),
			f("--threshold", "number", "FFmpeg scene threshold (ffmpeg engine only)"),
			f(
				"--min-shot",
				"number",
				"Shortest shot in seconds; cuts that would leave less are set aside"
			),
			f(
				"--cuts",
				"string",
				"Cut points in source seconds (comma-separated, or @file.json: an array, or an analyze shots result); nothing is detected"
			),
			f(
				"--dry-run",
				"boolean",
				"Plan only: report the cuts, leave the timeline alone"
			),
			f("--timeout", "number", "Seconds to wait for the job (default 600)"),
			f(
				"--poll-interval",
				"number",
				"Seconds between status checks (default 2)"
			),
			f("--no-wait", "boolean", "Return the job id without waiting"),
		],
		[
			"qcut editor timeline shot-split --project-id <id> --element-id <id> --dry-run --json",
			"qcut editor timeline shot-split --project-id <id> --element-id <id> --engine jianying --json",
			"qcut editor timeline shot-split --project-id <id> --element-id <id> --cuts 3.333,15.167 --json",
			"qcut editor timeline shot-split --project-id <id> --track-id <id> --min-shot 1 --json",
		]
	),
	"editor:timeline:snap": ed(
		"editor:timeline:snap",
		"Move clips onto the nearest marked beat (editor beats mark first), or with --to frames put clip edges on whole frames without moving what the clips show; one undo step",
		[
			PID,
			f(
				"--to",
				"string",
				"What to snap to: beats (default), or frames (each edge to a whole frame, its trim taking up the difference)",
				{ enum: ["beats", "frames"] }
			),
			f(
				"--element-ids",
				"string",
				"Clips to snap (comma-separated; --element-id for one). With --to frames: default every clip of the tracks"
			),
			f(
				"--track-id",
				"string",
				"With --to frames: only these tracks (comma-separated); default every unlocked track"
			),
			f(
				"--beats-from",
				"string",
				"Clip whose marked beats are the grid (default: the one marked clip)"
			),
			f(
				"--edge",
				"string",
				"What lands on the beat: the clip's start (default), its end, or onset (its first attack, found in its audio)",
				{
					enum: ["start", "end", "onset"],
				}
			),
			f(
				"--frame-align",
				"string",
				"Which clips end up on a whole frame: visual (default; video, image, text, stickers), all, or none (--to frames: visual or all)",
				{
					enum: ["visual", "all", "none"],
				}
			),
			f(
				"--onset-threshold",
				"number",
				"With --edge onset: how loud an attack must be, as a share of the clip's loudest (default 0.5)"
			),
			f(
				"--max-distance",
				"number",
				"Farthest a clip may move, in seconds (default 0.5); farther clips stay"
			),
			f("--downbeats-only", "boolean", "Snap to downbeats only"),
			f("--dry-run", "boolean", "Report the moves, leave the timeline alone"),
		],
		[
			"qcut editor timeline snap --to beats --element-ids <a>,<b> --project-id <id> --json",
			"qcut editor timeline snap --to beats --element-ids <a> --edge end --max-distance 0.25 --dry-run --project-id <id> --json",
			"qcut editor timeline snap --to beats --element-ids <sfx> --edge onset --project-id <id> --json",
			"qcut editor timeline snap --to frames --dry-run --project-id <id> --json",
			"qcut editor timeline snap --to frames --track-id <main-track> --project-id <id> --json",
		]
	),
	"editor:timeline:job-status": ed(
		"editor:timeline:job-status",
		"Progress and result of a timeline job (shot-split)",
		[PID, JID],
		["qcut editor timeline job-status --project-id <id> --job-id <id> --json"]
	),
	"editor:timeline:move": ed("editor:timeline:move", "Move element", [
		PID,
		EID,
		f(
			"--time",
			"number",
			"Target time in seconds (omit to keep the current one)"
		),
		f(
			"--to-track",
			"string",
			"Target track (omit to stay on the current one); give this, --time, or both"
		),
		f(
			"--snap-frames",
			"boolean",
			"Round --time to the project's nearest frame"
		),
	]),
	"editor:timeline:arrange": ed(
		"editor:timeline:arrange",
		"Lay a track's elements out end to end, closing gaps and overlaps",
		[
			PID,
			// The handler has always required these; leaving them undeclared made
			// the command unusable, since --track-id could not be passed at all.
			f("--track-id", "string", "Track to arrange", { required: true }),
			f("--mode", "string", "sequential, spaced, or manual", {
				required: true,
			}),
			f("--gap", "number", "Seconds to leave between elements"),
			f("--start-time", "number", "Where the first element starts"),
			f("--data", "string", "Element id order for --mode manual"),
		],
		[
			"qcut-pipeline editor:timeline:arrange --project-id <id> --track-id <id> --mode sequential --json",
		]
	),
	"editor:timeline:select": ed("editor:timeline:select", "Select elements", [
		PID,
		f("--elements", "string", "JSON array of {trackId, elementId}"),
		f(
			"--color",
			"string",
			"Select every clip showing this colour (its own or its track's) instead"
		),
	]),
	"editor:timeline:color-label": ed(
		"editor:timeline:color-label",
		"Colour every clip on a track, or listed clips",
		[
			PID,
			f("--track-id", "string", "Colour every clip on this track"),
			f(
				"--element-ids",
				"string",
				"Clips to colour: JSON array, comma list, or repeat the flag"
			),
			f(
				"--color",
				"string",
				"violet, blue, green, yellow, red, rose, orange or mango"
			),
			f("--clear", "boolean", "Remove the clips' own colour instead"),
		]
	),
	"editor:timeline:get-selection": ed(
		"editor:timeline:get-selection",
		"Get current selection",
		[PID]
	),
	"editor:timeline:clear-selection": ed(
		"editor:timeline:clear-selection",
		"Clear selection",
		[PID]
	),
	"editor:timeline:play": ed("editor:timeline:play", "Play timeline", [PID]),
	"editor:timeline:pause": ed("editor:timeline:pause", "Pause timeline", [PID]),
	"editor:timeline:toggle-play": ed(
		"editor:timeline:toggle-play",
		"Toggle play/pause",
		[PID]
	),
	"editor:timeline:seek": ed("editor:timeline:seek", "Seek to time", [
		PID,
		f(
			"--time",
			"number",
			"Seek time in seconds. With --wait-ready, select the containing frame."
		),
		f(
			"--frame",
			"number",
			"Zero-based project frame. Pauses and waits for the preview."
		),
		f(
			"--wait-ready",
			"boolean",
			"Pause and wait until the requested frame is visible."
		),
		f(
			"--timeout-ms",
			"number",
			"Preview readiness deadline in milliseconds (default 15000)"
		),
		f(
			"--output",
			"string",
			"Capture only the visible preview to this PNG. Implies --wait-ready."
		),
	]),
	"editor:timeline:info": ed("editor:timeline:info", "Get timeline state", [
		PID_ACTIVE,
	]),
	"editor:timeline:add-clip": ed(
		"editor:timeline:add-clip",
		"Add media clip to timeline",
		[PID, MID]
	),
	"editor:timeline:trim": ed("editor:timeline:trim", "Trim element", [
		PID,
		EID,
		f("--start-time", "number", "Start time in seconds", { required: true }),
		f("--end-time", "number", "End time in seconds", { required: true }),
		f(
			"--snap-frames",
			"boolean",
			"Round both times to the project's nearest frames"
		),
	]),

	// ── Editing ──
	"editor:editing:batch-cuts": ed(
		"editor:editing:batch-cuts",
		"Batch cut operations",
		[PID, f("--cuts", "string", "JSON array of cuts", { required: true })]
	),
	"editor:editing:delete-range": ed(
		"editor:editing:delete-range",
		"Delete time range (ripple on by default; confirm tier, needs --force)",
		[
			PID,
			f("--start-time", "number", "Start time in seconds", { required: true }),
			f("--end-time", "number", "End time in seconds", { required: true }),
			f(
				"--track-id",
				"string",
				"Only these tracks (comma-separated); default every unlocked track"
			),
			f("--ripple", "boolean", "Close the gap (the default)"),
			f("--no-ripple", "boolean", "Leave the gap where the range was"),
			f(
				"--cross-track-ripple",
				"boolean",
				"With --track-id: shift every unlocked track, not only the targets"
			),
			f(
				"--keep-automation",
				"boolean",
				"Leave level/pan automation in place (by default it ripples with the clips)"
			),
			f(
				"--snap-frames",
				"boolean",
				"Round both ends of the range to the project's nearest frames, so the cuts it leaves sit on frames"
			),
		]
	),
	"editor:editing:insert-gap": ed(
		"editor:editing:insert-gap",
		"Open empty time: clips from the point on move later, a clip spanning it is split (the reverse of delete-range); one undo step",
		[
			PID,
			f("--at", "number", "Where the empty time starts, in seconds", {
				required: true,
			}),
			f("--duration", "number", "How long it is, in seconds", {
				required: true,
			}),
			f(
				"--track-id",
				"string",
				"Only these tracks (comma-separated); default every unlocked track"
			),
			f(
				"--keep-automation",
				"boolean",
				"Leave level/pan automation in place (by default it moves with the clips)"
			),
			f(
				"--snap-frames",
				"boolean",
				"Round --at and --duration to the project's frames"
			),
		],
		[
			"qcut editor editing insert-gap --at 0 --duration 5 --project-id <id> --json",
			"qcut editor editing insert-gap --at 52.4 --duration 2 --snap-frames --track-id <main-track> --project-id <id> --json",
		]
	),
	"editor:editing:auto-edit": ed(
		"editor:editing:auto-edit",
		"Auto-edit (fillers/silences)",
		[
			PID,
			f("--remove-fillers", "boolean", "Remove filler words", {
				default: false,
			}),
			f("--remove-silences", "boolean", "Remove silences", { default: false }),
			f("--threshold", "number", "Detection threshold"),
			f("--debug-trace", "boolean", "Show detailed failure trace context", {
				default: false,
			}),
			POLL,
		]
	),
	"editor:editing:auto-edit-status": ed(
		"editor:editing:auto-edit-status",
		"Check auto-edit job status",
		[PID, JID]
	),
	"editor:editing:auto-edit-list": ed(
		"editor:editing:auto-edit-list",
		"List auto-edit jobs",
		[PID]
	),
	"editor:editing:suggest-cuts": ed(
		"editor:editing:suggest-cuts",
		"AI-suggest cuts",
		[
			PID,
			f("--threshold", "number", "Confidence threshold"),
			f("--prompt", "string", "Custom prompt"),
			POLL,
		]
	),
	"editor:editing:suggest-status": ed(
		"editor:editing:suggest-status",
		"Check suggest-cuts status",
		[PID, JID]
	),

	// ── Analysis ──
	"editor:analyze:video": ed(
		"editor:analyze:video",
		"Analyze video with AI vision",
		[
			PID,
			f("--source", "string", "Video source", { required: true }),
			f("--analysis-type", "string", "Analysis type"),
			f("--model", "string", "Model key", { short: "-m" }),
			f("--output-format", "string", "Output format"),
		]
	),
	"editor:analyze:models": ed(
		"editor:analyze:models",
		"List analysis models",
		[]
	),
	"editor:analyze:scenes": ed(
		"editor:analyze:scenes",
		"Detect shot boundaries in a media item",
		[
			PID,
			MID,
			f(
				"--engine",
				"string",
				"Detection engine: auto (default; jianying, then onnx, then ffmpeg), jianying, onnx or ffmpeg",
				{ enum: ["auto", "jianying", "onnx", "ffmpeg"] }
			),
			f("--threshold", "number", "FFmpeg scene threshold (ffmpeg engine only)"),
			f(
				"--ai-analysis",
				"boolean",
				"Also describe each scene with the AI model (--model)"
			),
			f("--model", "string", "AI model key for --ai-analysis", { short: "-m" }),
		],
		[
			"qcut editor analyze scenes --project-id <id> --media-id <id> --json",
			"qcut editor analyze scenes --project-id <id> --media-id <id> --engine ffmpeg --threshold 0.3 --json",
		]
	),
	"editor:analyze:engines": ed(
		"editor:analyze:engines",
		"Which shot-detection engines this machine can run, and the one auto picks",
		[],
		["qcut editor analyze engines --json"]
	),
	"editor:analyze:frames": ed("editor:analyze:frames", "Analyze video frames", [
		PID,
		MID,
		f("--timestamps", "string", "Comma-separated timestamps"),
		f("--gap", "number", "Gap between frames (seconds)"),
		f("--prompt", "string", "Analysis prompt"),
	]),
	"editor:analyze:fillers": ed(
		"editor:analyze:fillers",
		"Detect filler words/silences",
		[PID, f("--media-id", "string", "Media ID"), DATA]
	),
	"editor:analyze:beats": ed(
		"editor:analyze:beats",
		"Detect audio beats and BPM (tempo from the onset periodicity; threshold no longer changes it)",
		[
			PID,
			MID,
			f(
				"--threshold",
				"number",
				"Kept for compatibility; the tempo and beats do not depend on it"
			),
		]
	),
	"editor:beats:mark": ed(
		"editor:beats:mark",
		"Detect a clip's beats and mark them in the editor (beat panel, ruler markers), optionally as bookmarks",
		[
			PID,
			f("--element-id", "string", "The audio or video clip", {
				required: true,
			}),
			f("--media-id", "string", "Analyse this media instead of the clip's own"),
			f(
				"--bookmarks",
				"string",
				"Bookmarks to add on the ruler: none (default), downbeats or all",
				{ enum: ["none", "downbeats", "all"] }
			),
		],
		[
			"qcut editor beats mark --element-id <clip> --project-id <id> --json",
			"qcut editor beats mark --element-id <clip> --bookmarks downbeats --project-id <id> --json",
		]
	),

	// ── Transcription ──
	"editor:transcribe:run": ed(
		"editor:transcribe:run",
		"Transcribe media (sync)",
		[
			PID,
			f("--media-id", "string", "Media ID"),
			f("--source", "string", "Source (path:/file.mp4 or media:id)"),
			f("--model", "string", "Model key", { short: "-m" }),
			f("--language", "string", "Language code"),
		]
	),
	"editor:transcribe:start": ed(
		"editor:transcribe:start",
		"Transcribe media (async)",
		[
			PID,
			f("--media-id", "string", "Media ID"),
			f("--source", "string", "Source (path:/file.mp4 or media:id)"),
			f("--model", "string", "Model key", { short: "-m" }),
			f(
				"--provider",
				"string",
				"elevenlabs (Scribe v2: ELEVENLABS_API_KEY, else your QCut account, else a FAL key) or gemini"
			),
			f("--language", "string", "Language code (e.g. zh, en)"),
			POLL,
			f(
				"--to-captions",
				"boolean",
				"Wait for the transcript and put it on captions tracks (takes --style, --preset, --replace)"
			),
			f("--style", "string", "Caption style JSON or @file for --to-captions"),
			f("--preset", "string", "Caption look for --to-captions (e.g. film)"),
			f(
				"--replace",
				"boolean",
				"With --to-captions: delete the existing captions tracks first"
			),
		],
		[
			"qcut editor transcribe start --project-id <id> --source path:/abs/dialogue.wav --provider elevenlabs --language zh --to-captions --preset film --json",
		]
	),
	"editor:transcribe:status": ed(
		"editor:transcribe:status",
		"Get transcription job status",
		[PID, JID]
	),
	"editor:transcribe:list-jobs": ed(
		"editor:transcribe:list-jobs",
		"List transcription jobs",
		[PID]
	),
	"editor:transcribe:cancel": ed(
		"editor:transcribe:cancel",
		"Cancel transcription job",
		[PID, JID]
	),

	// ── Generation ──
	"editor:generate:start": ed("editor:generate:start", "Start AI generation", [
		PID,
		DATA,
		POLL,
		f("--poll-interval", "number", "Poll interval in seconds"),
	]),
	"editor:generate:status": ed(
		"editor:generate:status",
		"Get generation job status",
		[PID, JID]
	),
	"editor:generate:list-jobs": ed(
		"editor:generate:list-jobs",
		"List generation jobs",
		[PID]
	),
	"editor:generate:cancel": ed(
		"editor:generate:cancel",
		"Cancel generation job",
		[PID, JID]
	),
	"editor:generate:models": ed(
		"editor:generate:models",
		"List generation models",
		[]
	),
	"editor:generate:estimate-cost": ed(
		"editor:generate:estimate-cost",
		"Estimate generation cost",
		[
			f("--model", "string", "Model key", { short: "-m" }),
			f("--text", "string", "Text prompt", { short: "-t" }),
		]
	),

	// ── Export ──
	"editor:export:presets": ed("editor:export:presets", "List export presets", [
		PID,
	]),
	"editor:export:recommend": ed(
		"editor:export:recommend",
		"Recommend export settings",
		[PID, f("--target", "string", "Target platform")]
	),
	"editor:export:check": ed(
		"editor:export:check",
		"Decode and inspect a local video. A project adds text layout checks.",
		[
			f("--input", "string", "Local video file", { required: true }),
			f(
				"--project-id",
				"string",
				"Optional active project for layout or preview comparison"
			),
			f("--width", "number", "Expected video width"),
			f("--height", "number", "Expected video height"),
			f("--fps", "number", "Expected frame rate"),
			f("--duration", "number", "Expected length in seconds"),
			f(
				"--start-time",
				"number",
				"Where this file begins on the timeline in seconds"
			),
			...EXPORT_CHECK_FLAGS,
		],
		[
			"qcut editor export check --input cut.mp4 --width 1080 --height 1920 --fps 30 --json",
		]
	),
	"editor:export:start": ed("editor:export:start", "Start export", [
		PID,
		f(
			"--preset",
			"string",
			"Export preset name (default: the project's own size and frame rate)"
		),
		POLL,
		f("--filename", "string", "Output filename"),
		f("--output", "string", "Exact output path (absolute or relative)"),
		f("--engine", "string", "Export engine (auto|native|cli|muxer)", {
			enum: ["auto", "native", "cli", "muxer"],
		}),
		...EXPORT_CHECK_FLAGS,
		f(
			"--qa",
			"boolean",
			"Wait, decode every output frame, check borders, still runs, loudness, stream timing and text layout"
		),
		f(
			"--reuse-render",
			"boolean",
			"Reuse unchanged muxer picture sections and mixed audio in memory for repeated exports of this project. Use --profile-path to see reuse counts."
		),
		f(
			"--start-time",
			"number",
			"Export from here, in timeline seconds, snapped to frames (native MP4/MOV and muxer MP4, default 0)"
		),
		f(
			"--end-time",
			"number",
			"Export up to here, in timeline seconds (default: the end of the timeline)"
		),
		f(
			"--stems",
			"boolean",
			"Also write one WAV per bus beside the export, <name>-<bus>.wav (needs --output; waits for the export)"
		),
		f("--export-format", "string", "Export format"),
		f("--format", "string", "Export format (alias)"),
		f("--fps", "number", "Video frame rate (24|25|30|50|60)"),
		f(
			"--profile-path",
			"string",
			"Write a structured export profile JSON to this path (renderer exports)"
		),
		f(
			"--no-sequential-decode",
			"boolean",
			"Debug: force the per-frame seek path in renderer exports"
		),
		f(
			"--peak-correction",
			"string",
			"With the master limiter on, how encoding peaks over the ceiling are handled: local (default: lower only those moments), whole (lower the whole mix), check (lower nothing, report)"
		),
		f(
			"--exclude-tracks",
			"string",
			"Track ids to leave out of this export, picture and sound, comma-separated (native exports; the project is not changed)"
		),
		f(
			"--keep-temp",
			"boolean",
			"Keep the export's intermediate files and its FFmpeg commands (ffmpeg-commands.sh); the job reports the folder as intermediates (native exports)"
		),
		// GIF options
		f("--gif-fps", "number", "GIF frame rate (15|20|25|30)"),
		f("--gif-loop", "boolean", "GIF loop (true=infinite)"),
		f("--gif-quality", "number", "GIF quality (1-20, lower=better)"),
		// Cursor options
		f("--cursor-sway", "number", "Cursor sway intensity (0-2)"),
		f("--cursor-loop", "boolean", "Cursor loop mode"),
		f("--cursor-blur", "number", "Cursor motion blur (0-1)"),
		// Zoom options
		f(
			"--auto-zoom",
			"boolean",
			"Auto-generate zoom regions from cursor activity"
		),
		f("--zoom-blur", "number", "Zoom motion blur intensity (0-1)"),
		// Audio options
		f("--mic", "boolean", "Enable microphone capture"),
		f("--system-audio", "boolean", "Enable system audio capture"),
	]),
	"editor:export:audio": ed(
		"editor:export:audio",
		"Export the native mix as MP3 or review the browser master as 48 kHz float WAV",
		[
			PID,
			POLL,
			f("--filename", "string", "Output filename"),
			f("--format", "string", "mp3 (default) or wav"),
			f("--output", "string", "Destination path for a new file"),
			f("--start-time", "number", "WAV range start in timeline seconds"),
			f("--end-time", "number", "WAV range end in timeline seconds"),
			f(
				"--reuse-render",
				"boolean",
				"Reuse verified browser mix audio for WAV"
			),
			f("--no-wait", "boolean", "Return the WAV mixer job ID immediately"),
			f("--bitrate", "number", "MP3 bitrate (128|192|256|320)"),
			f("--sample-rate", "number", "Sample rate (44100|48000)"),
		]
	),
	"editor:captions:import": ed(
		"editor:captions:import",
		"Import an SRT/VTT/ASS file as captions tracks above the clips",
		[
			PID,
			f("--file", "string", "Subtitle file (.srt, .vtt, .ass)", {
				required: true,
			}),
			f(
				"--secondary-file",
				"string",
				"Second-language subtitle file: each cue becomes the second line of the --file caption it overlaps (style it with style.secondary)"
			),
			f(
				"--language",
				"string",
				"Language code for every cue (default: from the file, else en)"
			),
			f(
				"--style",
				"string",
				"Caption style JSON or @file applied to every cue (caption or text field names)"
			),
			f(
				"--preset",
				"string",
				"Caption look under --style: film (no box, thin outline, soft shadow), cinematic, bold, minimal, karaoke, news"
			),
			f("--replace", "boolean", "Delete the existing captions tracks first"),
		],
		[
			"qcut editor captions import --project-id <id> --file subtitles.srt --language zh --json",
			'qcut editor captions import --project-id <id> --file subtitles.srt --preset film --style \'{"fontFamily":"Futura","fontSize":24}\' --json',
			'qcut editor captions import --project-id <id> --file zh.srt --secondary-file en.srt --style \'{"fontSize":34,"bold":true,"secondary":{"fontFamily":"Futura","fontSize":24}}\' --json',
		]
	),
	// ── Transactions ──
	"editor:transaction:list": ed(
		"editor:transaction:list",
		"List open and recent timeline transactions, including one only the editor still holds",
		[],
		["qcut editor transaction list --json"]
	),
	"editor:transaction:status": ed(
		"editor:transaction:status",
		"Get one timeline transaction",
		[TXN],
		["qcut editor transaction status --transaction-id <id> --json"]
	),
	"editor:transaction:rollback": ed(
		"editor:transaction:rollback",
		"Roll back an open timeline transaction; one only the editor still holds is ended without restoring anything",
		[TXN],
		["qcut editor transaction rollback --transaction-id <id> --json"]
	),
	"editor:export:captions": ed(
		"editor:export:captions",
		"Export timeline captions as a sidecar file",
		[
			PID,
			f("--filename", "string", "Output filename"),
			f("--format", "string", "Caption format (srt|vtt|ass|ttml)"),
		]
	),
	"editor:export:status": ed(
		"editor:export:status",
		"Get export job status",
		[PID, JID],
		["qcut editor export status --project-id <id> --job-id <id> --json"]
	),
	"editor:export:list-jobs": ed("editor:export:list-jobs", "List export jobs", [
		PID,
	]),
	"editor:export:cancel": ed(
		"editor:export:cancel",
		"Stop a running native export; its partial output is removed",
		[PID, JID],
		["qcut editor export cancel --project-id <id> --job-id <id> --json"]
	),

	// ── Diagnostics & MCP ──
	"editor:diagnostics:analyze": ed(
		"editor:diagnostics:analyze",
		"Analyze error",
		[
			PID,
			f("--message", "string", "Error message", { required: true }),
			f("--stack", "string", "Stack trace"),
		]
	),
	"editor:mcp:forward-html": ed(
		"editor:mcp:forward-html",
		"Forward HTML to MCP preview",
		[f("--html", "string", "HTML content", { required: true })]
	),

	// ── Navigator ──
	"editor:navigator:projects": ed(
		"editor:navigator:projects",
		"List saved projects",
		[]
	),
	"editor:navigator:open": ed(
		"editor:navigator:open",
		"Open a project in editor",
		[
			PID,
			f(
				"--wait-ready",
				"boolean",
				"Also wait until the project's media and timeline answer; the result's readiness.ready is then true",
				{ default: false }
			),
			f("--timeout-ms", "number", "Readiness timeout in milliseconds", {
				default: 15000,
			}),
		]
	),

	// ── Screen Recording ──
	"editor:screen-recording:sources": ed(
		"editor:screen-recording:sources",
		"List capture sources",
		[]
	),
	"editor:screen-recording:start": ed(
		"editor:screen-recording:start",
		"Start screen recording",
		[
			f("--source-id", "string", "Capture source ID"),
			f("--filename", "string", "Output filename"),
			f("--capture-mode", "string", "Capture the editor or HD preview", {
				default: "editor",
				enum: ["editor", "preview"],
			}),
			f("--recording-quality", "string", "Recording output quality", {
				default: "native",
				enum: ["native", "1080p", "1440p", "2k", "2160p", "4k"],
			}),
			f("--force", "boolean", "Force-stop existing recording first", {
				default: false,
			}),
		]
	),
	"editor:screen-recording:stop": ed(
		"editor:screen-recording:stop",
		"Stop screen recording",
		[f("--discard", "boolean", "Discard recording", { default: false })]
	),
	"editor:screen-recording:force-stop": ed(
		"editor:screen-recording:force-stop",
		"Force-stop active recording",
		[]
	),
	"editor:screen-recording:status": ed(
		"editor:screen-recording:status",
		"Get recording status",
		[]
	),
	"editor:screen-recording:diagnose": ed(
		"editor:screen-recording:diagnose",
		"Diagnose recording permission and capture sources",
		[]
	),

	// ── Remotion ──
	"editor:remotion:list": ed(
		"editor:remotion:list",
		"List Remotion elements on timeline",
		[PID]
	),
	"editor:remotion:inspect": ed(
		"editor:remotion:inspect",
		"Inspect a Remotion element",
		[PID, EID]
	),
	"editor:remotion:update-props": ed(
		"editor:remotion:update-props",
		"Update Remotion element props",
		[PID, EID, DATA_REQ]
	),
	"editor:remotion:export": ed(
		"editor:remotion:export",
		"Export with Remotion engine",
		[
			PID,
			f("--preset", "string", "Export preset"),
			f("--filename", "string", "Output filename"),
		]
	),

	// ── Novel Parse ──
	"editor:novel:parse": ed(
		"editor:novel:parse",
		"Parse novel text into structured screenplay",
		[
			f("--input", "string", "Path to novel text file", { required: true }),
			f("--output", "string", "Output JSON path (default: stdout)"),
			f("--language", "string", "Language hint (zh/en/auto)", {
				default: "auto",
				enum: ["zh", "en", "auto"],
			}),
			f("--max-clips", "number", "Maximum clips to generate"),
			f("--json", "boolean", "JSON output format"),
		],
		[
			"qcut-pipeline editor:novel:parse --input novel.txt --output screenplay.json --language zh",
			"qcut-pipeline editor:novel:parse --input story.txt --json",
		]
	),

	// ── Moyin (editor) ──
	"editor:moyin:set-script": ed(
		"editor:moyin:set-script",
		"Push script text to director panel",
		[
			f("--text", "string", "Inline script text", { short: "-t" }),
			f("--script", "string", "Script file path"),
		]
	),
	"editor:moyin:parse": ed(
		"editor:moyin:parse",
		"Trigger Parse Script button",
		[
			f("--model", "string", "Parse model alias (e.g. gmi-glm-5.1)", {
				short: "-m",
			}),
		]
	),
	"editor:moyin:status": ed("editor:moyin:status", "Get pipeline progress", []),
	"editor:moyin:export": ed(
		"editor:moyin:export",
		"Export Script Director data as JSON",
		[
			f(
				"--output",
				"string",
				"Output file path (default: ~/Documents/QCut/exports/)"
			),
		],
		[
			"qcut-pipeline editor:moyin:export --json",
			"qcut-pipeline editor:moyin:export -o screenplay.json",
		]
	),
	"editor:moyin:generate": ed(
		"editor:moyin:generate",
		"Generate a script from a description/idea",
		[
			f("--idea", "string", "Description or idea for the script", {
				short: "-i",
			}),
			f("--genre", "string", "Genre hint (e.g. drama, comedy)"),
			f("--target-duration", "string", "Target duration (e.g. 30s, 1m)"),
		]
	),

	// ── Sticker ──
	"editor:sticker:search": ed(
		"editor:sticker:search",
		"Search the Iconify sticker catalog",
		[
			f("--query", "string", "Sticker search query", { required: true }),
			f("--collection", "string", "Limit results to an Iconify collection"),
			f("--limit", "number", "Maximum results", { default: 24 }),
		],
		["qcut-pipeline editor:sticker:search --query detective --limit 12 --json"]
	),
	"editor:sticker:add": ed(
		"editor:sticker:add",
		"Add a sticker to the timeline at a specific position and time",
		[
			PID,
			f(
				"--provider",
				"string",
				"Set to sticker-lab when resolving a private local reference",
				{ enum: ["sticker-lab"] }
			),
			f(
				"--sticker-id",
				"string",
				"Iconify sticker ID or local Sticker Lab resource ID"
			),
			f(
				"--batch-id",
				"string",
				"Local Sticker Lab batch ID (required with --provider sticker-lab)"
			),
			f(
				"--root",
				"string",
				"Private local reference root (defaults to QCUT_STICKER_LAB_ROOT, then the saved root, then the platform QCut Sticker Lab folder)"
			),
			f("--source", "string", "Path to custom image file (PNG/JPG/GIF/WebP)"),
			f("--x", "number", "X position in pixels", { default: 0 }),
			f("--y", "number", "Y position in pixels", { default: 0 }),
			f("--start-time", "number", "Start time in seconds", { default: 0 }),
			f("--end-time", "number", "End time in seconds", { required: true }),
			f("--width", "number", "Width in pixels"),
			f("--height", "number", "Height in pixels"),
			f("--rotation", "number", "Rotation in degrees", { default: 0 }),
			f("--opacity", "number", "Opacity (0-1)", { default: 1 }),
		],
		[
			"qcut-pipeline editor:sticker:add --project-id <id> --sticker-id fluent-emoji:fire --x 860 --y 440 --start-time 2 --end-time 5 --width 200 --json",
			"qcut editor sticker add --project-id <id> --provider sticker-lab --batch-id jianying-2026-08-23-batch-18-v2 --sticker-id 7134619769205951784 --start-time 2 --end-time 5 --width 200 --json",
			"qcut-pipeline editor:sticker:add --project-id <id> --source /tmp/logo.png --x 50 --y 50 --start-time 0 --end-time 10 --width 100 --json",
		]
	),
	"editor:sticker:update": ed(
		"editor:sticker:update",
		"Update position, size, time, or image of an existing sticker element",
		[
			PID,
			EID,
			f(
				"--source",
				"string",
				"Replace sticker image with new file (PNG/JPG/WebP)"
			),
			f("--sticker-id", "string", "New sticker ID (used with --source)"),
			f("--x", "number", "X position in pixels"),
			f("--y", "number", "Y position in pixels"),
			f("--start-time", "number", "Start time in seconds"),
			f("--end-time", "number", "End time in seconds"),
			f("--width", "number", "Width in pixels"),
			f("--height", "number", "Height in pixels"),
			f("--rotation", "number", "Rotation in degrees"),
			f("--opacity", "number", "Opacity (0-1)"),
		]
	),
	"editor:sticker:remove": ed(
		"editor:sticker:remove",
		"Remove a sticker from the timeline",
		[PID, EID]
	),
	"editor:sticker:list": ed(
		"editor:sticker:list",
		"List all stickers on the timeline",
		[PID],
		["qcut-pipeline editor:sticker:list --project-id <id> --json"]
	),

	// ── Search ──
	"editor:search:query": ed(
		"editor:search:query",
		"Search transcriptions by text",
		[
			PID,
			f("--query", "string", "Search query string", { required: true }),
			f("--case-sensitive", "boolean", "Case-sensitive matching", {
				default: false,
			}),
			f("--whole-word", "boolean", "Match whole words only", {
				default: false,
			}),
			f("--max-results", "number", "Maximum number of results"),
			f("--media-id", "string", "Scope search to a single media item"),
		],
		[
			'qcut-pipeline editor:search:query --project-id <id> --query "hello world" --json',
		]
	),
	"editor:search:status": ed(
		"editor:search:status",
		"List transcription status for all media in a project",
		[PID],
		["qcut-pipeline editor:search:status --project-id <id> --json"]
	),
	"editor:search:index": ed(
		"editor:search:index",
		"Trigger transcription for untranscribed media",
		[PID, f("--media-id", "string", "Scope to a single media item")],
		["qcut-pipeline editor:search:index --project-id <id> --json"]
	),

	// ── State Control ──
	"editor:undo": ed("editor:undo", "Undo last action", []),
	"editor:redo": ed("editor:redo", "Redo last undone action", []),
	"editor:state:snapshot": ed(
		"editor:state:snapshot",
		"Get editor state snapshot (full or partial)",
		[
			f(
				"--include",
				"string",
				"Comma-separated sections: timeline,selection,playhead,media,editor,project"
			),
		]
	),
	...createExtraEditorCommands({ f, ed }),
	...createAudioMixEditorCommands({ f, ed, projectId: PID_ACTIVE }),
};
