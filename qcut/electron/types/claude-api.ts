/** Shared type definitions for Claude Code Integration API. */
import type {
	ClipTransitionTuningKeyframes,
	TransitionCameraLayout,
} from "@qcut/editor-core";
import type { JianyingTextRuntimeReference } from "../jianying-text-runtime/jianying-text-runtime-contract.js";
import type { StickerLabRestrictedMediaMetadata } from "./sticker-lab-media-metadata.js";
import type {
	ExportAudioValidation,
	ExportPeakCorrection,
} from "./export-audio-validation.js";
import type {
	ClaudeAudioMixBus,
	ClaudeTrackAudioSettings,
} from "./claude-audio-mix-api.js";

// Response Types

export interface ClaudeAPIResponse<T> {
	success: boolean;
	data?: T;
	error?: string;
	timestamp: number;
	correlationId?: CorrelationId;
	lifecycle?: CommandLifecycle;
}

export type CorrelationId = string;
export const CLAUDE_COMMAND_STATES = {
	PENDING: "pending",
	ACCEPTED: "accepted",
	APPLYING: "applying",
	APPLIED: "applied",
	FAILED: "failed",
} as const;
export type CommandState =
	(typeof CLAUDE_COMMAND_STATES)[keyof typeof CLAUDE_COMMAND_STATES];

export interface CommandLifecycle {
	state: CommandState;
	createdAt: number;
	acceptedAt?: number;
	appliedAt?: number;
	failedAt?: number;
	error?: string;
	duration?: number;
}

export interface CommandRecord extends CommandLifecycle {
	correlationId: CorrelationId;
	command: string;
	params: Record<string, unknown>;
}
// Media Types

export interface MediaFile {
	id: string;
	name: string;
	type: "video" | "audio" | "image";
	path: string;
	size: number;
	/** Seconds; for video, the length of the video stream. */
	duration?: number;
	/** Encoded raster before the display matrix, retained for existing clients. */
	dimensions?: { width: number; height: number };
	/** CCW degrees, matching ffprobe display-matrix side data. */
	rotation?: number;
	displayDimensions?: { width: number; height: number };
	/** Frames per second, for video. */
	fps?: number;
	/** Video codec and pixel format, as ffprobe names them. */
	codec?: string;
	pixelFormat?: string;
	/** WebM/Matroska alpha_mode tag of a VP8/VP9 stream; 0 when absent. */
	alphaMode?: number;
	/** The video carries an alpha channel (see ffmpeg/video-alpha.ts). */
	hasAlpha?: boolean;
	createdAt: number;
	modifiedAt: number;
	metadata?: StickerLabRestrictedMediaMetadata | Record<string, unknown>;
}

export interface MediaMetadata {
	duration?: number;
	width?: number;
	height?: number;
	fps?: number;
	codec?: string;
	bitrate?: number;
	audioCodec?: string;
	audioChannels?: number;
	sampleRate?: number;
}
// Timeline Types (Claude-compatible format for export/import)

export interface ClaudeTimeline {
	name: string;
	duration: number;
	width: number;
	height: number;
	fps: number;
	tracks: ClaudeTrack[];
	/**
	 * The 3D LUT cubes the clips' filter effects refer to, by id: an effect
	 * holds `{ sharedCubeId }` where its cube would be, so a filter on many
	 * clips is carried once. Absent when no clip refers to one.
	 */
	sharedCubes?: Record<
		string,
		{
			size: number;
			domainMin: [number, number, number];
			domainMax: [number, number, number];
			values: number[];
		}
	>;
	/**
	 * Ids of cubes that clips refer to but the project does not hold, so
	 * `sharedCubes` cannot carry them: those filters draw nothing, and a
	 * manifest that refers to them is refused until the filter is put on
	 * the clip again. Absent when every cube is there.
	 */
	missingSharedCubes?: string[];
	/**
	 * Id of the project this snapshot was taken from. A request without a
	 * projectId snapshots the currently open project, so consumers that
	 * receive an explicit target projectId must compare it against this value.
	 */
	projectId?: string;
	/** The project's buses and master; each audio track names its bus. */
	audioMix?: { master: ClaudeAudioMixBus; buses: ClaudeAudioMixBus[] };
	/**
	 * True when the project was not loaded in the editor and this is the
	 * project as it was last saved (N23); absent for the open project.
	 */
	readFromStorage?: true;
}

export interface ClaudeTrack {
	id?: string;
	index: number;
	name: string;
	type: string;
	isMain?: boolean;
	elements: ClaudeElement[];
	transitions?: ClaudeTransition[];
	hidden?: boolean;
	/** A locked track refuses every edit, so a refused move can say why. */
	locked?: boolean;
	/** Default colour for clips on this track that set none of their own. */
	colorLabel?: string;
	muted?: boolean;
	/** Mixer settings of a track that carries audio. */
	audio?: ClaudeTrackAudioSettings;
}

export interface ClaudeTransition {
	id?: string;
	fromElementId: string;
	toElementId: string;
	presetId: string;
	engine?: "qcut" | "jianying-local";
	packageHash?: string;
	cameraLayout?: TransitionCameraLayout;
	type: string;
	duration: number;
	direction?: "left" | "right" | "up" | "down";
	easing?: "linear" | "easeInOut" | "easeInOutQuint";
	tuning?: Record<string, unknown>;
	tuningKeyframes?: ClipTransitionTuningKeyframes;
	maskShape?: string;
}

export type ClaudeTrackType =
	| "media"
	| "effect"
	| "text"
	| "audio"
	| "sticker"
	| "captions"
	| "adjustment"
	| "remotion"
	| "hyperframes"
	| "markdown";

/**
 * The clip colour labels the editor offers. Mirrors TIMELINE_COLOR_LABELS in
 * apps/web/src/lib/timeline/timeline-color-labels.ts, which electron cannot
 * import; a guard test keeps the two in step.
 */
export const CLAUDE_TIMELINE_COLOR_LABELS = [
	"violet",
	"blue",
	"green",
	"yellow",
	"red",
	"rose",
	"orange",
	"mango",
] as const;

