/**
 * Session/REPL mode for the CLI.
 *
 * Reads commands line-by-line from stdin and dispatches them through
 * a single CLIPipelineRunner instance, avoiding per-command process
 * startup, env loading, and health check overhead.
 *
 * Usage:
 *   qcut-pipeline --session <<'EOF'
 *   editor:navigator:projects
 *   editor:navigator:open --project-id abc123
 *   generate-image -t "sci-fi city" --count 2
 *   EOF
 *
 * Or interactively:
 *   qcut-pipeline --session
 *   > editor:health
 *   > generate-image -t "A cat"
 *   > exit
 *
 * @module electron/native-pipeline/cli/cli-runner/session
 */

import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { parseLayoutSeed } from "../../transitions/camera-seed.js";
import {
	parseTunnelClock,
	parseTweenClock,
} from "../../transitions/tunnel-clock.js";
import { parseLayoutDraws } from "../../transitions/layout-draws.js";
import type { CLIRunOptions, CLIResult, ProgressFn } from "./types.js";
import type { CLIPipelineRunner } from "./runner.js";
import {
	EditorApiClient,
	createEditorClient,
} from "../../editor/editor-api-client.js";
import { resolveCommandGroup } from "../command-groups.js";
import { emitJsonResult } from "../json-output.js";
import {
	EFFECT_LAB_PARSE_OPTIONS,
	readEffectLabOptions,
} from "../effect-lab-cli-options.js";
import {
	AUDIO_MIX_PARSE_OPTIONS,
	readAudioMixOptions,
} from "../audio-mix-cli-options.js";
import {
	applySessionStateToOptions,
	createEmptySessionState,
	extractSessionCommandPayload,
	loadSessionState,
	saveSessionState,
	updateSessionState,
	type SessionState,
} from "../session-state.js";

/**
 * Shared editor client for session mode.
 * Created once on the first editor command and reused for all subsequent ones.
 */
let sessionClient: EditorApiClient | null = null;
let sessionHealthChecked = false;

/**
 * Get or create the shared editor client for session mode.
 */
export function getSessionClient(options: CLIRunOptions): EditorApiClient {
	if (!sessionClient) {
		sessionClient = createEditorClient(options);
	}
	return sessionClient;
}

/**
 * Check if the session health has already been verified.
 */
export function isSessionHealthChecked(): boolean {
	return sessionHealthChecked;
}

/**
 * Mark session health as checked.
 */
export function markSessionHealthChecked(): void {
	sessionHealthChecked = true;
}

/**
 * Reset session state (for testing).
 */
export function resetSessionState(): void {
	sessionClient = null;
	sessionHealthChecked = false;
}

/** A present but non-numeric flag becomes NaN so range checks reject it. */
function parseStrictSessionNumber({
	value,
}: {
	value: unknown;
}): number | undefined {
	if (typeof value !== "string") return undefined;
	const parsed = parseFiniteSessionNumber({ value });
	return parsed === undefined ? Number.NaN : parsed;
}

function parseFiniteSessionNumber({
	value,
}: {
	value: unknown;
}): number | undefined {
	if (typeof value !== "string") return undefined;
	// Number("") and Number("  ") are 0 — blank flags must not become valid.
	const trimmed = value.trim();
	if (!trimmed) return undefined;
	const parsed = Number(trimmed);
	return Number.isFinite(parsed) ? parsed : undefined;
}

export function parsePointerTiming({
	command,
	values,
}: {
	command: string;
	values: Record<string, unknown>;
}): Pick<CLIRunOptions, "speed" | "holdMs" | "durationMs"> {
	const strict =
		command === "editor:pointer:click" || command === "editor:pointer:sequence";
	const parse = ({
		value,
		rejectInvalid = strict,
	}: {
		value: unknown;
		rejectInvalid?: boolean;
	}) => {
		if (value === undefined) return;
		return (
			parseFiniteSessionNumber({ value }) ??
			(rejectInvalid ? Number.NaN : undefined)
		);
	};
	return {
		holdMs: parse({
			value: values["hold-ms"],
			rejectInvalid:
				command.startsWith("editor:keyboard:") ||
				(command.startsWith("editor:pointer:") &&
					command !== "editor:pointer:drag"),
		}),
		durationMs: parse({ value: values["duration-ms"] }),
		speed: parse({ value: values.speed }),
	};
}

