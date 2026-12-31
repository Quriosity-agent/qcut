/**
 * Types for Claude Export Handler.
 * @module electron/claude/handlers/claude-export-handler/types
 */

import type { JianyingTextRuntimeReference } from "../../../jianying-text-runtime/jianying-text-runtime-contract.js";
import type { ExportArtifact } from "../../../types/claude-api.js";
import type {
	ExportAudioValidation,
	ExportPeakCorrection,
} from "../../../types/export-audio-validation.js";

export const EXPORT_JOB_STATUS = {
	queued: "queued",
	exporting: "exporting",
	completed: "completed",
	failed: "failed",
	cancelled: "cancelled",
} as const;

export const MAX_JOBS = 50;

export const HANDLER_NAME = "Export";

export interface ExportSegment {
	elementId: string;
	trackId: string;
	trackOrder: number;
	elementOrder: number;
	sourcePath: string;
	startTime: number;
	duration: number;
	/** Source in-point in seconds — where playback starts within the source file. */
	trimStart: number;
	sourceId: string;
	isImage?: boolean;
	fitMode: "cover" | "contain" | "fill";
	/** Element visual transform; absent when the element sits at defaults. */
	transform?: import("../../../ffmpeg/segment-transform-filter.js").SegmentTransform;
	/**
	 * Renderer-resolved color grade (filter presets already baked to LUT
	 * cubes); absent when the element carries no grade. Normalized by the
	 * ffmpeg color pipeline before use.
	 */
	color?: import("../../../ffmpeg/color-settings.js").VideoColorSettings;
	/**
	 * Constant playback rate; absent = 1. `duration` stays in TIMELINE
	 * seconds — the source read length is duration × playbackRate.
	 */
	playbackRate?: number;
	frameInterpolation?: import("../../../ffmpeg/types.js").VideoSource["frameInterpolation"];
	enhancements?: import("../../../ffmpeg/types.js").VideoVisual["enhancements"];
	/** Element blend mode; it only matters when the clip is drawn as an overlay. */
	blendMode?: import("../../../ffmpeg/visual-layer-compositor.js").VisualLayerBlendMode;
	/**
	 * The element's keyframes (frames from the clip start), which an overlay
	 * is drawn with; the joined picture animates from `transform` instead.
	 */
	keyframes?: import("../../../ffmpeg/types.js").VideoVisual["keyframes"];
	/**
	 * Where the sound is read when the picture comes from another file (a
	 * neural-interpolated intermediate has no sound); absent = `sourcePath`
	 * from `trimStart`.
	 */
	soundSource?: { path: string; trimStart: number };
	/**
	 * The clip's own sound as one FFmpeg filter: its gain, mute, volume
	 * keyframes and fades (timeline-audio-file.ts); absent when they change
	 * nothing.
	 */
	audioEnvelope?: string;
	/** The clip has audio effects only the mix applies, so a joined clip loses them. */
	audioEffectsNotApplied?: true;
}

export interface ResolvedExportSettings {
	/** The engine that renders this job; a renderer export says so here too. */
	engine: "native-cli" | "renderer-muxer";
	presetId: string;
	width: number;
	height: number;
	fps: number;
	format: string;
	codec: string;
	bitrate: string;
	gifLoop?: boolean;
	gifQuality?: number;
	audioBitrate?: number;
	audioSampleRate?: number;
	audioChannels?: 1 | 2;
	/** How the master limiter's true-peak check handles encoding overshoot. */
	peakCorrection?: ExportPeakCorrection;
	/** The request asked for the intermediate files to be kept. */
	keepTempFiles?: boolean;

	/** Cursor enhancement config (passed through to compositor) */
	cursorConfig?: {
		sway?: number;
		motionBlur?: number;
		loopMode?: boolean;
	};

	/** Audio capture config */
	audioConfig?: {
		mic?: boolean;
		systemAudio?: boolean;
	};

	/** Zoom enhancement config */
	zoomConfig?: {
		motionBlur?: number;
		autoZoom?: boolean;
	};
}

export interface ExportJobInternal {
	jobId: string;
	projectId: string;
	status: string;
	progress: number;
	startedAt: number;
	presetId: string;
	engine: "native-cli" | "renderer-muxer";
	settings: ResolvedExportSettings;
	outputPath?: string;
	plannedDuration?: number;
	artifact?: ExportArtifact;
	duration?: number;
	fileSize?: number;
	completedAt?: number;
	error?: string;
	currentFrame?: number;
	totalFrames?: number;
	fps?: number;
	estimatedTimeRemaining?: number;
	/** Aborting it stops the running FFmpeg step; set while the engine runs the job. */
	abort?: AbortController;
	/** A range export: the part of the timeline it writes, snapped to frames. */
	range?: { startTime: number; endTime: number };
	audioValidation?: ExportAudioValidation;
	warnings?: string[];
	/** Where the intermediate files were kept (`keepTemp`). */
	intermediates?: string;
}