/** Whether `value` names a clip colour label. */
export function isClaudeTimelineColorLabel(value: unknown): value is string {
	return (
		typeof value === "string" &&
		(CLAUDE_TIMELINE_COLOR_LABELS as readonly string[]).includes(value)
	);
}

export interface ClaudeTrackOperationRequest {
	action:
		| "create"
		| "update"
		| "move"
		| "delete"
		| "add-transition"
		| "color-clips";
	trackId?: string;
	type?: ClaudeTrackType;
	name?: string;
	index?: number;
	/** update/move: put the track directly above (or below) this track. */
	aboveTrackId?: string;
	belowTrackId?: string;
	ripple?: boolean;
	force?: boolean;
	transition?: ClaudeTransition;
	/**
	 * create/update: the track's default clip colour (null clears it).
	 * color-clips: the colour to give the clips (null clears theirs).
	 */
	colorLabel?: string | null;
	/** create/update: the track's mute, visibility and lock switches. */
	muted?: boolean;
	hidden?: boolean;
	locked?: boolean;
	/** color-clips: the clips to colour; omit to colour every clip on trackId. */
	elementIds?: string[];
}

export interface ClaudeTrackOperationResponse {
	success: boolean;
	trackId?: string;
	transitionId?: string;
	index?: number;
	tracks: Array<{
		id: string;
		index: number;
		type: string;
		name: string;
		elementCount: number;
		isMain?: boolean;
		colorLabel?: string;
		muted?: boolean;
		hidden?: boolean;
		locked?: boolean;
	}>;
	/** color-clips: how many clips changed colour. */
	updatedCount?: number;
	/** color-clips: requested clips that were left alone, and why. */
	skipped?: Array<{ elementId: string; reason: string }>;
	error?: string;
}

export interface ClaudeTextProperties {
	textTemplateId?: string;
	language?: string;
	stylePresetId?: string;
	fontAsset?: {
		kind: "local-font";
		source: "jianying-cache";
		assetId: string;
		cssFamily: string;
		familyName: string;
		fullName: string;
		postscriptName: string;
	};
	jianyingTextStyle?: JianyingTextRuntimeReference;
	fontSize?: number;
	fontFamily?: string;
	color?: string;
	backgroundColor?: string;
	textAlign?: "left" | "center" | "right";
	fontWeight?: "normal" | "bold";
	fontStyle?: "normal" | "italic";
	textDecoration?: "none" | "underline" | "line-through";
	x?: number;
	y?: number;
	width?: number;
	height?: number;
	rotation?: number;
	scaleX?: number;
	scaleY?: number;
	opacity?: number;
	letterSpacing?: number;
	lineHeight?: number;
	verticalAlign?: "top" | "middle" | "bottom";
	strokeColor?: string;
	strokeWidth?: number;
	strokeOpacity?: number;
	backgroundOpacity?: number;
	backgroundRadius?: number;
	backgroundPadding?: number;
	shadowColor?: string;
	shadowOpacity?: number;
	shadowOffsetX?: number;
	shadowOffsetY?: number;
	shadowBlur?: number;
	glowColor?: string;
	glowOpacity?: number;
	glowBlur?: number;
	curve?: number;
	animationType?: "none" | "fade" | "slide-up" | "slide-left";
	animationDuration?: number;
	animationDelay?: number;
	/** Untrusted JSON; the renderer validates and normalizes it before use. */
	textAnimations?: unknown;
	/**
	 * Declarative preset request for CLI and timeline manifests. The renderer
	 * resolves this against the bundled preset catalog and stores textAnimations.
	 */
	textAnimationPreset?: {
		phase: "entrance" | "exit" | "loop";
		presetId: string;
		duration?: number;
		delay?: number;
	};
	keyframes?: Record<string, unknown>;
	blendMode?:
		| "normal"
		| "multiply"
		| "screen"
		| "overlay"
		| "darken"
		| "lighten";
	trackingTargetId?: string;
	trackingOffsetX?: number;
	trackingOffsetY?: number;
	trackingRotation?: boolean;
}

export interface ClaudeSpeedKeyframe {
	id: string;
	frame: number;
	value: number;
	easing: "linear" | "easeIn" | "easeOut" | "easeInOut" | "spring";
}

export interface ClaudeMediaTimingProperties {
	playbackRate?: number;
	speedKeyframes?: ClaudeSpeedKeyframe[];
	reverse?: boolean;
	freezeFrameTime?: number;
	freezeFrameDuration?: number;
	preservePitch?: boolean;
	frameInterpolation?: "none" | "blend" | "motion-compensated" | "neural";
}