/** Non-strict parseArgs can return true or consume the next flag as a name. */
export function parsePointerIdOperand({
	value,
	args,
	command,
}: {
	value: unknown;
	args: string[];
	command: string;
}): string | undefined {
	if (value === undefined) return;
	if (
		typeof value !== "string" ||
		!value.trim() ||
		(value.startsWith("--") && !args.includes("--pointer-id=" + value))
	) {
		throw new Error(`Missing value for --pointer-id in "${command}"`);
	}
	return value;
}

/**
 * Parse a single command line into CLIRunOptions.
 * Uses lightweight arg parsing without process.exit.
 */
export function parseSessionLine(
	line: string,
	baseOptions: Partial<CLIRunOptions>
): CLIRunOptions | null {
	const trimmed = line.trim();

	// Skip empty lines, comments
	if (!trimmed || trimmed.startsWith("#")) {
		return null;
	}

	// Exit commands
	if (trimmed === "exit" || trimmed === "quit") {
		return null;
	}

	// Tokenize respecting quoted strings
	const tokens = tokenize(trimmed);
	if (tokens.length === 0) return null;

	const group =
		tokens[0] === "transition" || tokens[0] === "effect-lab"
			? resolveCommandGroup(tokens)
			: null;
	const command = group?.command ?? tokens[0];
	const argTokens = group?.remainingArgs ?? tokens.slice(1);

	// Build a minimal options object by parsing known flags
	const parsed = parseSessionArgs({ command, args: argTokens });
	if (parsed.missingValues.length > 0) {
		throw new Error(
			`Missing value for ${parsed.missingValues.join(", ")} in "${command}"`
		);
	}

	return {
		command,
		outputDir: baseOptions.outputDir ?? "./output",
		saveIntermediates: false,
		json: baseOptions.json ?? false,
		flat: baseOptions.flat,
		verbose: baseOptions.verbose ?? false,
		quiet: baseOptions.quiet ?? false,
		// Carry over host/port/token/performance flags from base options
		host: baseOptions.host,
		port: baseOptions.port,
		token: baseOptions.token,
		policy: baseOptions.policy,
		stateDir: baseOptions.stateDir,
		resume: baseOptions.resume,
		skipHealth: baseOptions.skipHealth,
		noCapabilityCheck: baseOptions.noCapabilityCheck,
		projectId: baseOptions.projectId,
		panel: command.startsWith("effect-lab-") ? undefined : baseOptions.panel,
		tab: baseOptions.tab,
		session: baseOptions.session,
		...parsed.options,
		pointerId: parsePointerIdOperand({
			value: parsed.options.pointerId,
			args: argTokens,
			command,
		}),
	};
}

/**
 * Tokenize a string respecting double and single quotes.
 * Supports backslash-escaped quotes inside quoted strings.
 */
function tokenize(input: string): string[] {
	const tokens: string[] = [];
	let current = "";
	let inSingle = false;
	let inDouble = false;
	let escaped = false;

	for (const ch of input) {
		if (escaped) {
			current += ch;
			escaped = false;
			continue;
		}
		if (ch === "\\" && (inDouble || inSingle)) {
			escaped = true;
			continue;
		}
		if (ch === "'" && !inDouble) {
			inSingle = !inSingle;
		} else if (ch === '"' && !inSingle) {
			inDouble = !inDouble;
		} else if (ch === " " && !inSingle && !inDouble) {
			if (current.length > 0) {
				tokens.push(current);
				current = "";
			}
		} else {
			current += ch;
		}
	}
	if (current.length > 0) {
		tokens.push(current);
	}
	return tokens;
}

/**
 * Parse session-mode arguments into a partial CLIRunOptions.
 * Does not call process.exit on errors. Parsing is lenient, so a string flag
 * given no value comes back as `true`; those flags are reported instead of
 * running the command with a value it never got.
 */