export interface StickerOverlay {
	/** Media library identifier used for export-policy role checks. */
	mediaId: string;
	/** Absolute path to the sticker image file */
	sourcePath: string;
	/** Start time in seconds (relative to the exported video timeline) */
	startTime: number;
	/** End time in seconds (relative to the exported video timeline) */
	endTime: number;
	/** X position in pixels */
	x: number;
	/** Y position in pixels */
	y: number;
	/** Width in pixels */
	width: number;
	/** Height in pixels */
	height: number;
	/** Opacity 0-1 */
	opacity: number;
	/** Rotation in degrees */
	rotation: number;
}

export interface TextOverlay {
	id: string;
	content: string;
	/** Position of the overlay's track in the timeline, for stacking ties. */
	trackIndex?: number;
	startTime: number;
	endTime: number;
	fontSize: number;
	fontFamily: string;
	color: string;
	backgroundColor: string;
	textAlign: "left" | "center" | "right";
	fontWeight: "normal" | "bold";
	fontStyle: "normal" | "italic";
	x: number;
	y: number;
	rotation: number;
	opacity: number;
	strokeColor: string;
	strokeWidth: number;
	strokeOpacity: number;
	backgroundOpacity: number;
	shadowColor: string;
	shadowOpacity: number;
	shadowOffsetX: number;
	shadowOffsetY: number;
	/** CSS text-shadow blur radius in pixels: a Gaussian of σ = blur ÷ 2. */
	shadowBlur: number;
	/** Soft glow behind the glyphs; drawn when glowOpacity and glowBlur are > 0. */
	glowColor: string;
	glowOpacity: number;
	glowBlur: number;
	/** Extra space after each character, in canvas pixels. */
	letterSpacing: number;
	/** Line height as a multiple of the font size (CSS line-height). */
	lineHeight: number;
	/**
	 * canvas-offset only: the text box the preview wraps and aligns in,
	 * centred on (x, y), with its inner padding and vertical alignment.
	 */
	boxWidth?: number;
	boxHeight?: number;
	boxPadding?: number;
	boxRadius?: number;
	boxVerticalAlign?: "top" | "middle" | "bottom";
	positioning: "canvas-offset" | "caption-anchor";
	verticalAlign: "top" | "center" | "bottom";
	marginV: number;
	animationType: "none" | "fade" | "slide-up" | "slide-left";
	animationDuration: number;
	animationDelay: number;
	/** caption-anchor only (N25): a weight other than bold's (SemiBold 600). */
	weight?: number;
	/** Soft shadows under the text, drawn instead of ASS's hard one. */
	shadows?: TextOverlayShadow[];
	/** caption-anchor only: seconds of fade-in from the start. */
	fadeIn?: number;
	/** caption-anchor only: seconds of fade-out to the end. */
	fadeOut?: number;
	/**
	 * caption-anchor only: a bilingual caption's second-language line, drawn
	 * under `content` in its own font (outline, shadow, box and line spacing
	 * stay the caption's).
	 */
	secondary?: {
		content: string;
		fontFamily: string;
		fontSize: number;
		color: string;
		fontWeight: "normal" | "bold";
		fontStyle: "normal" | "italic";
		/** Extra space after each character, in canvas pixels. */
		letterSpacing: number;
		/** A weight other than bold's, as on the caption. */
		weight?: number;
	};
}

/** One soft shadow under a caption's text. */
export interface TextOverlayShadow {
	color: string;
	/** 0–1, on top of the text's opacity. */
	opacity: number;
	/** CSS text-shadow blur radius in pixels: a Gaussian of σ = blur ÷ 2. */
	blur: number;
	x: number;
	y: number;
}

export interface JianyingTextOverlay {
	id: string;
	content: string;
	reference: JianyingTextRuntimeReference;
	startTime: number;
	endTime: number;
	sourceStart: number;
	elementDuration: number;
	fontSize: number;
	x: number;
	y: number;
	width: number;
	height: number;
	rotation: number;
	opacity: number;
	blendMode:
		| "normal"
		| "multiply"
		| "screen"
		| "overlay"
		| "darken"
		| "lighten";
	trackOrder: number;
	elementOrder: number;
}

export interface ProgressEventPayload {
	jobId?: string;
	progress?: number;
	currentFrame?: number;
	totalFrames?: number;
	fps?: number;
	estimatedTimeRemaining?: number;
}