export interface ClaudeElement
	extends ClaudeTextProperties,
		ClaudeMediaTimingProperties {
	id: string;
	trackId?: string;
	trackIndex: number;
	startTime: number;
	endTime: number;
	duration: number;
	timelineDuration?: number;
	type:
		| "video"
		| "audio"
		| "image"
		| "text"
		| "sticker"
		| "adjustment"
		| "captions"
		| "remotion"
		| "hyperframes"
		| "media"
		| "effect"
		| "markdown";
	targetElementId?: string;
	sourceId?: string;
	sourceName?: string;
	mediaId?: string;
	stickerAssetId?: string;
	stickerId?: string;
	/** Input geometry is already in QCut's canonical canvas percentages. */
	stickerGeometrySpace?: "canvas-percent";
	/** Untrusted deterministic sticker source descriptor from the renderer. */
	stickerRuntime?: unknown;
	maintainAspectRatio?: boolean;
	animationInType?:
		| "none"
		| "fade"
		| "slide-left"
		| "slide-right"
		| "slide-up"
		| "slide-down"
		| "zoom-in"
		| "zoom-out";
	animationInDuration?: number;
	animationOutType?:
		| "none"
		| "fade"
		| "slide-left"
		| "slide-right"
		| "slide-up"
		| "slide-down"
		| "zoom-in"
		| "zoom-out";
	animationOutDuration?: number;
	animationLoopType?:
		| "none"
		| "pulse"
		| "drift"
		| "spin"
		| "wobble"
		| "bounce"
		| "blink";
	animationLoopIntensity?: number;
	zIndex?: number;
	content?: string;
	/** A bilingual caption's second-language line, drawn under `content`. */
	secondaryContent?: string;
	language?: string;
	/** Caption marked as a key point (划重点). */
	emphasis?: boolean;
	markdownContent?: string;
	style?: Record<string, unknown>;
	name?: string;
	opacity?: number;
	/** False switches a media clip's opacity and blend mode off, keeping their values. */
	blendEnabled?: boolean;
	/** Mirrors a media clip left to right, in its own frame (before scale, rotation and position). */
	flipHorizontal?: boolean;
	/** Mirrors a media clip top to bottom, in its own frame. */
	flipVertical?: boolean;
	/**
	 * What is cut from each side of a media clip, as a fraction (0–0.95) of
	 * the canvas the fitted clip fills; two facing sides add up to under
	 * 0.99. The cut is made before the clip is flipped, scaled, rotated and
	 * moved.
	 */
	crop?: { top?: number; right?: number; bottom?: number; left?: number };
	/**
	 * Reported by `timeline export`: the media clip's source video carries an
	 * alpha channel. Read-only; `timeline apply` ignores it.
	 */
	hasAlpha?: boolean;
	/**
	 * Reported by `timeline export`: what a media clip shows that the
	 * snapshot has no field for, any of perspective, mask, custom cutout,
	 * chroma key, in animation, out animation, combo animation. Only the
	 * editor's renderer draws these, so a timeline with one is a renderer
	 * export (clip-settings-export-policy.ts). Absent when the clip has none.
	 * Read-only; `timeline apply` ignores it.
	 */
	rendererOnlyVisuals?: string[];
	volume?: number;
	audioFadeIn?: number;
	audioFadeOut?: number;
	adjustments?: Record<string, unknown>;
	/**
	 * Resolved media color grade (MediaColorSettings with any filter preset
	 * already baked into a LUT cube by the renderer). Untrusted JSON; the
	 * export engine normalizes it before building ffmpeg filters. Distinct
	 * from `color`, which is the text color string.
	 */
	colorSettings?: Record<string, unknown>;
	/** Ordered per-clip Filter Lab stack (untrusted; renderer validates). */
	filterStack?: unknown;
	/** Untrusted portrait adjustment JSON; normalized by the renderer bridge. */
	portraitAdjustments?: unknown;
	/** Untrusted local video enhancement JSON; normalized by the renderer bridge. */
	enhancements?: unknown;
	/**
	 * Untrusted partial MediaAudioSettings for media elements, including
	 * time-varying `keyframes` (e.g. `volumeDb`); merged and validated by the
	 * renderer bridge.
	 */
	audio?: unknown;
	masks?: Record<string, unknown>[];
	backgroundColor?: string;
	textColor?: string;
	componentPath?: string;
	folderPath?: string;
	props?: Record<string, unknown>;
	effects?: string[];
	trimStart?: number;
	trimEnd?: number;
	hidden?: boolean;
	/** Timeline-only organizational color; null clears the current label. */
	colorLabel?: string | null;
	fitMode?: "cover" | "contain" | "fill";
}
// Project Types

export interface ProjectSettings {
	name: string;
	width: number;
	height: number;
	fps: number;
	aspectRatio: string;
	backgroundColor: string;
	exportFormat: string;
	exportQuality: string;
}

export interface ProjectStats {
	totalDuration: number;
	/** Placements on the timeline, including repeated uses of the same source. */
	mediaCount: { video: number; audio: number; image: number };
	libraryMediaCount?: ProjectStats["mediaCount"];
	subtitleCount?: number;
	trackCount: number;
	elementCount: number;
	lastModified: number;
	fileSize: number;
}

// Export Types

export interface ExportPreset {
	id: string;
	name: string;
	platform: string;
	width: number;
	height: number;
	fps: number;
	bitrate: string;
	format: string;
}

export interface ExportRecommendation {
	preset: ExportPreset;
	warnings: string[];
	suggestions: string[];
	estimatedFileSize?: string;
}

/** Part of the timeline in seconds: no start is 0, no end the timeline's end. */
export interface ClaudeTimeRange {
	startTime?: number;
	endTime?: number;
}

export interface ExportJobRequest {
	/**
	 * Export engine. On the main-process path every accepted value resolves
	 * to the native FFmpeg CLI engine ("native-cli"). Renderer exports also
	 * accept "muxer" to pin the canvas/WebCodecs engine (benchmarks, parity
	 * checks); other values are rejected there.
	 */
	engine?: "auto" | "native" | "cli" | "muxer";
	preset?: string;
	settings?: {
		width?: number;
		height?: number;
		fps?: number;
		bitrate?: string;
		format?: string;
		codec?: string;
	};
	outputPath?: string;
	/**
	 * When set on a renderer export, the renderer writes a structured export
	 * profile (stage timings, counters) to this absolute path. Off otherwise.
	 */
	profilePath?: string;
	/** Debug: force the renderer's per-frame seek path (baseline profiling). */
	disableSequentialDecode?: boolean;
	reuseRender?: boolean;
	/**
	 * Native exports with the master limiter on: how encoding pushing the true
	 * peak over the ceiling is handled ("local" by default).
	 */
	peakCorrection?: ExportPeakCorrection;
	/**
	 * Native exports only: write just this part of the timeline, as it plays
	 * in the full export (see export-range.ts).
	 */
	range?: ClaudeTimeRange;
	/**
	 * Native exports only: tracks left out of the export, picture and sound,
	 * as if each were hidden and muted. The project is not changed.
	 */
	excludeTracks?: string[];
	/**
	 * Native exports only: keep the export's intermediate files and write the
	 * FFmpeg commands that made them beside them; the job reports the folder
	 * as `intermediates`.
	 */
	keepTemp?: boolean;

	/** GIF-specific export options */
	gifConfig?: {
		/** Frame rate override for GIF (15|20|25|30) */
		frameRate?: number;
		/** Loop forever (true) or play once (false) */
		loop?: boolean;
		/** gif.js quality 1–20 (lower = better visual quality) */
		quality?: number;
	};

	/** Cursor enhancement options for screen recording exports */
	cursorConfig?: {
		/** Sway intensity (0–2, default 0) */
		sway?: number;
		/** Motion blur intensity (0–1, default 0) */
		motionBlur?: number;
		/** Smooth return to start for seamless loops */
		loopMode?: boolean;
	};