function parseSessionArgs({
	args,
	command,
}: {
	args: string[];
	command: string;
}): {
	options: Partial<CLIRunOptions>;
	missingValues: string[];
} {
	const lab = command.startsWith("effect-lab-");
	const strict = command.startsWith("transition-") || lab;
	try {
		const options = {
			model: { type: "string", short: "m" },
			text: { type: "string", short: "t" },
			"image-url": { type: "string" },
			"video-url": { type: "string" },
			"audio-url": { type: "string" },
			"reference-images": { type: "string", multiple: true },
			"keyframe-images": { type: "string", multiple: true },
			"keyframe-indexes": { type: "string", multiple: true },
			"output-dir": { type: "string", short: "o" },
			engine: { type: "string" },
			preset: { type: "string" },
			"tunnel-clock": { type: "string" },
			"tween-clock": { type: "string" },
			"layout-draws": { type: "string" },
			seed: { type: "string" },
			"input-a": { type: "string" },
			"input-b": { type: "string" },
			output: { type: "string" },
			host: { type: "string" },
			port: { type: "string" },
			policy: { type: "string" },
			resume: { type: "string" },
			"state-dir": { type: "string" },
			"session-name": { type: "string" },
			before: { type: "string" },
			after: { type: "string" },
			threshold: { type: "string" },
			duration: { type: "string", short: "d" },
			"aspect-ratio": { type: "string" },
			ratio: { type: "string" },
			aspect: { type: "string" },
			resolution: { type: "string" },
			"project-id": { type: "string" },
			"media-id": { type: "string" },
			"element-id": { type: "string" },
			"job-id": { type: "string" },
			source: { type: "string" },
			"source-id": { type: "string" },
			"capture-mode": { type: "string" },
			"recording-quality": { type: "string" },
			data: { type: "string" },
			items: { type: "string" },
			sources: { type: "string" },
			"append-to-track": { type: "string" },
			"match-media": { type: "string" },
			color: { type: "string" },
			...AUDIO_MIX_PARSE_OPTIONS,
			...EFFECT_LAB_PARSE_OPTIONS,
			input: { type: "string", short: "i" },
			category: { type: "string" },
			query: { type: "string" },
			limit: { type: "string" },
			elements: { type: "string" },
			time: { type: "string" },
			frame: { type: "string" },
			summary: { type: "boolean" },
			fields: { type: "string" },
			"new-name": { type: "string" },
			name: { type: "string" },
			open: { type: "boolean", default: false },
			"wait-ready": { type: "boolean", default: false },
			"timeout-ms": { type: "string" },
			filename: { type: "string" },
			panel: { type: "string" },
			tab: { type: "string" },
			url: { type: "string" },
			count: { type: "string" },
			prompts: { type: "string", multiple: true },
			value: { type: "string" },
			checked: { type: "boolean" },
			"no-checked": { type: "boolean", default: false },
			ref: { type: "string" },
			target: { type: "string" },
			from: { type: "string" },
			to: { type: "string" },
			"from-ref": { type: "string" },
			"to-ref": { type: "string" },
			"from-x": { type: "string" },
			"from-y": { type: "string" },
			"to-x": { type: "string" },
			"to-y": { type: "string" },
			"normalized-x": { type: "string" },
			"normalized-y": { type: "string" },
			"from-normalized-x": { type: "string" },
			"from-normalized-y": { type: "string" },
			"to-normalized-x": { type: "string" },
			"to-normalized-y": { type: "string" },
			"to-time": { type: "string" },
			speed: { type: "string" },
			"skip-idle": { type: "boolean", default: false },
			"wait-for": { type: "string" },
			"event-track": { type: "string" },
			plan: { type: "string" },
			"delta-x": { type: "string" },
			"delta-y": { type: "string" },
			// pointer, keyboard, and sequence options
			foreground: { type: "boolean", default: false },
			keys: { type: "string" },
			actions: { type: "string" },
			record: { type: "string" },
			"to-index": { type: "string" },
			via: { type: "string" },
			"hold-ms": { type: "string" },
			"duration-ms": { type: "string" },
			steps: { type: "string" },
			"release-delay-ms": { type: "string" },
			"interval-ms": { type: "string" },
			verify: { type: "boolean" },
			"no-verify": { type: "boolean", default: false },
			dnd: { type: "string" },
			"drag-start-timeout-ms": { type: "string" },
			modifiers: { type: "string" },
			button: { type: "string" },
			"click-count": { type: "string" },
			"key-events": { type: "boolean", default: false },
			files: { type: "string" },
			"seek-mode": { type: "string" },
			"window-id": { type: "string" },
			"pointer-id": { type: "string" },
			force: { type: "boolean", default: false },
			discard: { type: "boolean", default: false },
			replace: { type: "boolean", default: false },
			poll: { type: "boolean", default: false },
			json: { type: "boolean", default: false },
			flat: { type: "boolean", default: false },
			"negative-prompt": { type: "string" },
			"voice-id": { type: "string" },
			// sticker options
			x: { type: "string" },
			y: { type: "string" },
			opacity: { type: "string" },
			rotation: { type: "string" },
			"sticker-id": { type: "string" },
			"start-time": { type: "string" },
			"end-time": { type: "string" },
			width: { type: "string" },
			height: { type: "string" },
			fps: { type: "string" },
		} as const;
		const { values } = parseArgs({ args, options, strict });
		const missingValues = Object.entries(options)
			.filter(([name, option]) => {
				if (option.type !== "string") return false;
				const value: unknown = values[name as keyof typeof options];
				return Array.isArray(value) ? value.includes(true) : value === true;
			})
			.map(([name]) => `--${name}`);

		const result: Partial<CLIRunOptions> = {};
		if (values.model) result.model = values.model as string;
		if (values.text) result.text = values.text as string;
		if (values["image-url"]) result.imageUrl = values["image-url"] as string;
		if (values["video-url"]) result.videoUrl = values["video-url"] as string;
		if (values["audio-url"]) result.audioUrl = values["audio-url"] as string;
		if (values["reference-images"])
			result.referenceImages = values["reference-images"] as string[];
		if (values["keyframe-images"])
			result.keyframeImages = values["keyframe-images"] as string[];
		if (values["keyframe-indexes"])
			result.keyframeIndexes = values["keyframe-indexes"] as string[];
		if (typeof values.engine === "string") result.engine = values.engine;
		if (typeof values.preset === "string") result.preset = values.preset;
		if (command === "transition-render" && values.seed !== undefined)
			result.seed = parseLayoutSeed({ value: values.seed });
		if (command === "transition-render" && values["layout-draws"] !== undefined)
			result.layoutDraws = parseLayoutDraws({ value: values["layout-draws"] });
		if (command === "transition-render" && values["tween-clock"] !== undefined)
			result.tweenClock = parseTweenClock({ value: values["tween-clock"] });
		if (command === "transition-render" && values["tunnel-clock"] !== undefined)
			result.tunnelClock = parseTunnelClock({ value: values["tunnel-clock"] });
		if (typeof values["input-a"] === "string")
			result.inputA = values["input-a"];
		if (typeof values["input-b"] === "string")
			result.inputB = values["input-b"];
		if (typeof values.output === "string") result.output = values.output;
		if (values["output-dir"]) result.outputDir = values["output-dir"] as string;
		if (values.host) result.host = values.host as string;
		if (values.port) result.port = values.port as string;
		if (values.policy) result.policy = values.policy as string;
		if (values.resume) result.resume = values.resume as string;
		if (values["state-dir"]) result.stateDir = values["state-dir"] as string;
		if (values["session-name"])
			result.sessionName = values["session-name"] as string;
		if (values.before) result.before = values.before as string;
		if (values.after) result.after = values.after as string;
		if (values.threshold) {
			const parsed = parseFloat(values.threshold as string);
			if (!Number.isNaN(parsed)) result.threshold = parsed;
		}
		if (typeof values.duration === "string") result.duration = values.duration;
		if (values["aspect-ratio"] || values.ratio || values.aspect) {
			result.aspectRatio = (values["aspect-ratio"] ??
				values.ratio ??
				values.aspect) as string;
		}
		if (values.resolution) result.resolution = values.resolution as string;
		if (values["project-id"]) result.projectId = values["project-id"] as string;
		if (values["media-id"]) result.mediaId = values["media-id"] as string;
		if (values["element-id"]) result.elementId = values["element-id"] as string;
		if (values["job-id"]) result.jobId = values["job-id"] as string;
		if (values.source) result.source = values.source as string;
		if (values["source-id"]) result.sourceId = values["source-id"] as string;
		if (values["capture-mode"])
			result.captureMode = values["capture-mode"] as string;
		if (values["recording-quality"])
			result.recordingQuality = values["recording-quality"] as string;
		if (values.data) result.data = values.data as string;
		if (values.items) result.items = values.items as string;
		if (values.sources) result.sources = values.sources as string;
		if (values["append-to-track"])
			result.appendToTrack = values["append-to-track"] as string;
		if (values["match-media"])
			result.matchMedia = values["match-media"] as string;
		if (values.color) result.color = values.color as string;
		Object.assign(result, readAudioMixOptions(values));
		if (lab) {
			Object.assign(result, readEffectLabOptions({ values }));
			if (typeof values.input === "string") result.input = values.input;
			if (typeof values.category === "string")
				result.category = values.category;
			if (typeof values.query === "string") result.query = values.query;
			if (values.limit !== undefined) result.limit = Number(values.limit);
		}
		if (values.elements) result.elements = values.elements as string;
		if (values["new-name"]) result.newName = values["new-name"] as string;
		if (values.name) result.name = values.name as string;
		if (values.open) result.open = true;
		if (values["wait-ready"]) result.waitReady = true;
		if (values["timeout-ms"]) {
			const parsed = parseFiniteSessionNumber({
				value: values["timeout-ms"],
			});
			if (parsed !== undefined) result.timeoutMs = parsed;
		}
		if (values.filename) result.filename = values.filename as string;
		if (values.panel) result.panel = values.panel as string;
		if (values.tab) result.tab = values.tab as string;
		if (values.url) result.url = values.url as string;
		if (values["negative-prompt"])
			result.negativePrompt = values["negative-prompt"] as string;
		if (values["voice-id"]) result.voiceId = values["voice-id"] as string;
		if (values.value) result.selectValue = values.value as string;
		if (values["no-checked"]) result.checked = false;
		else if (typeof values.checked === "boolean")
			result.checked = values.checked;
		if (values.ref) result.ref = values.ref as string;
		if (values.target) result.target = values.target as string;
		if (values.from) result.from = values.from as string;
		if (values.to) result.to = values.to as string;
		if (values["from-ref"]) result.fromRef = values["from-ref"] as string;
		if (values["to-ref"]) result.toRef = values["to-ref"] as string;
		result.fromX = parseFiniteSessionNumber({ value: values["from-x"] });
		result.fromY = parseFiniteSessionNumber({ value: values["from-y"] });
		result.toX = parseFiniteSessionNumber({ value: values["to-x"] });
		result.toY = parseFiniteSessionNumber({ value: values["to-y"] });
		result.normalizedX = parseFiniteSessionNumber({
			value: values["normalized-x"],
		});
		result.normalizedY = parseFiniteSessionNumber({
			value: values["normalized-y"],
		});
		result.fromNormalizedX = parseFiniteSessionNumber({
			value: values["from-normalized-x"],
		});
		result.fromNormalizedY = parseFiniteSessionNumber({
			value: values["from-normalized-y"],
		});
		result.toNormalizedX = parseFiniteSessionNumber({
			value: values["to-normalized-x"],
		});
		result.toNormalizedY = parseFiniteSessionNumber({
			value: values["to-normalized-y"],
		});
		result.toTime = parseFiniteSessionNumber({ value: values["to-time"] });
		Object.assign(result, parsePointerTiming({ command, values }));
		if (values["skip-idle"]) result.skipIdle = true;
		if (values["wait-for"]) result.waitFor = values["wait-for"] as string;
		if (values["event-track"])
			result.eventTrack = values["event-track"] as string;
		if (values.plan) result.plan = values.plan as string;
		result.deltaX = parseFiniteSessionNumber({ value: values["delta-x"] });
		result.deltaY = parseFiniteSessionNumber({ value: values["delta-y"] });
		if (values.foreground) result.foreground = true;
		if (values.keys) result.keys = values.keys as string;
		if (values.actions) result.actions = values.actions as string;
		if (values.record) result.record = values.record as string;
		result.toIndex = parseFiniteSessionNumber({ value: values["to-index"] });
		if (values.via) result.via = values.via as string;
		result.steps = parseFiniteSessionNumber({ value: values.steps });
		result.releaseDelayMs = parseFiniteSessionNumber({
			value: values["release-delay-ms"],
		});
		result.intervalMs = parseFiniteSessionNumber({
			value: values["interval-ms"],
		});
		if (values["no-verify"]) result.verify = false;
		else if (typeof values.verify === "boolean") result.verify = values.verify;
		if (values.dnd) result.dnd = values.dnd as string;
		result.dragStartTimeoutMs = parseFiniteSessionNumber({
			value: values["drag-start-timeout-ms"],
		});
		if (values.modifiers) result.modifiers = values.modifiers as string;
		if (values.button) result.button = values.button as string;
		result.clickCount = parseStrictSessionNumber({
			value: values["click-count"],
		});
		if (values["key-events"]) result.keyEvents = true;
		if (values.files) result.files = values.files as string;
		if (values["seek-mode"]) result.seekMode = values["seek-mode"] as string;
		// Strict, as in the one-shot parser: unreadable text stays NaN.
		if (typeof values["pointer-id"] === "string")
			result.pointerId = values["pointer-id"];
		result.windowId = parseStrictSessionNumber({ value: values["window-id"] });
		if (values.force) result.force = true;
		if (values.discard) result.discard = true;
		if (values.replace) result.replace = true;
		if (values.poll) result.poll = true;
		if (values.json) result.json = true;
		if (values.flat) result.flat = true;
		if (values.frame !== undefined)
			result.seekFrame =
				parseFiniteSessionNumber({ value: values.frame }) ?? Number.NaN;
		if (values.summary) result.timelineSummary = true;
		if (values.fields !== undefined)
			result.timelineFields = values.fields as string;
		if (values.time) {
			// Text that is not a number passes through for the command to refuse.
			result.seekTime =
				parseFiniteSessionNumber({ value: values.time }) ??
				(values.time as string);
		}
		if (values.count) {
			result.count = Number.isNaN(parseInt(values.count as string, 10))
				? undefined
				: parseInt(values.count as string, 10);
		}
		if (values.prompts) result.prompts = values.prompts as string[];
		// sticker options
		if (values.x !== undefined) result.x = Number(values.x);
		if (values.y !== undefined) result.y = Number(values.y);
		if (values.opacity !== undefined) result.opacity = Number(values.opacity);
		if (values.rotation !== undefined)
			result.rotation = Number(values.rotation);
		if (values["sticker-id"]) result.stickerId = values["sticker-id"] as string;
		// NaN for text that is not a number; the runner refuses it.
		if (values["start-time"] !== undefined)
			result.startTime =
				parseFiniteSessionNumber({ value: values["start-time"] }) ?? Number.NaN;
		if (values["end-time"] !== undefined)
			result.endTime =
				parseFiniteSessionNumber({ value: values["end-time"] }) ?? Number.NaN;
		if (values.width !== undefined) result.width = Number(values.width);
		if (values.height !== undefined) result.height = Number(values.height);
		if (values.fps !== undefined) result.fps = Number(values.fps);

		return { options: result, missingValues };
	} catch (error) {
		if (strict) throw error;
		// If parsing fails, return empty — runner will report the error
		return { options: {}, missingValues: [] };
	}
}

