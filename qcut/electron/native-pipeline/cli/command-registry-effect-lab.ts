import type { CommandDef, FlagDef } from "./command-registry-types.js";

function flag(
	name: string,
	type: FlagDef["type"],
	description: string,
	options?: Partial<FlagDef>
): FlagDef {
	return { name, type, description, ...options };
}

function command({
	name,
	description,
	flags,
	examples,
}: {
	name: string;
	description: string;
	flags: FlagDef[];
	examples: string[];
}): CommandDef {
	return { name, description, category: "effect-lab", flags, examples };
}

const BROWSE_FLAGS = [
	flag("--query", "string", "Search title, IDs, panel, or category"),
	flag("--panel", "string", "Effect panel", {
		enum: ["effects2", "face-prop"],
	}),
	flag("--category", "string", "Category ID or localized category name"),
	flag("--installed-only", "boolean", "Only return locally installed effects"),
	flag("--supported-only", "boolean", "Only return renderable effects"),
	flag("--limit", "number", "Return at most this many matching effects"),
];

const nativeCommands: Record<string, CommandDef> = {
	"effect-lab-list": command({
		name: "effect-lab-list",
		description: "List effects available to QCut's local Effect Lab",
		flags: BROWSE_FLAGS,
		examples: [
			"qcut effect-lab list --supported-only --limit 20 --json",
			"qcut effect-lab list --panel face-prop --json",
		],
	}),
	"effect-lab-search": command({
		name: "effect-lab-search",
		description: "Search QCut's local Effect Lab by title, ID, or category",
		flags: BROWSE_FLAGS.map((definition) =>
			definition.name === "--query"
				? { ...definition, required: true }
				: definition
		),
		examples: [
			'qcut effect-lab search --query "发光" --json',
			'qcut effect-lab search --query "运镜" --supported-only --limit 10 --json',
		],
	}),
	"effect-lab-doctor": command({
		name: "effect-lab-doctor",
		description: "Check the local Effect Lab runtime, bridge, and cache",
		flags: [],
		examples: ["qcut effect-lab doctor --json"],
	}),
	"effect-lab-render": command({
		name: "effect-lab-render",
		description: "Render one local Effect Lab effect onto a video",
		flags: [
			flag(
				"--effect",
				"string",
				"Effect title, QCut ID, effect ID, or resource ID",
				{
					required: true,
				}
			),
			flag("--input", "string", "Input video path", { required: true }),
			flag("--output", "string", "Output MP4 path"),
			flag("--start-time", "number", "Effect start time in seconds", {
				default: 0,
			}),
			flag("--duration", "number", "Effect duration in seconds"),
			flag("--fps", "number", "Output frame rate", { default: 30 }),
			flag("--width", "number", "Output width; defaults to the input width"),
			flag("--height", "number", "Output height; defaults to the input height"),
			flag(
				"--adjust",
				"string[]",
				"Repeatable normalized slider assignment, for example effects_adjust_intensity=0.8"
			),
		],
		examples: [
			'qcut effect-lab render --effect "胶片框" --input input.mp4 --output output.mp4',
			"qcut effect-lab render --effect 7538317048565203509 --input input.mp4 --adjust effects_adjust_intensity=0.8 --json",
		],
	}),
};

export const EFFECT_LAB_COMMANDS: Record<string, CommandDef> = {
	...nativeCommands,
	"effect-lab-list-independent": command({
		name: "effect-lab-list-independent",
		description:
			"List built-in QCut effects available without a native runtime",
		flags: [
			...BROWSE_FLAGS,
			flag(
				"--catalog-only",
				"boolean",
				"List metadata without checking local assets. Cannot combine with availability filters."
			),
		],
		examples: [
			"qcut effect-lab list-independent --catalog-only --json",
			"qcut effect-lab list-independent --query 迷茫 --supported-only --json",
		],
	}),
	"effect-lab-render-independent": command({
		name: "effect-lab-render-independent",
		description:
			"Render an independent effect on a video or still image with QCut and FFmpeg",
		flags: [
			...nativeCommands["effect-lab-render"].flags.map((entry) => {
				if (entry.name === "--input")
					return {
						...entry,
						description:
							"Primary video or still image. Stills run through the end of the effect window.",
					};
				if (entry.name === "--output")
					return {
						...entry,
						description:
							"MP4 (H.264) or lossless MKV (FFV1 with alpha). Defaults to MP4.",
					};
				return entry;
			}),
			flag(
				"--effect-input",
				"string[]",
				"Repeat for template slots 2 onward. Each video starts with the effect and holds its last frame. Empty slots use the primary input."
			),
		],
		examples: [
			'qcut effect-lab render-independent --effect "马赛克" --adjust effects_adjust_blur=0.25 --input in.mp4 --output out.mp4',
			'qcut effect-lab render-independent --effect "迷茫" --input portrait.png --duration 3 --output clip.mp4 --json',
			'qcut effect-lab render-independent --effect "窗口叠层" --input layered.png --duration 2 --output overlay.mkv --json',
			'qcut effect-lab render-independent --effect "悬空展示" --input a.mp4 --effect-input b.png --effect-input c.mp4 --output gallery.mp4',
		],
	}),
};