	/** Audio capture options */
	audioConfig?: {
		/** Enable microphone capture */
		mic?: boolean;
		/** Enable system audio capture */
		systemAudio?: boolean;
	};

	/** Standalone MP3 export settings */
	audioExportConfig?: {
		bitrate?: number;
		sampleRate?: number;
		channels?: 1 | 2;
	};

	/** Zoom enhancement options */
	zoomConfig?: {
		/** Zoom motion blur intensity (0–1, default 0) */
		motionBlur?: number;
		/** Auto-generate zoom regions from cursor telemetry */
		autoZoom?: boolean;
	};
}

/** Values from the final file. All timestamps and signed audio offsets are in seconds. */
export interface ExportArtifact {
	width: number;
	height: number;
	rotation: number;
	fps?: number;
	/** Includes any shortened final display interval at the end of a cut. */
	averageFps?: number;
	frameCount?: number;
	containerDuration?: number;
	videoStart?: number;
	videoDuration?: number;
	audioStreamCount: number;
	audioStart?: number;
	audioDuration?: number;
	audioStartOffset?: number;
	audioEndOffset?: number;
}

export interface ExportJobStatus {
	jobId: string;
	projectId: string;
	status: "queued" | "exporting" | "completed" | "failed" | "cancelled";
	progress: number;
	outputPath?: string;
	error?: string;
	startedAt: number;
	completedAt?: number;
	currentFrame?: number;
	totalFrames?: number;
	fps?: number;
	estimatedTimeRemaining?: number;
	plannedDuration?: number;
	artifact?: ExportArtifact;
	duration?: number;
	fileSize?: number;
	presetId?: string;
	engine?: string;
	/** The part of the timeline a range export wrote, snapped to frames. */
	range?: { startTime: number; endTime: number };
	audioValidation?: ExportAudioValidation;
	warnings?: string[];
	/** Where the intermediate files were kept (`keepTemp`). */
	intermediates?: string;
}

// Summary & Report Types (Stage 5)

export interface ProjectSummary {
	markdown: string;
	stats: {
		totalDuration: number;
		trackCount: number;
		elementCount: number;
		mediaFileCount: number;
		exportCount: number;
		totalSourceDuration: number;
	};
}

export interface PipelineStep {
	stage: number;
	action: string;
	details: string;
	timestamp: number;
	duration?: number;
	projectId?: string;
	metadata?: Record<string, unknown>;
}

export interface PipelineReport {
	markdown: string;
	savedTo?: string;
}

// Timeline Operation Types (split, move, selection)

export interface ClaudeSplitRequest {
	splitTime: number;
	mode?: "split" | "keepLeft" | "keepRight";
}

export interface ClaudeSplitResponse {
	secondElementId: string | null;
}

/** Split one clip, or every video clip on a track, by its shots. */
export interface ClaudeShotSplitRequest {
	projectId: string;
	elementId?: string;
	trackId?: string;
	/** Default `auto`: jianying, then onnx, then ffmpeg. */
	engine?: SceneDetectionEngineChoice;
	/** Cut points in source seconds; given, nothing is detected. */
	cuts?: number[];
	/** FFmpeg scene threshold; only that engine reads it. */
	threshold?: number;
	/** Cuts that would leave a shorter shot are set aside. */
	minShotSeconds?: number;
	/** Plan only; the timeline is left alone. */
	dryRun?: boolean;
}

/** One detected beat, in the clip's source seconds. */
export interface ClaudeBeat {
	timestamp: number;
	strength: number;
	index: number;
	isDownbeat: boolean;
}

/** What the beat engine found for one media file (source seconds). */
export interface ClaudeBeatDetectionResult {
	bpm: number;
	confidence: number;
	beats: ClaudeBeat[];
	downbeats: number[];
	duration: number;
}

/** Where a media file's sound first attacks (source seconds); `editor timeline snap --edge onset` puts it on the beat. */
export interface ClaudeFirstOnsetResult {
	mediaId: string;
	/** Seconds from the file's start, or null when nothing reaches the threshold. */
	time: number | null;
	/** That attack's strength relative to the file's loudest onset (0–1). */
	strength: number;
	threshold: number;
	duration: number;
}

/**
 * `editor beats mark`: hand a clip's detection result to the editor, which
 * keeps it in the same beat store the beat panel and ruler markers read, and
 * optionally writes bookmarks at the beats' timeline times.
 */
export interface ClaudeBeatsMarkRequest {
	projectId: string;
	elementId: string;
	result: ClaudeBeatDetectionResult;
	/** Bookmarks to add on the ruler: none (default), the downbeats, or every beat. */
	bookmarks?: "none" | "downbeats" | "all";
}

export interface ClaudeTimelineBeat {
	sourceTime: number;
	/** Where the beat lands on the timeline, or null when the clip's trims cut it. */
	timelineTime: number | null;
	isDownbeat: boolean;
	strength: number;
}

export interface ClaudeBeatsMarkResponse {
	projectId: string;
	elementId: string;
	trackId: string;
	bpm: number;
	confidence: number;
	beats: ClaudeTimelineBeat[];
	/** Beats that fall inside the clip as placed on the timeline. */
	onTimeline: number;
	bookmarksAdded: number;
}

/** `editor timeline snap --to beats`: move clips onto the nearest marked beat. */
/** Which point of a clip lands on the beat. */
export type ClaudeBeatSnapEdge = "start" | "end" | "onset";
/** Which clips are rounded onto a whole frame once snapped. */
export type ClaudeBeatSnapFrameAlign = "visual" | "all" | "none";

export interface ClaudeSnapToBeatsRequest {
	projectId: string;
	elementIds: string[];
	/** The clip whose marked beats are the grid; default: the one clip that has beats. */
	beatsElementId?: string;
	/**
	 * Which point lands on the beat: the clip's start (default), its end, or
	 * its first onset (`edgeOffsets` says where that is).
	 */
	edge?: ClaudeBeatSnapEdge;
	/**
	 * For edge "onset": seconds from each clip's start on the timeline to the
	 * attack that should land on the beat; a clip without one stays.
	 */
	edgeOffsets?: Record<string, number>;
	/**
	 * Which clips end up on a whole frame of the project's fps: the visual
	 * ones (default; video, image, text, captions, stickers), all, or none.
	 * Sound may sit between frames; anything seen has to start on one.
	 */
	frameAlign?: ClaudeBeatSnapFrameAlign;
	/** Clips farther than this (seconds) from any beat stay put (default 0.5). */
	maxDistance?: number;
	downbeatsOnly?: boolean;
	dryRun?: boolean;
}