/**
 * Run the CLI in session mode: read commands line-by-line and dispatch them.
 */
export async function runSession(
	runner: CLIPipelineRunner,
	baseOptions: Partial<CLIRunOptions>,
	onProgress: ProgressFn
): Promise<void> {
	const isInteractive = process.stdin.isTTY === true;
	const output = baseOptions.json ? "json" : "text";
	let activeSessionState: SessionState | null = null;
	let sessionBaseOptions = { ...baseOptions };

	if (baseOptions.resume) {
		activeSessionState =
			loadSessionState({
				sessionName: baseOptions.resume,
				stateDir: baseOptions.stateDir,
			}) ?? createEmptySessionState({ sessionName: baseOptions.resume });
		const hydrated = applySessionStateToOptions({
			options: {
				command: "__session__",
				outputDir: sessionBaseOptions.outputDir ?? "./output",
				saveIntermediates: false,
				json: sessionBaseOptions.json ?? false,
				verbose: sessionBaseOptions.verbose ?? false,
				quiet: sessionBaseOptions.quiet ?? false,
				host: sessionBaseOptions.host,
				port: sessionBaseOptions.port,
				token: sessionBaseOptions.token,
				policy: sessionBaseOptions.policy,
				stateDir: sessionBaseOptions.stateDir,
				resume: sessionBaseOptions.resume,
				session: true,
				projectId: sessionBaseOptions.projectId,
				panel: sessionBaseOptions.panel,
				tab: sessionBaseOptions.tab,
				skipHealth: sessionBaseOptions.skipHealth,
				noCapabilityCheck: sessionBaseOptions.noCapabilityCheck,
			},
			sessionState: activeSessionState,
		});
		sessionBaseOptions = {
			...sessionBaseOptions,
			host: hydrated.host,
			port: hydrated.port,
			projectId: hydrated.projectId,
			panel: hydrated.panel,
			tab: hydrated.tab,
		};
	}

	if (isInteractive) {
		process.stderr.write("qcut-pipeline session mode. Type 'exit' to quit.\n");
	}

	const rl = createInterface({
		input: process.stdin,
		output: isInteractive ? process.stderr : undefined,
		prompt: isInteractive ? "> " : "",
		terminal: isInteractive,
	});

	if (isInteractive) {
		rl.prompt();
	}

	for await (const line of rl) {
		let options: CLIRunOptions | null;
		try {
			options = parseSessionLine(line, sessionBaseOptions);
		} catch (err) {
			// A malformed line is reported and skipped, never run half-parsed.
			const msg = err instanceof Error ? err.message : String(err);
			if (output === "json") {
				emitJsonResult(line.trim().split(/\s+/)[0] ?? "", {
					success: false,
					error: msg,
				});
			} else {
				process.stderr.write(`Error: ${msg}\n`);
			}
			if (isInteractive) rl.prompt();
			continue;
		}
		if (!options) {
			// null means skip (comment/empty) or exit
			const trimmed = line.trim();
			if (trimmed === "exit" || trimmed === "quit") {
				break;
			}
			if (isInteractive) rl.prompt();
			continue;
		}

		const startTime = Date.now();

		try {
			const result = await runner.run(options, onProgress);
			if (result.success && (options.host || options.port)) {
				sessionBaseOptions = {
					...sessionBaseOptions,
					host: options.host ?? sessionBaseOptions.host,
					port: options.port ?? sessionBaseOptions.port,
				};
			}
			if (options.command === "editor:session:load" && result.success) {
				const payload = extractSessionCommandPayload({ value: result.data });
				if (payload) {
					activeSessionState = payload.session;
					sessionBaseOptions = {
						...sessionBaseOptions,
						resume: payload.session.sessionName,
						stateDir: options.stateDir ?? sessionBaseOptions.stateDir,
						host: payload.session.host,
						port: payload.session.port,
						projectId: payload.session.projectId,
						panel: payload.session.lastPanel,
						tab: payload.session.lastTab,
					};
				}
			}
			if (sessionBaseOptions.resume && activeSessionState) {
				activeSessionState = updateSessionState({
					sessionState: activeSessionState,
					options,
					result,
				});
				saveSessionState({
					sessionState: activeSessionState,
					stateDir: sessionBaseOptions.stateDir ?? options.stateDir,
				});
				sessionBaseOptions = {
					...sessionBaseOptions,
					host: activeSessionState.host,
					port: activeSessionState.port,
					projectId: activeSessionState.projectId,
					panel: activeSessionState.lastPanel,
					tab: activeSessionState.lastTab,
				};
			}

			if (output === "json") {
				emitJsonResult(
					options.command,
					result,
					{ sessionDuration: (Date.now() - startTime) / 1000 },
					{ flat: options.flat }
				);
			} else if (result.success) {
				if (result.outputPath) {
					process.stderr.write(`Output: ${result.outputPath}\n`);
				}
				if (result.data !== undefined) {
					console.log(JSON.stringify(result.data, null, 2));
				}
			} else {
				process.stderr.write(`Error: ${result.error}\n`);
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			if (output === "json") {
				emitJsonResult(options.command, {
					success: false,
					error: msg,
				});
			} else {
				process.stderr.write(`Error: ${msg}\n`);
			}
		}

		if (isInteractive) rl.prompt();
	}
}