export interface ClaudeSnapToBeatsResult {
	elementId: string;
	trackId: string;
	from: number;
	to: number;
	/** Seconds moved (signed); 0 when the clip stayed. */
	moved: number;
	/** The beat the edge snapped to, or null when none was near enough. */
	beat: number | null;
	/** For edge "onset": the offset from the clip's start that was put on the beat. */
	offset?: number;
	/** Whether `to` was rounded onto the project's frame grid. */
	frameAligned?: boolean;
	applied: boolean;
	reason?: string;
}

export interface ClaudeSnapToBeatsResponse {
	projectId: string;
	beatsElementId: string;
	edge: ClaudeBeatSnapEdge;
	frameAlign: ClaudeBeatSnapFrameAlign;
	dryRun: boolean;
	results: ClaudeSnapToBeatsResult[];
	moved: number;
}

/** `editor editing insert-gap`: open empty time in the timeline. */
export interface ClaudeInsertGapRequest {
	projectId: string;
	/** Where the empty time starts, in timeline seconds. */
	time: number;
	/** How long it is, in seconds. */
	duration: number;
	/** Tracks to open it on; every unlocked track when left out. */
	trackIds?: string[];
	/**
	 * Leave level and pan automation where it is. By default a track's curves
	 * move with its clips, and bus and master curves when every unlocked track
	 * moved.
	 */
	keepAutomation?: boolean;
}

export interface ClaudeInsertGapResponse {
	projectId: string;
	time: number;
	duration: number;
	trackIds: string[];
	movedElements: number;
	/** Clips that spanned the point and were split there. */
	splitElements: number;
	mixAutomationMoved: boolean;
}

/** `editor timeline snap --to frames`: put clip edges on whole frames. */
export interface ClaudeSnapToFramesRequest {
	projectId: string;
	/** Tracks to snap; every unlocked track when left out. */
	trackIds?: string[];
	/** Clips to snap; every clip of the tracks when left out. */
	elementIds?: string[];
	/** Which clips are snapped: those that are seen (default), or sound too. */
	frameAlign?: "visual" | "all";
	dryRun?: boolean;
}

export interface ClaudeSnapToFramesResponse {
	projectId: string;
	fps: number;
	dryRun: boolean;
	/** Clips looked at. */
	checked: number;
	changed: Array<{
		trackId: string;
		elementId: string;
		startTime: { from: number; to: number };
		endTime: { from: number; to: number };
	}>;
	/** Edges left between frames, with the reason. */
	skipped: Array<{ trackId: string; elementId: string; reason: string }>;
}

/** An edit of the timeline's time, done by the editor in one undo step. */
export type ClaudeTimeEditRequest =
	| ({ operation: "insert-gap" } & ClaudeInsertGapRequest)
	| ({ operation: "snap-to-frames" } & ClaudeSnapToFramesRequest);

export type ClaudeTimeEditResponse =
	| ClaudeInsertGapResponse
	| ClaudeSnapToFramesResponse;

export interface ClaudeShotSplitClipResult {
	projectId: string;
	trackId: string;
	elementId: string;
	elementName: string;
	/** The engine asked for, or "manual" when the cut points were given. */
	requestedEngine: SceneDetectionEngineChoice | "manual";
	/** The engine that found the boundaries, or "manual" for given cuts. */
	engine?: SceneDetectionEngine | "manual";
	route?: string;
	fallbacks?: SceneEngineFallback[];
	dryRun: boolean;
	/** Frame-snapped: given seconds are rounded to the project's frame grid. */
	cuts: Array<{ sourceTime: number; timelineTime: number }>;
	skipped: Array<{
		sourceTime?: number;
		timelineTime?: number;
		reason: string;
	}>;
	/** Why there is nothing to cut, when `cuts` and `skipped` are both empty. */
	message?: string;
	/** Options the engine that ran could not honour, e.g. a threshold for a model engine. */
	warnings?: string[];
	createdElementIds: string[];
	elementIds: string[];
}

export interface ClaudeShotSplitResponse {
	results: ClaudeShotSplitClipResult[];
	/** Clips that could not be split, with the reason. */
	failed: Array<{ elementId: string; elementName?: string; error: string }>;
}

export interface ClaudeMoveRequest {
	toTrackId: string;
	newStartTime?: number;
}

export interface ClaudeSelectionItem {
	trackId: string;
	elementId: string;
}

// ============================================================================
// Timeline Batch + Arrangement Types (Stage 4)
// ============================================================================

export interface ClaudeBatchAddElementRequest
	extends ClaudeTextProperties,
		ClaudeMediaTimingProperties {
	type:
		| "video"
		| "audio"
		| "image"
		| "text"
		| "sticker"
		| "adjustment"
		| "caption"
		| "captions"
		| "remotion"
		| "media"
		| "markdown";
	trackId: string;
	/** Seconds, or "end" to start where the last element on the track ends. */
	startTime?: number | "end";
	/** Seconds; may be omitted when durationFrames is given. */
	duration?: number;
	/** Start where this element ends, instead of giving startTime. */
	after?: string;
	/** Start in whole frames at the project frame rate, instead of startTime. */
	startFrame?: number;
	/** Length in whole frames at the project frame rate, instead of duration. */
	durationFrames?: number;
	mediaId?: string;
	sourceId?: string;
	sourceName?: string;
	content?: string;
	markdownContent?: string;
	style?: Record<string, unknown>;
	name?: string;
	opacity?: number;
	adjustments?: Record<string, unknown>;
	masks?: Record<string, unknown>[];
	/** Same-track occupancy policy: reject (default), insert, or overwrite. */
	collision?: "reject" | "insert" | "overwrite";
}

export interface ClaudeBatchAddItemResult {
	index: number;
	success: boolean;
	elementId?: string;
	error?: string;
	/** Fields of the request that were not applied, and why. */
	warnings?: string[];
}

export interface ClaudeBatchAddResponse {
	added: ClaudeBatchAddItemResult[];
	failedCount: number;
}

export interface ClaudeBatchDeleteItemRequest {
	trackId: string;
	elementId: string;
}

export interface ClaudeBatchDeleteItemResult {
	index: number;
	success: boolean;
	error?: string;
}

export interface ClaudeBatchDeleteResponse {
	deletedCount: number;
	failedCount: number;
	results: ClaudeBatchDeleteItemResult[];
	/** Tracks the deletes left empty, which the editor removed with them. */
	removedTrackIds?: string[];
}

export interface ClaudeBatchUpdateItemRequest
	extends ClaudeTextProperties,
		ClaudeMediaTimingProperties {
	elementId: string;
	startTime?: number;
	endTime?: number;
	duration?: number;
	trimStart?: number;
	trimEnd?: number;
	content?: string;
	style?: Record<string, unknown>;
}

export interface ClaudeBatchUpdateItemResult {
	/** Fields the element type could not use; the rest were applied. */
	ignoredFields?: string[];
	index: number;
	success: boolean;
	error?: string;
}

export interface ClaudeBatchUpdateResponse {
	updatedCount: number;
	failedCount: number;
	results: ClaudeBatchUpdateItemResult[];
}

export const CLAUDE_ARRANGE_MODES = {
	SEQUENTIAL: "sequential",
	SPACED: "spaced",
	MANUAL: "manual",
} as const;

export type ClaudeArrangeMode =
	(typeof CLAUDE_ARRANGE_MODES)[keyof typeof CLAUDE_ARRANGE_MODES];

export interface ClaudeArrangeRequest {
	trackId: string;
	mode: ClaudeArrangeMode;
	gap?: number;
	order?: string[];
	startOffset?: number;
}

export interface ClaudeArrangeResponse {
	arranged: Array<{ elementId: string; newStartTime: number }>;
}

export interface ClaudeRangeDeleteRequest {
	startTime: number;
	endTime: number;
	trackIds?: string[];
	ripple?: boolean;
	crossTrackRipple?: boolean;
	/**
	 * Leave level and pan automation where it is. By default a ripple moves a
	 * track's curves with its clips, and bus and master curves when every
	 * unlocked track moved.
	 */
	keepAutomation?: boolean;
}

export interface ClaudeRangeDeleteResponse {
	deletedElements: number;
	splitElements: number;
	totalRemovedDuration: number;
}

// ============================================================================
// Cut List Types (Stage 3)
// ============================================================================

export interface CutInterval {
	start: number; // seconds — start of region to remove
	end: number; // seconds — end of region to remove
}

export interface BatchCutRequest {
	/** The project the cuts were planned for; the editor refuses them for any other. */
	projectId: string;
	elementId: string;
	cuts: CutInterval[];
	ripple?: boolean; // default true
	correlationId?: CorrelationId;
}

export interface BatchCutResponse {
	cutsApplied: number;
	elementsRemoved: number;
	remainingElements: Array<{
		id: string;
		startTime: number;
		duration: number;
	}>;
	totalRemovedDuration: number;
	/** Why the editor applied nothing; absent when the cuts went through. */
	error?: string;
}

// ============================================================================
// Auto-Edit Types (Stage 3)
// ============================================================================

export interface AutoEditRequest {
	elementId: string;
	mediaId: string;
	correlationId?: CorrelationId;
	removeFillers?: boolean; // default true
	removeSilences?: boolean; // default true
	silenceThreshold?: number; // seconds, default 1.0
	keepSilencePadding?: number; // seconds of silence to keep as breathing room (default 0.3)
	dryRun?: boolean; // default false
	provider?: "elevenlabs" | "gemini";
	language?: string;
}

export interface AutoEditCutInfo extends CutInterval {
	reason: string;
}

export interface AutoEditResponse {
	transcription: {
		wordCount: number;
		duration: number;
	};
	analysis: {
		fillerCount: number;
		silenceCount: number;
		totalFillerTime: number;
		totalSilenceTime: number;
	};
	cuts: AutoEditCutInfo[];
	applied: boolean;
	result?: BatchCutResponse;
}

export const AUTO_EDIT_FAILURE_STAGES = {
	PREPARE: "prepare",
	TIMELINE: "timeline",
	TRANSCRIBE: "transcribe",
	ANALYZE: "analyze",
	BUILD_CUTS: "build-cuts",
	APPLY_CUTS: "apply-cuts",
	UNKNOWN: "unknown",
} as const;

export type AutoEditFailureStage =
	(typeof AUTO_EDIT_FAILURE_STAGES)[keyof typeof AUTO_EDIT_FAILURE_STAGES];

export interface AutoEditFailureDetails {
	stage: AutoEditFailureStage;
	process: "main" | "utility" | "renderer" | "unknown";
	action: string;
	guard?: string;
	message: string;
	hint: string;
	statusCode?: number;
	cause?: string;
	timestamp: number;
}

// ============================================================================
// Cut Suggestion Types (Stage 3)
// ============================================================================

export interface CutSuggestion {
	type: "filler" | "silence" | "scene_transition" | "pacing";
	start: number;
	end: number;
	reason: string;
	confidence: number; // 0-1
	word?: string; // for filler type
}

export interface SuggestCutsRequest {
	mediaId: string;
	provider?: "elevenlabs" | "gemini";
	language?: string;
	sceneThreshold?: number;
	includeFillers?: boolean; // default true
	includeSilences?: boolean; // default true
	includeScenes?: boolean; // default true
}

export interface SuggestCutsResponse {
	suggestions: CutSuggestion[];
	summary: {
		totalSuggestions: number;
		fillerSuggestions: number;
		silenceSuggestions: number;
		sceneSuggestions: number;
		estimatedTimeRemoved: number;
	};
	transcription?: {
		wordCount: number;
		duration: number;
	};
	scenes?: {
		totalScenes: number;
		averageShotDuration: number;
	};
}

// ============================================================================
// Async Job Types (Stage 3)
// ============================================================================

export interface SuggestCutsJob {
	jobId: string;
	projectId: string;
	mediaId: string;
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	result?: SuggestCutsResponse;
	createdAt: number;
	completedAt?: number;
}

export interface AutoEditJob {
	jobId: string;
	projectId: string;
	mediaId: string;
	elementId: string;
	correlationId?: CorrelationId;
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	errorDetails?: AutoEditFailureDetails;
	result?: AutoEditResponse;
	createdAt: number;
	completedAt?: number;
}

// ============================================================================
// Diagnostics Types
// ============================================================================

export interface ErrorReport {
	message: string;
	stack?: string;
	context: string;
	timestamp: number;
	componentStack?: string;
}

export interface SystemInfo {
	platform: string;
	arch: string;
	osVersion: string;
	appVersion: string;
	nodeVersion: string;
	electronVersion: string;
	memory: { total: number; free: number; used: number };
	cpuCount: number;
}

export interface DiagnosticResult {
	errorType: string;
	severity: "low" | "medium" | "high" | "critical";
	possibleCauses: string[];
	suggestedFixes: string[];
	canAutoFix: boolean;
	autoFixAction?: string;
	systemInfo: SystemInfo;
}

// ============================================================================
// Video Analysis Types
// ============================================================================

export type AnalyzeSource =
	| { type: "timeline"; elementId: string }
	| { type: "media"; mediaId: string }
	| { type: "path"; filePath: string };

export type AnalyzeOptions = {
	source: AnalyzeSource;
	/** Analysis type: timeline (default), describe, or transcribe */
	analysisType?: "timeline" | "describe" | "transcribe";
	/** Model key (default: "gemini-2.5-flash") */
	model?: string;
	/** Output format (default: "md") */
	format?: "md" | "json" | "both";
};

export type AnalyzeResult =
	| {
			success: true;
			markdown?: string;
			json?: Record<string, unknown>;
			outputFiles?: string[];
			videoPath?: string;
			duration?: number;
			cost?: number;
	  }
	| {
			success: false;
			error: string;
			duration?: number;
	  };

export type AnalyzeModel = {
	key: string;
	provider: string;
	modelId: string;
	description: string;
};

// ============================================================================
// URL Import Types
// ============================================================================

export interface UrlImportRequest {
	url: string;
	filename?: string;
}

// ============================================================================
// Batch Import Types
// ============================================================================

export interface BatchImportItem {
	path?: string;
	url?: string;
	filename?: string;
}

export interface BatchImportResult {
	index: number;
	success: boolean;
	mediaFile?: MediaFile;
	error?: string;
	/** Whether the open editor confirmed it loaded the copied file. */
	editorReady?: boolean;
	/** Why the editor does not have the file yet, when it does not. */
	warning?: string;
}

// ============================================================================
// Frame Extraction Types
// ============================================================================

export interface FrameExtractRequest {
	timestamp: number;
	format?: "png" | "jpg";
}

export interface FrameExtractResult {
	path: string;
	timestamp: number;
	format: string;
}

// ============================================================================
// Generate-and-Add Types (Stage 1.2)
// ============================================================================

export interface GenerateAndAddRequest {
	model: string;
	prompt: string;
	imageUrl?: string;
	videoUrl?: string;
	duration?: number;
	aspectRatio?: string;
	resolution?: string;
	negativePrompt?: string;
	addToTimeline?: boolean;
	trackId?: string;
	startTime?: number;
	projectId?: string;
}

export interface GenerateJobStatus {
	jobId: string;
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	model: string;
	result?: {
		success: boolean;
		outputPath?: string;
		mediaId?: string;
		importedPath?: string;
		duration?: number;
		cost?: number;
		error?: string;
	};
	createdAt: number;
	completedAt?: number;
}

// ============================================================================
// Transcription Types (Stage 2)
// ============================================================================

export interface TranscriptionWord {
	text: string;
	start: number;
	end: number;
	speaker?: string;
	type: "word" | "spacing" | "audio_event" | "punctuation";
}

export interface TranscriptionSegment {
	text: string;
	start: number;
	end: number;
}

export interface TranscriptionResult {
	words: TranscriptionWord[];
	segments: TranscriptionSegment[];
	language: string;
	duration: number;
}

export interface TranscribeRequest {
	mediaId?: string;
	source?: { type: "media" | "path"; mediaId?: string; filePath?: string };
	provider?: "elevenlabs" | "gemini";
	language?: string;
	diarize?: boolean;
}

export interface TranscribeJob {
	jobId: string;
	projectId: string;
	mediaId?: string;
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	provider: string;
	result?: TranscriptionResult;
	createdAt: number;
	completedAt?: number;
}

// ============================================================================
// Scene Detection Types (Stage 2)
// ============================================================================

export interface SceneBoundary {
	timestamp: number;
	confidence: number;
	description?: string;
	shotType?: "wide" | "medium" | "close-up" | "cutaway" | "unknown";
	transitionType?: "cut" | "dissolve" | "fade" | "unknown";
}

/** Engines that run a detection, most accurate first. */
export const SCENE_DETECTION_ENGINES = ["jianying", "onnx", "ffmpeg"] as const;
export type SceneDetectionEngine = (typeof SCENE_DETECTION_ENGINES)[number];
/** What a caller may ask for: an engine, or `auto` for the first available one. */
export const SCENE_DETECTION_ENGINE_CHOICES = [
	"auto",
	...SCENE_DETECTION_ENGINES,
] as const;
export type SceneDetectionEngineChoice =
	(typeof SCENE_DETECTION_ENGINE_CHOICES)[number];

export interface SceneDetectionRequest {
	mediaId: string;
	/** Default `auto`: the native Jianying bridge, then ONNX, then FFmpeg. */
	engine?: SceneDetectionEngineChoice;
	/** FFmpeg scene-filter threshold; the models use their verified profiles. */
	threshold?: number;
	aiAnalysis?: boolean;
	model?: string;
}

/** Why `auto` passed over an engine. */
export interface SceneEngineFallback {
	engine: SceneDetectionEngine;
	reason: string;
}

export interface SceneEngineAvailability {
	engine: SceneDetectionEngine;
	available: boolean;
	/** What the engine says about itself: ready, or what is missing. */
	message: string;
	route?: string;
}

export interface SceneEnginesStatus {
	engines: SceneEngineAvailability[];
	/** The engine `auto` would run now, or null when none is available. */
	preferred: SceneDetectionEngine | null;
}

export interface SceneDetectionResult {
	/** The engine that ran. */
	engine: SceneDetectionEngine;
	/** What was asked for, when it differs from the engine that ran. */
	requestedEngine?: SceneDetectionEngineChoice;
	/** Engines `auto` skipped on the way to the one that ran. */
	fallbacks?: SceneEngineFallback[];
	/** Options the engine that ran could not honour, e.g. a threshold for a model engine. */
	warnings?: string[];
	route?: string;
	durationSeconds?: number;
	scenes: SceneBoundary[];
	totalScenes: number;
	averageShotDuration: number;
}

// ============================================================================
// Frame Analysis Types (Stage 2)
// ============================================================================

export interface FrameAnalysis {
	timestamp: number;
	objects: string[];
	text: string[];
	description: string;
	mood: string;
	composition: string;
}

export interface FrameAnalysisRequest {
	mediaId: string;
	timestamps?: number[];
	interval?: number;
	prompt?: string;
}

export interface FrameAnalysisResult {
	frames: FrameAnalysis[];
	totalFramesAnalyzed: number;
}

// ============================================================================
// Scene Detection Async Job Types (Stage 2)
// ============================================================================

export interface SceneDetectionJob {
	jobId: string;
	projectId: string;
	mediaId: string;
	engine?: (typeof SCENE_DETECTION_ENGINES)[number];
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	result?: SceneDetectionResult;
	createdAt: number;
	completedAt?: number;
}

// ============================================================================
// Frame Analysis Async Job Types (Stage 2)
// ============================================================================

export interface FrameAnalysisJob {
	jobId: string;
	projectId: string;
	mediaId: string;
	status: "queued" | "processing" | "completed" | "failed" | "cancelled";
	progress: number;
	message: string;
	result?: FrameAnalysisResult;
	createdAt: number;
	completedAt?: number;
}

// ============================================================================
// Filler Detection HTTP Types (Stage 2)
// ============================================================================

export interface FillerWord {
	word: string;
	start: number;
	end: number;
	reason: string;
}

export interface SilenceGap {
	start: number;
	end: number;
	duration: number;
}

export interface FillerAnalysisRequest {
	mediaId?: string;
	words: Array<{
		id: string;
		text: string;
		start: number;
		end: number;
		type: "word" | "spacing";
		speaker_id?: string;
	}>;
}

export interface FillerAnalysisResult {
	fillers: FillerWord[];
	silences: SilenceGap[];
	totalFillerTime: number;
	totalSilenceTime: number;
}
export const TRANSACTION_STATE = {
	active: "active",
	committed: "committed",
	rolledBack: "rolledBack",
	timedOut: "timedOut",
} as const;
export type TransactionState =
	(typeof TRANSACTION_STATE)[keyof typeof TRANSACTION_STATE];
export interface TransactionRequest {
	label?: string;
	timeoutMs?: number;
}
export interface Transaction {
	id: string;
	label?: string;
	state: TransactionState;
	createdAt: number;
	updatedAt: number;
	expiresAt: number;
	error?: string;
}
/** The transaction the editor window itself holds open. */
export interface RendererTransactionSummary {
	id: string;
	label?: string;
	createdAt: number;
	expiresAt: number;
	projectId?: string;
}
/** What an undo or redo did to the timeline: counts and the first ten elements. */
export interface ClaudeUndoRedoChanges {
	added: number;
	removed: number;
	moved: number;
	/** Elements that kept their place but not their settings (a replaced media, a trim). */
	changed: number;
	elements: Array<{
		elementId: string;
		name?: string;
		change: "added" | "removed" | "moved" | "changed";
		trackId: string;
		startTime: number;
		duration: number;
		/** Where a moved element was before. */
		from?: { trackId: string; startTime: number; duration: number };
		/** For a moved or changed element: the fields that differ. */
		fields?: string[];
	}>;
}
/**
 * `GET /api/claude/updates` (`editor:updates:status`), and the answer of
 * pause and resume: QCut's own updates, as the running app holds them.
 */
export interface ClaudeUpdateStatus {
	/** False in a development build, which never updates itself. */
	available: boolean;
	/** Held back: nothing downloads by itself or installs when QCut quits. */
	paused: boolean;
	automaticUpdates: boolean;
	phase:
		| "idle"
		| "checking"
		| "available"
		| "downloading"
		| "ready"
		| "up-to-date"
		| "error"
		| "unavailable";
	currentVersion: string;
	/** The newer version on offer or downloading. */
	version?: string;
	/** A downloaded version, waiting for QCut to quit (or for a resume). */
	staged?: string;
	message?: string;
}
/** `GET /api/claude/transaction`: what is open, in this process and in the editor. */
export interface TransactionList {
	/** The transaction QCut holds open, if any. */
	active: Transaction | null;
	/** Finished transactions, newest first. */
	recent: Transaction[];
	/**
	 * What the editor window holds; `orphaned` when QCut does not track it
	 * (such a transaction blocks every new one until it is rolled back).
	 */
	editor?:
		| {
				activeTransaction: RendererTransactionSummary | null;
				orphaned: boolean;
		  }
		| { error: string };
}

// Screen recording option values shared by the HTTP routes, CLI, and renderer.
export const SCREEN_RECORDING_CAPTURE_MODES = ["editor", "preview"] as const;
export type ScreenRecordingCaptureMode =
	(typeof SCREEN_RECORDING_CAPTURE_MODES)[number];

export const SCREEN_RECORDING_QUALITY_PRESETS = [
	"native",
	"1080p",
	"1440p",
	"2k",
	"2160p",
	"4k",
] as const;
export type ScreenRecordingQualityPreset =
	(typeof SCREEN_RECORDING_QUALITY_PRESETS)[number];
export type {
	ApiVersionInfo,
	Capability,
	CapabilityManifest,
	CommandRegistryEntry,
} from "./claude-api-capabilities.js";
export * from "./claude-events-api";
export * from "./claude-pointer-api";
export * from "./claude-snapshot-api";
export * from "./claude-state-api";
export * from "./operation-notification";
