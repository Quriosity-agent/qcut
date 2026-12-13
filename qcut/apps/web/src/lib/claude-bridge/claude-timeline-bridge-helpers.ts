/**
 * Claude Timeline Bridge Helpers
 * Utility functions for element resolution, formatting, and import operations.
 * Extracted from claude-timeline-bridge.ts to keep files under 800 lines.
 */

import { useTimelineStore } from "@/stores/timeline/timeline-store";
import { resolveClaudeTextTemplate } from "./claude-text-template";
import { isLocalFontAssetReference } from "@/lib/fonts/local-font-runtime";
import { useProjectStore } from "@/stores/project-store";
import { useMediaStore, type MediaItem } from "@/stores/media/media-store";
import { platform } from "@qcut/platform-core";
import {
	normalizeJianyingTextStyleReference,
	normalizeTextAnimations,
} from "@qcut/editor-core";
import {
	assertStickerRuntimeDescriptor,
	type StickerRuntimeDescriptor,
} from "@qcut/editor-core/sticker-lab";
import type {
	AdjustmentElement,
	MediaAdjustments,
	MediaAnimationType,
	MediaColorSettings,
	MediaElement,
	MediaFilterStack,
	MediaMask,
	StickerAnimationLoopType,
	SubtitleStyle,
	TextAnimationsV1,
	TextElement,
	TimelineElement,
	TimelineTrack,
} from "@/types/timeline";
import { STICKER_DEFAULTS } from "@/types/sticker-overlay";
import type {
	ClaudeTimeline,
	ClaudeTrack,
	ClaudeElement,
	ClaudeMediaTimingProperties,
	ClaudeTextProperties,
} from "../../../../../electron/types/claude-api";
import { debugLog, debugWarn, debugError } from "@/lib/debug/debug-config";
import type {
	FolderCompositionInfo,
	FolderBundleResult,
} from "@/lib/remotion/component-loader/types";
import {
	MAX_PLAYBACK_RATE,
	MIN_PLAYBACK_RATE,
} from "@/lib/video/video-speed-constants";
import { getMediaTimelineDuration } from "@/lib/video/video-timing";
import { normalizeTrackAudioSettings } from "@/lib/audio/audio-mix-settings";
import { normalizeMediaAudioSettings } from "@/lib/audio/audio-properties";
import {
	hasMediaColorEdits,
	normalizeMediaColorSettings,
} from "@/lib/color/color-properties";
import {
	assertAdjustmentsPatchInRange,
	assertColorPatchInRange,
	mergeGradePatch,
} from "@/lib/color/color-settings-merge";
import { DEFAULT_MEDIA_ADJUSTMENTS } from "@/lib/video/video-properties";
import { resolveColorFilterSettings } from "@/lib/filters/filter-resolver";
import {
	applyTextAnimationPreset,
	getTextAnimationPreset,
	updateTextAnimationPhaseTiming,
} from "@/lib/text/text-animation-presets";
import type { TextAnimationPhase } from "@/lib/text/text-animation-presets";
import { assertTimelineProjectActive } from "./claude-timeline-project-guard";
import { resolveNamedTrack } from "./claude-named-track";
import { rendererOnlyMediaVisuals } from "./renderer-only-visuals";
import {
	normalizeCaptionStyleInput,
	secondaryCaptionText,
} from "../../../../../electron/types/caption-style-input";
import { readMediaCrop } from "../../../../../electron/types/media-crop";
import { resolveClaudeStickerGeometry } from "./claude-sticker-geometry";
import {
	parseTimelineColorLabel,
	resolveTimelineColorLabel,
} from "@/lib/timeline/timeline-color-labels";

const CLAUDE_MEDIA_ELEMENT_TYPES = {
	media: "media",
	video: "video",
	audio: "audio",
	image: "image",
} as const;

const DEFAULT_MEDIA_DURATION_SECONDS = 10;
const DEFAULT_ADJUSTMENT_DURATION_SECONDS = 10;
const DEFAULT_TEXT_DURATION_SECONDS = 5;
const DEFAULT_TEXT_CONTENT = "Text";
const CLAUDE_DETERMINISTIC_MEDIA_ID_PREFIX = "media_";

function requestedElementId({ element }: { element: Partial<ClaudeElement> }): {
	id?: string;
} {
	return typeof element.id === "string" && element.id.trim().length > 0
		? { id: element.id }
		: {};
}

/** A request's collision policy is one batch-add takes (QTL-002), or none. */
function assertCollisionPolicy(
	collision: unknown
): asserts collision is "insert" | "overwrite" | "reject" | undefined {
	if (
		collision !== undefined &&
		collision !== "insert" &&
		collision !== "overwrite" &&
		collision !== "reject"
	) {
		throw new Error("collision must be one of: reject, insert, overwrite");
	}
}

/**
 * Add through the store and return the new id, or throw with the store's own
 * reason — an occupied span names the clip in the way and the next free start.
 */
function addElementOrThrow({
	timelineStore,
	trackId,
	element,
	elementType,
	collision,
}: {
	timelineStore: TimelineStoreState;
	trackId: string;
	element: Parameters<TimelineStoreState["addElementToTrack"]>[1];
	elementType: string;
	/** The request's collision policy, as batch-add takes it (QTL-002). */
	collision?: unknown;
}): string {
	assertCollisionPolicy(collision);
	let rejection: string | undefined;
	const elementId = timelineStore.addElementToTrack(trackId, element, {
		...(collision ? { collision } : {}),
		onRejected: (reason) => {
			rejection = reason;
		},
	});
	if (elementId) return elementId;
	const failure = `Failed to add ${elementType} element to the timeline`;
	throw new Error(rejection ? `${failure}: ${rejection}` : failure);
}

export const CLAUDE_TEXT_PROPERTY_KEYS = [
	"jianyingTextStyle",
	"fontAsset",
	"textTemplateId",
	"stylePresetId",
	"language",
	"fontSize",
	"fontFamily",
	"color",
	"backgroundColor",
	"textAlign",
	"fontWeight",
	"fontStyle",
	"textDecoration",
	"x",
	"y",
	"width",
	"height",
	"rotation",
	"opacity",
	"letterSpacing",
	"lineHeight",
	"verticalAlign",
	"strokeColor",
	"strokeWidth",
	"strokeOpacity",
	"backgroundOpacity",
	"backgroundRadius",
	"backgroundPadding",
	"shadowColor",
	"shadowOpacity",
	"shadowOffsetX",
	"shadowOffsetY",
	"shadowBlur",
	"glowColor",
	"glowOpacity",
	"glowBlur",
	"curve",
	"animationType",
	"animationDuration",
	"animationDelay",
	"textAnimations",
	"keyframes",
	"blendMode",
	"trackingTargetId",
	"trackingOffsetX",
	"trackingOffsetY",
	"trackingRotation",
] as const satisfies readonly (keyof ClaudeTextProperties)[];

type ClaudeTextPropertyKey = (typeof CLAUDE_TEXT_PROPERTY_KEYS)[number];

export type ValidatedClaudeTextProperties = Omit<
	ClaudeTextProperties,
	"textAnimations" | "textAnimationPreset"
> & {
	textAnimations?: TextAnimationsV1;
};

const isFiniteNumber = (value: unknown): boolean =>
	typeof value === "number" && Number.isFinite(value);
const isString = (value: unknown): boolean => typeof value === "string";
const isBoolean = (value: unknown): boolean => typeof value === "boolean";
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf =
	(...allowed: string[]) =>
	(value: unknown): boolean =>
		typeof value === "string" && allowed.includes(value);

/**
 * Runtime validators for external text-property input. The Claude HTTP API
 * feeds this helper, so each value must match the type/enum declared on
 * ClaudeTextProperties before it reaches the timeline store.
 */
const CLAUDE_TEXT_PROPERTY_VALIDATORS: Record<
	ClaudeTextPropertyKey,
	(value: unknown) => boolean
> = {
	jianyingTextStyle: isPlainObject,
	fontAsset: (value) => isLocalFontAssetReference({ value }),
	textTemplateId: isString,
	stylePresetId: isString,
	language: isString,
	fontSize: isFiniteNumber,
	fontFamily: isString,
	color: isString,
	backgroundColor: isString,
	textAlign: oneOf("left", "center", "right"),
	fontWeight: oneOf("normal", "bold"),
	fontStyle: oneOf("normal", "italic"),
	textDecoration: oneOf("none", "underline", "line-through"),
	x: isFiniteNumber,
	y: isFiniteNumber,
	width: isFiniteNumber,
	height: isFiniteNumber,
	rotation: isFiniteNumber,
	opacity: isFiniteNumber,
	letterSpacing: isFiniteNumber,
	lineHeight: isFiniteNumber,
	verticalAlign: oneOf("top", "middle", "bottom"),
	strokeColor: isString,
	strokeWidth: isFiniteNumber,
	strokeOpacity: isFiniteNumber,
	backgroundOpacity: isFiniteNumber,
	backgroundRadius: isFiniteNumber,
	backgroundPadding: isFiniteNumber,
	shadowColor: isString,
	shadowOpacity: isFiniteNumber,
	shadowOffsetX: isFiniteNumber,
	shadowOffsetY: isFiniteNumber,
	shadowBlur: isFiniteNumber,
	glowColor: isString,
	glowOpacity: isFiniteNumber,
	glowBlur: isFiniteNumber,
	curve: isFiniteNumber,
	animationType: oneOf("none", "fade", "slide-up", "slide-left"),
	animationDuration: isFiniteNumber,
	animationDelay: isFiniteNumber,
	textAnimations: isPlainObject,
	keyframes: isPlainObject,
	blendMode: oneOf(
		"normal",
		"multiply",
		"screen",
		"overlay",
		"darken",
		"lighten"
	),
	trackingTargetId: isString,
	trackingOffsetX: isFiniteNumber,
	trackingOffsetY: isFiniteNumber,
	trackingRotation: isBoolean,
};

export function normalizeClaudeTextAnimations({
	elementId,
	fps,
	value,
}: {
	elementId: string;
	fps: number;
	value: unknown;
}): TextAnimationsV1 {
	const normalization = normalizeTextAnimations({
		element: {
			id: elementId,
			type: "text",
			textAnimations: value as TextAnimationsV1,
		} as TextElement,
		fps,
	});
	if (normalization.source === "unsupported") {
		const schemaVersion = isPlainObject(value)
			? (value as Record<string, unknown>).schemaVersion
			: undefined;
		throw new Error(
			`Unsupported QCut text animation schema version: ${String(schemaVersion)}`
		);
	}
	if (
		normalization.source !== "canonical" ||
		!normalization.animation ||
		normalization.issues.length > 0
	) {
		throw new Error("Invalid QCut text animation configuration");
	}
	return normalization.animation;
}

export const CLAUDE_TEXT_ANCHORS = [
	"top-left",
	"top-center",
	"top-right",
	"center-left",
	"center",
	"center-right",
	"bottom-left",
	"bottom-center",
	"bottom-right",
] as const;
export type ClaudeTextAnchor = (typeof CLAUDE_TEXT_ANCHORS)[number];

const DEFAULT_TEXT_BOX_WIDTH = 640;
const DEFAULT_TEXT_BOX_HEIGHT = 180;

/**
 * `anchor` on an added text element places its box against a canvas edge or
 * corner instead of giving `x`/`y` (pixel offsets from the canvas centre):
 * the box sits `anchorInset` pixels (default 5 % of the shorter canvas side)
 * inside the edge. Explicit `x`/`y` win over the anchor on their axis.
 */
export function resolveClaudeTextAnchor({
	element,
	properties,
	canvas = useProjectStore.getState().activeProject?.canvasSize,
}: {
	element: Record<string, unknown>;
	properties: ValidatedClaudeTextProperties;
	canvas?: { width: number; height: number };
}): Pick<ValidatedClaudeTextProperties, "x" | "y"> {
	const anchor =
		element.anchor ??
		(element.style as Record<string, unknown> | undefined)?.anchor;
	if (anchor === undefined) return {};
	if (
		typeof anchor !== "string" ||
		!CLAUDE_TEXT_ANCHORS.includes(anchor as ClaudeTextAnchor)
	) {
		throw new Error(
			`Unsupported text anchor "${String(anchor)}"; expected one of ${CLAUDE_TEXT_ANCHORS.join(", ")}`
		);
	}
	if (!canvas) throw new Error("A text anchor needs an open project canvas");
	const inset =
		typeof element.anchorInset === "number" &&
		Number.isFinite(element.anchorInset)
			? element.anchorInset
			: Math.round(Math.min(canvas.width, canvas.height) * 0.05);
	const boxWidth = properties.width ?? DEFAULT_TEXT_BOX_WIDTH;
	const boxHeight = properties.height ?? DEFAULT_TEXT_BOX_HEIGHT;
	const [vertical, horizontal] =
		anchor === "center" ? ["center", "center"] : anchor.split("-");
	const x =
		horizontal === "left"
			? -canvas.width / 2 + inset + boxWidth / 2
			: horizontal === "right"
				? canvas.width / 2 - inset - boxWidth / 2
				: 0;
	const y =
		vertical === "top"
			? -canvas.height / 2 + inset + boxHeight / 2
			: vertical === "bottom"
				? canvas.height / 2 - inset - boxHeight / 2
				: 0;
	return {
		...(properties.x === undefined ? { x } : {}),
		...(properties.y === undefined ? { y } : {}),
	};
}

/** Read text properties from top-level fields, falling back to legacy style. */
export function getClaudeTextProperties({
	element,
	fps = useProjectStore.getState().activeProject?.fps ?? 30,
}: {
	element: { style?: Record<string, unknown> } & Record<string, unknown>;
	fps?: number;
}): ValidatedClaudeTextProperties {
	element = resolveClaudeTextTemplate({ element });
	const properties: Record<string, unknown> = {};
	const style = element.style ?? {};
	for (const key of CLAUDE_TEXT_PROPERTY_KEYS) {
		const value = element[key] !== undefined ? element[key] : style[key];
		if (value === undefined) continue;
		if (key === "jianyingTextStyle") {
			const normalized = normalizeJianyingTextStyleReference({ value });
			if (normalized) properties[key] = normalized;
			continue;
		}
		if (key === "textAnimations") {
			properties[key] = normalizeClaudeTextAnimations({
				elementId: typeof element.id === "string" ? element.id : "claude-text",
				fps,
				value,
			});
			continue;
		}
		if (!CLAUDE_TEXT_PROPERTY_VALIDATORS[key](value)) {
			debugWarn(
				`[ClaudeTimelineBridge] Dropping invalid text property "${key}":`,
				value
			);
			continue;
		}
		properties[key] = value;
	}

	const presetValue = element.textAnimationPreset ?? style.textAnimationPreset;
	if (presetValue !== undefined) {
		if (!isPlainObject(presetValue)) {
			throw new Error("Text animation preset must be an object");
		}
		const phase = presetValue.phase;
		const presetId = presetValue.presetId;
		if (phase !== "entrance" && phase !== "exit" && phase !== "loop") {
			throw new Error(`Invalid text animation phase: ${String(phase)}`);
		}
		if (typeof presetId !== "string" || !presetId.trim()) {
			throw new Error("Text animation preset requires presetId");
		}
		const preset = getTextAnimationPreset({
			phase: phase as TextAnimationPhase,
			presetId,
		});
		if (preset.id !== presetId) {
			throw new Error(`Unknown ${phase} text animation preset: ${presetId}`);
		}
		const currentAnimations = properties.textAnimations as
			| TextAnimationsV1
			| undefined;
		let animations = applyTextAnimationPreset({
			animations: currentAnimations,
			preset,
		});
		const duration = presetValue.duration;
		const delay = presetValue.delay;
		if (
			(duration !== undefined &&
				(!isFiniteNumber(duration) || (duration as number) <= 0)) ||
			(delay !== undefined && (!isFiniteNumber(delay) || (delay as number) < 0))
		) {
			throw new Error(
				"Text animation preset duration must be > 0 and delay must be >= 0"
			);
		}
		if (duration !== undefined || delay !== undefined) {
			animations = updateTextAnimationPhaseTiming({
				animations,
				phase,
				duration: duration as number | undefined,
				delay: delay as number | undefined,
			});
		}
		properties.textAnimations = animations;
	}
	return properties as ValidatedClaudeTextProperties;
}

const SPEED_EASINGS = new Set([
	"linear",
	"easeIn",
	"easeOut",
	"easeInOut",
	"spring",
]);

export function getClaudeMediaTimingProperties({
	element,
}: {
	element: Partial<ClaudeMediaTimingProperties> & {
		style?: Record<string, unknown>;
	};
}): ClaudeMediaTimingProperties {
	const style = element.style ?? {};
	const read = (key: keyof ClaudeMediaTimingProperties) =>
		element[key] ?? style[key];
	const properties: ClaudeMediaTimingProperties = {};
	const playbackRate = read("playbackRate");
	if (typeof playbackRate === "number" && Number.isFinite(playbackRate)) {
		properties.playbackRate = Math.min(
			MAX_PLAYBACK_RATE,
			Math.max(MIN_PLAYBACK_RATE, playbackRate)
		);
	}

	const speedKeyframes = read("speedKeyframes");
	if (
		Array.isArray(speedKeyframes) &&
		speedKeyframes.every(
			(keyframe) =>
				isPlainObject(keyframe) &&
				typeof keyframe.frame === "number" &&
				Number.isFinite(keyframe.frame) &&
				keyframe.frame >= 0 &&
				typeof keyframe.value === "number" &&
				Number.isFinite(keyframe.value) &&
				typeof keyframe.easing === "string" &&
				SPEED_EASINGS.has(keyframe.easing)
		)
	) {
		properties.speedKeyframes = speedKeyframes.map((keyframe, index) => ({
			id:
				typeof keyframe.id === "string" && keyframe.id.length > 0
					? keyframe.id
					: `speed-${index}`,
			frame: keyframe.frame as number,
			value: Math.min(
				MAX_PLAYBACK_RATE,
				Math.max(MIN_PLAYBACK_RATE, keyframe.value as number)
			),
			easing: keyframe.easing as
				| "linear"
				| "easeIn"
				| "easeOut"
				| "easeInOut"
				| "spring",
		}));
	}

	const reverse = read("reverse");
	if (typeof reverse === "boolean") properties.reverse = reverse;
	const freezeFrameTime = read("freezeFrameTime");
	if (
		typeof freezeFrameTime === "number" &&
		Number.isFinite(freezeFrameTime) &&
		freezeFrameTime >= 0
	) {
		properties.freezeFrameTime = freezeFrameTime;
	}
	const freezeFrameDuration = read("freezeFrameDuration");
	if (
		typeof freezeFrameDuration === "number" &&
		Number.isFinite(freezeFrameDuration) &&
		freezeFrameDuration >= 0
	) {
		properties.freezeFrameDuration = freezeFrameDuration;
	}
	const preservePitch = read("preservePitch");
	if (typeof preservePitch === "boolean") {
		properties.preservePitch = preservePitch;
	}
	const frameInterpolation = read("frameInterpolation");
	if (
		frameInterpolation === "none" ||
		frameInterpolation === "blend" ||
		frameInterpolation === "motion-compensated" ||
		frameInterpolation === "neural"
	) {
		properties.frameInterpolation = frameInterpolation;
	}
	return properties;
}

const MEDIA_FIT_MODES = new Set(["cover", "contain", "fill"]);
const MEDIA_VISUAL_NUMBER_KEYS = [
	"x",
	"y",
	"rotation",
	"scaleX",
	"scaleY",
	"opacity",
] as const;

const MEDIA_BLEND_MODES = new Set([
	"normal",
	"multiply",
	"screen",
	"overlay",
	"darken",
	"lighten",
]);

type ClaudeMediaVisualFields = Partial<
	Pick<
		MediaElement,
		| "fitMode"
		| "x"
		| "y"
		| "rotation"
		| "scaleX"
		| "scaleY"
		| "opacity"
		| "blendMode"
		| "blendEnabled"
		| "flipHorizontal"
		| "flipVertical"
		| "crop"
	>
>;

/**
 * A clip's place on the canvas (`x`, `y` pixel offsets from the centre,
 * `rotation`, `scaleX`, `scaleY`, `opacity`), its `fitMode`, its `crop` and
 * flips (`flipHorizontal`, `flipVertical`) and how it blends with what is
 * under it (`blendMode`, `blendEnabled`), read the same way for an add and a
 * patch so an exported clip round-trips through `timeline apply`. A
 * malformed value throws before anything is stored.
 */
export function readClaudeMediaVisualFields({
	element,
}: {
	element: Record<string, unknown>;
}): ClaudeMediaVisualFields {
	const fields: ClaudeMediaVisualFields = {};
	if (element.fitMode !== undefined) {
		if (
			typeof element.fitMode !== "string" ||
			!MEDIA_FIT_MODES.has(element.fitMode)
		) {
			throw new Error("fitMode must be one of cover, contain, fill");
		}
		fields.fitMode = element.fitMode as MediaElement["fitMode"];
	}
	for (const key of MEDIA_VISUAL_NUMBER_KEYS) {
		const value = element[key];
		if (value === undefined) continue;
		if (typeof value !== "number" || !Number.isFinite(value)) {
			throw new Error(`${key} must be a finite number`);
		}
		fields[key] = value;
	}
	if (element.blendMode !== undefined) {
		if (
			typeof element.blendMode !== "string" ||
			!MEDIA_BLEND_MODES.has(element.blendMode)
		) {
			throw new Error(
				"blendMode must be one of normal, multiply, screen, overlay, darken, lighten"
			);
		}
		fields.blendMode = element.blendMode as MediaElement["blendMode"];
	}
	if (element.blendEnabled !== undefined) {
		if (typeof element.blendEnabled !== "boolean") {
			throw new Error("blendEnabled must be true or false");
		}
		fields.blendEnabled = element.blendEnabled;
	}
	for (const key of ["flipHorizontal", "flipVertical"] as const) {
		const value = element[key];
		if (value === undefined) continue;
		if (typeof value !== "boolean") {
			throw new Error(`${key} must be true or false`);
		}
		fields[key] = value;
	}
	if (element.crop !== undefined) {
		fields.crop = readMediaCrop({ crop: element.crop });
	}
	return fields;
}

export type TimelineStoreState = ReturnType<typeof useTimelineStore.getState>;

const projectMediaSyncInFlight = new Map<string, Promise<void>>();

/**
 * Calculate effective duration with safe trim handling
 */
export function getEffectiveDuration(element: TimelineElement): number {
	const trimStart = element.trimStart ?? 0;
	const trimEnd = element.trimEnd ?? 0;
	const effectiveDuration = element.duration - trimStart - trimEnd;
	return Math.max(0, effectiveDuration);
}

export function getTimelineElementDuration({
	element,
	fps,
}: {
	element: TimelineElement;
	fps: number;
}): number {
	if (element.type === "media") {
		return getMediaTimelineDuration(element, fps);
	}
	return getEffectiveDuration(element);
}

/**
 * Calculate total duration from tracks
 */
export function calculateTimelineDuration({
	tracks,
	fps,
}: {
	tracks: TimelineTrack[];
	fps: number;
}): number {
	let maxEndTime = 0;
	for (const track of tracks) {
		for (const element of track.elements) {
			const timelineDuration = getTimelineElementDuration({ element, fps });
			const endTime = element.startTime + timelineDuration;
			if (endTime > maxEndTime) {
				maxEndTime = endTime;
			}
		}
	}
	return maxEndTime;
}

/**
 * Find track containing an element
 */
export function findTrackByElementId(
	tracks: TimelineTrack[],
	elementId: string
): TimelineTrack | null {
	return (
		tracks.find((track) => track.elements.some((e) => e.id === elementId)) ||
		null
	);
}

/** Check if element type is a media type (media, video, audio, image). */
export function isClaudeMediaElementType({
	type,
}: {
	type: Partial<ClaudeElement>["type"] | undefined;
}): boolean {
	return (
		type === CLAUDE_MEDIA_ELEMENT_TYPES.media ||
		type === CLAUDE_MEDIA_ELEMENT_TYPES.video ||
		type === CLAUDE_MEDIA_ELEMENT_TYPES.audio ||
		type === CLAUDE_MEDIA_ELEMENT_TYPES.image
	);
}

type ClaudeAdjustmentFields = Partial<{
	name: string;
	opacity: number;
	color: MediaColorSettings;
	adjustments: MediaAdjustments;
	masks: MediaMask[];
}>;

const FILTER_STACK_FIDELITIES = new Set([
	"lut",
	"structural",
	"native-local",
	"safe-passthrough",
]);

/**
 * Validates an untrusted `filterStack` payload from the bridge. Invalid
 * shapes throw (matching enhancements/keyframes behavior) so a malformed
 * stack fails the batch instead of being silently dropped.
 */
export function parseClaudeMediaFilterStack({
	value,
}: {
	value: unknown;
}): MediaFilterStack {
	if (!isPlainObject(value)) {
		throw new Error("filterStack must be an object");
	}
	const stack = value as Record<string, unknown>;
	if (typeof stack.enabled !== "boolean") {
		throw new Error("filterStack.enabled must be a boolean");
	}
	if (!Array.isArray(stack.effects) || stack.effects.length > 16) {
		throw new Error("filterStack.effects must be an array of at most 16");
	}
	const seenIds = new Set<string>();
	for (const [index, entry] of stack.effects.entries()) {
		if (!isPlainObject(entry)) {
			throw new Error(`filterStack.effects[${index}] must be an object`);
		}
		const effect = entry as Record<string, unknown>;
		if (typeof effect.id !== "string" || effect.id.length === 0) {
			throw new Error(`filterStack.effects[${index}].id must be a string`);
		}
		if (seenIds.has(effect.id)) {
			throw new Error(`filterStack effect id ${effect.id} repeats`);
		}
		seenIds.add(effect.id);
		if (typeof effect.enabled !== "boolean") {
			throw new Error(`filterStack.effects[${index}].enabled must be boolean`);
		}
		if (typeof effect.resourceId !== "string" || !effect.resourceId) {
			throw new Error(`filterStack.effects[${index}].resourceId is required`);
		}
		if (typeof effect.version !== "string" || !effect.version) {
			throw new Error(`filterStack.effects[${index}].version is required`);
		}
		const intensity = effect.intensity;
		if (
			typeof intensity !== "number" ||
			!Number.isFinite(intensity) ||
			intensity < 0 ||
			intensity > 100
		) {
			throw new Error(`filterStack.effects[${index}].intensity must be 0..100`);
		}
		if (typeof effect.implementation !== "string") {
			throw new Error(
				`filterStack.effects[${index}].implementation is required`
			);
		}
		if (
			typeof effect.fidelity !== "string" ||
			!FILTER_STACK_FIDELITIES.has(effect.fidelity)
		) {
			throw new Error(`filterStack.effects[${index}].fidelity is invalid`);
		}
		if (!isPlainObject(effect.color)) {
			throw new Error(`filterStack.effects[${index}].color must be an object`);
		}
	}
	return value as unknown as MediaFilterStack;
}

export function getClaudeAdjustmentFields({
	element,
	current,
}: {
	element: Partial<ClaudeElement> & Record<string, unknown>;
	/**
	 * The adjustment layer being updated. When given, a partial grade merges
	 * into this layer's current grade with `color.basic` winning any field the
	 * legacy `adjustments` also name, and the stored mirror is regenerated —
	 * the same rules a media clip's patch follows. Creation leaves it unset:
	 * a new layer's partial grade is completed from the editor's defaults.
	 */
	current?: { color?: MediaColorSettings; adjustments?: MediaAdjustments };
}): ClaudeAdjustmentFields {
	const fields: ClaudeAdjustmentFields = {};
	const rawColor = element.color;
	const rawAdjustments = element.adjustments;
	const rawMasks = element.masks;

	if (typeof element.name === "string" && element.name.trim().length > 0) {
		fields.name = element.name;
	}
	if (isFiniteNumber(element.opacity)) {
		fields.opacity = element.opacity;
	}
	if (isPlainObject(rawColor)) {
		assertColorPatchInRange({ patch: rawColor as Record<string, unknown> });
	}
	if (isPlainObject(rawAdjustments)) {
		assertAdjustmentsPatchInRange({
			patch: rawAdjustments as Partial<MediaAdjustments>,
		});
	}
	if (current && (isPlainObject(rawColor) || isPlainObject(rawAdjustments))) {
		const graded = mergeGradePatch({
			current: normalizeMediaColorSettings({ element: current }),
			colorPatch: isPlainObject(rawColor)
				? (rawColor as Record<string, unknown>)
				: undefined,
			adjustmentsPatch: isPlainObject(rawAdjustments)
				? (rawAdjustments as Partial<MediaAdjustments>)
				: undefined,
		});
		fields.color = graded.color;
		fields.adjustments = graded.adjustments;
	} else {
		// A partial grade from the CLI is stored complete: missing fields take
		// the editor's defaults instead of leaving holes the renderer must
		// guess.
		if (isPlainObject(rawColor)) {
			fields.color = normalizeMediaColorSettings({
				element: { color: rawColor as unknown as MediaColorSettings },
			});
		}
		if (isPlainObject(rawAdjustments)) {
			fields.adjustments = {
				...DEFAULT_MEDIA_ADJUSTMENTS,
				...(rawAdjustments as Partial<MediaAdjustments>),
			};
		}
	}
	if (Array.isArray(rawMasks)) {
		fields.masks = rawMasks as unknown as MediaMask[];
	}

	return fields;
}

/** Get element start time, defaulting to 0 if not set. */
function getElementStartTime({
	element,
}: {
	element: Partial<ClaudeElement>;
}): number {
	if (typeof element.startTime === "number" && element.startTime >= 0) {
		return element.startTime;
	}
	return 0;
}

/** Whether the request itself says how long the element is. */
function requestsDuration({
	element,
}: {
	element: Partial<ClaudeElement>;
}): boolean {
	if (typeof element.duration === "number" && element.duration > 0) {
		return true;
	}
	return (
		typeof element.startTime === "number" &&
		typeof element.endTime === "number" &&
		element.endTime > element.startTime
	);
}

/** Derive element duration from start/end times or use fallback. */
function getElementDuration({
	element,
	fallbackDuration,
}: {
	element: Partial<ClaudeElement>;
	fallbackDuration: number;
}): number {
	if (
		typeof element.startTime === "number" &&
		typeof element.endTime === "number"
	) {
		const rangeDuration = element.endTime - element.startTime;
		if (rangeDuration > 0) {
			return rangeDuration;
		}
	}

	if (typeof element.duration === "number" && element.duration > 0) {
		return element.duration;
	}

	if (fallbackDuration > 0) {
		return fallbackDuration;
	}

	return DEFAULT_MEDIA_DURATION_SECONDS;
}

/** Find matching media item by source name, source ID, or media ID. */
function findMediaItemForElement({
	element,
	mediaItems,
}: {
	element: Partial<ClaudeElement>;
	mediaItems: MediaItem[];
}): MediaItem | null {
	// Check mediaId first (used by CLI add-element)
	if (element.mediaId) {
		const mediaByMediaId = mediaItems.find(
			(item) => item.id === element.mediaId
		);
		if (mediaByMediaId) {
			return mediaByMediaId;
		}
	}

	if (element.sourceName) {
		// Exact match first
		const mediaByName = mediaItems.find(
			(item) => item.name === element.sourceName
		);
		if (mediaByName) {
			return mediaByName;
		}

		// Case-insensitive fallback
		const lowerName = element.sourceName.toLowerCase();
		const mediaByNameCI = mediaItems.find(
			(item) => item.name.toLowerCase() === lowerName
		);
		if (mediaByNameCI) {
			return mediaByNameCI;
		}
	}

	if (element.sourceId) {
		const mediaById = mediaItems.find((item) => item.id === element.sourceId);
		if (mediaById) {
			return mediaById;
		}

		const decodedSourceName = getSourceNameFromDeterministicSourceId({
			sourceId: element.sourceId,
		});
		if (decodedSourceName) {
			const mediaByDecodedName = mediaItems.find(
				(item) => item.name === decodedSourceName
			);
			if (mediaByDecodedName) {
				return mediaByDecodedName;
			}
		}
	}

	return null;
}

/** Decode a base64url-encoded UTF-8 string, returning null on failure. */
function decodeBase64UrlUtf8({ encoded }: { encoded: string }): string | null {
	try {
		const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
		const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
		const binary = window.atob(padded);
		const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		return new TextDecoder().decode(bytes);
	} catch {
		return null;
	}
}

/** Extract original source name from a deterministic media ID prefix. */
function getSourceNameFromDeterministicSourceId({
	sourceId,
}: {
	sourceId: string;
}): string | null {
	if (!sourceId.startsWith(CLAUDE_DETERMINISTIC_MEDIA_ID_PREFIX)) {
		return null;
	}

	const encodedName = sourceId.slice(
		CLAUDE_DETERMINISTIC_MEDIA_ID_PREFIX.length
	);
	if (!encodedName) {
		return null;
	}

	return decodeBase64UrlUtf8({ encoded: encodedName });
}

/** Sync project media from disk if not already in flight. */
export async function syncProjectMediaIfNeeded({
	projectId,
}: {
	projectId: string;
}): Promise<void> {
	const existingSync = projectMediaSyncInFlight.get(projectId);
	if (existingSync) {
		await existingSync;
		return;
	}

	const syncPromise = (async (): Promise<void> => {
		try {
			const { syncProjectFolder } = await import(
				"@/lib/project/project-folder-sync"
			);
			await syncProjectFolder(projectId);
		} catch (error) {
			debugWarn("[ClaudeTimelineBridge] Media sync failed:", error);
		} finally {
			projectMediaSyncInFlight.delete(projectId);
		}
	})();

	projectMediaSyncInFlight.set(projectId, syncPromise);
	await syncPromise;
}

/**
 * Locate the MediaItem that corresponds to a Claude timeline element, performing a project media sync when necessary.
 *
 * @param element - The Claude element to resolve a media item for (may be partial).
 * @param projectId - The current project ID used to trigger a media sync if the item is not already present; if omitted no sync will be attempted.
 * @returns The matching `MediaItem` when found, or `null` if no match could be resolved.
 */
async function resolveMediaItemForElement({
	element,
	projectId,
}: {
	element: Partial<ClaudeElement>;
	projectId: string | undefined;
}): Promise<MediaItem | null> {
	try {
		const mediaBeforeSync = findMediaItemForElement({
			element,
			mediaItems: useMediaStore.getState().mediaItems,
		});
		if (mediaBeforeSync) {
			return mediaBeforeSync;
		}

		if (!projectId || !platform().projectFolder) {
			return null;
		}

		await syncProjectMediaIfNeeded({ projectId });

		return findMediaItemForElement({
			element,
			mediaItems: useMediaStore.getState().mediaItems,
		});
	} catch (error) {
		debugWarn("[ClaudeTimelineBridge] Media resolution failed:", error);
		return null;
	}
}

/** Add a Claude media element to the timeline store. */
export async function addClaudeMediaElement({
	element,
	timelineStore,
	projectId,
}: {
	element: Partial<ClaudeElement>;
	timelineStore: TimelineStoreState;
	projectId: string;
}): Promise<string> {
	assertTimelineProjectActive({ projectId });
	const mediaItem = await resolveMediaItemForElement({
		element,
		projectId,
	});
	assertTimelineProjectActive({ projectId });

	if (!mediaItem) {
		const requestedMedia =
			element.sourceName || element.sourceId || element.mediaId || "unknown";
		debugWarn("[ClaudeTimelineBridge] Media not found:", requestedMedia);
		throw new Error(`Media source could not be resolved: ${requestedMedia}`);
	}

	const resolvedId = mediaItem.id;
	const resolvedName = mediaItem.name;
	const knownDuration =
		typeof mediaItem.duration === "number" && mediaItem.duration > 0
			? mediaItem.duration
			: undefined;
	// A still has no length of its own, but a video or audio clip placed at a
	// guessed length would be silently wrong, so ask for one instead.
	if (
		knownDuration === undefined &&
		mediaItem.type !== "image" &&
		!requestsDuration({ element })
	) {
		throw new Error(
			`The length of "${resolvedName}" is not known yet; pass duration (seconds) or durationFrames`
		);
	}
	const fallbackDuration = knownDuration ?? DEFAULT_MEDIA_DURATION_SECONDS;
	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration,
	});

	// Route audio files to an audio track, matching the app's own drag-drop
	// behavior (timeline-add-ops), instead of stacking them on the media track.
	const trackType = mediaItem.type === "audio" ? "audio" : "media";

	// A caller that names a track has asked for that specific lane, so honor it
	// and let the store refuse an occupied span. Only an unnamed request gets a
	// lane picked for it, in which case the span keeps it off an occupied one.
	const namedTrack = resolveNamedTrack({
		tracks: timelineStore.tracks,
		trackId: element.trackId,
		elementType: "media",
	});
	assertTimelineProjectActive({ projectId });
	const trackId =
		namedTrack?.id ??
		timelineStore.findOrCreateTrack(trackType, { startTime, duration });
	const mediaTiming = getClaudeMediaTimingProperties({ element });
	const visual = readClaudeMediaVisualFields({
		element: element as Record<string, unknown>,
	});
	const colorLabel = parseTimelineColorLabel({ value: element.colorLabel });

	const addedElementId = addElementOrThrow({
		collision: (element as Record<string, unknown>).collision,
		timelineStore,
		trackId,
		elementType: "media",
		element: {
			...requestedElementId({ element }),
			type: "media",
			// The clip's own name when the request carries one (an export does),
			// else the media file's.
			name:
				typeof element.name === "string" && element.name.trim()
					? element.name.trim()
					: resolvedName,
			mediaId: resolvedId,
			startTime,
			duration,
			trimStart:
				typeof element.trimStart === "number" && element.trimStart >= 0
					? element.trimStart
					: 0,
			trimEnd:
				typeof element.trimEnd === "number" && element.trimEnd >= 0
					? element.trimEnd
					: 0,
			fitMode: "cover",
			...(colorLabel ? { colorLabel } : {}),
			...mediaTiming,
			...(typeof element.volume === "number" ? { volume: element.volume } : {}),
			...visual,
		},
	});
	debugLog("[ClaudeTimelineBridge] Added media element:", resolvedName);
	return addedElementId;
}

/** Add a Claude text element to the timeline store. */
export function addClaudeTextElement({
	element,
	timelineStore,
}: {
	element: Partial<ClaudeElement>;
	timelineStore: TimelineStoreState;
}): string {
	// A named track is the lane asked for; only an unnamed request gets one
	// picked (or made) for it, like the batch add.
	const namedTrack = resolveNamedTrack({
		tracks: timelineStore.tracks,
		trackId: element.trackId,
		elementType: "text",
	});
	const trackId = namedTrack?.id ?? timelineStore.findOrCreateTrack("text");
	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_TEXT_DURATION_SECONDS,
	});
	const content =
		typeof element.content === "string" && element.content.trim().length > 0
			? element.content
			: DEFAULT_TEXT_CONTENT;
	const textProperties = getClaudeTextProperties({
		element: element as Partial<ClaudeElement> & Record<string, unknown>,
	});
	Object.assign(
		textProperties,
		resolveClaudeTextAnchor({
			element: element as Record<string, unknown>,
			properties: textProperties,
		})
	);

	const addedElementId = addElementOrThrow({
		collision: (element as Record<string, unknown>).collision,
		timelineStore,
		trackId,
		elementType: "text",
		element: {
			...requestedElementId({ element }),
			type: "text",
			name: content,
			content,
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			fontSize: 48,
			fontFamily: "Inter",
			color: "#ffffff",
			backgroundColor: "transparent",
			textAlign: "center",
			fontWeight: "normal",
			fontStyle: "normal",
			textDecoration: "none",
			// Pixel offsets from the canvas centre, like the editor's own text.
			x: 0,
			y: 0,
			rotation: 0,
			opacity: 1,
			...textProperties,
		},
	});
	debugLog("[ClaudeTimelineBridge] Added text element:", content);
	return addedElementId;
}

/** Add a Claude adjustment element to the timeline store. */
export function addClaudeAdjustmentElement({
	element,
	timelineStore,
}: {
	element: Partial<ClaudeElement> & { trackId?: string };
	timelineStore: TimelineStoreState;
}): string {
	const namedTrack = resolveNamedTrack({
		tracks: timelineStore.tracks,
		trackId: element.trackId,
		elementType: "adjustment",
	});
	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_ADJUSTMENT_DURATION_SECONDS,
	});
	// A named track is honored as asked; an unnamed one must have room.
	const trackId =
		namedTrack?.id ??
		timelineStore.findOrCreateTrack("adjustment", { startTime, duration });
	const adjustmentFields = getClaudeAdjustmentFields({
		element: element as Partial<ClaudeElement> & Record<string, unknown>,
	});

	const addedElementId = addElementOrThrow({
		collision: (element as Record<string, unknown>).collision,
		timelineStore,
		trackId,
		elementType: "adjustment",
		element: {
			...requestedElementId({ element }),
			type: "adjustment",
			name: adjustmentFields.name ?? "自定义调节",
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			opacity: adjustmentFields.opacity ?? 1,
			...(adjustmentFields.color ? { color: adjustmentFields.color } : {}),
			...(adjustmentFields.adjustments
				? { adjustments: adjustmentFields.adjustments }
				: {}),
			...(adjustmentFields.masks ? { masks: adjustmentFields.masks } : {}),
		},
	});
	debugLog("[ClaudeTimelineBridge] Added adjustment element:", addedElementId);
	return addedElementId;
}

const DEFAULT_STICKER_DURATION_SECONDS = 5;

const STICKER_ANIMATION_IN_OUT_TYPES = new Set<string>([
	"none",
	"fade",
	"slide-left",
	"slide-right",
	"slide-up",
	"slide-down",
	"zoom-in",
	"zoom-out",
]);
const STICKER_ANIMATION_LOOP_TYPES = new Set<string>([
	"none",
	"pulse",
	"drift",
	"spin",
	"wobble",
	"bounce",
	"blink",
]);
const STICKER_LOOP_INTENSITY_MAX = 2;

export interface ClaudeStickerVisuals {
	rotation: number;
	opacity: number;
	maintainAspectRatio: boolean;
	animationInType?: MediaAnimationType;
	animationInDuration?: number;
	animationOutType?: MediaAnimationType;
	animationOutDuration?: number;
	animationLoopType?: StickerAnimationLoopType;
	animationLoopIntensity?: number;
}

function clampedStickerNumber({
	label,
	value,
	min,
	max,
}: {
	label: string;
	value: unknown;
	min: number;
	max: number;
}): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new Error(`${label} must be a finite number`);
	}
	return Math.min(max, Math.max(min, value));
}

function validatedStickerAnimationType({
	allowed,
	label,
	value,
}: {
	allowed: Set<string>;
	label: string;
	value: unknown;
}): string {
	if (typeof value !== "string" || !allowed.has(value)) {
		throw new Error(`Unsupported ${label}: ${String(value)}`);
	}
	return value;
}

/**
 * Resolves sticker visual fields (rotation, opacity, aspect lock, and the
 * in/out/loop animations) from external input using Sticker Lab defaults,
 * clamping numeric ranges and rejecting unknown animation types. The result
 * is written verbatim to both the timeline element and the overlay sticker so
 * the two stores stay in lockstep.
 */
export function resolveClaudeStickerVisuals({
	element,
	duration,
}: {
	element: Partial<ClaudeElement> & Record<string, unknown>;
	duration: number;
}): ClaudeStickerVisuals {
	if (
		element.maintainAspectRatio !== undefined &&
		typeof element.maintainAspectRatio !== "boolean"
	) {
		throw new Error("Sticker maintainAspectRatio must be a boolean");
	}
	const visuals: ClaudeStickerVisuals = {
		rotation:
			element.rotation === undefined
				? STICKER_DEFAULTS.rotation
				: clampedStickerNumber({
						label: "Sticker rotation",
						value: element.rotation,
						min: Number.MIN_SAFE_INTEGER,
						max: Number.MAX_SAFE_INTEGER,
					}),
		opacity:
			element.opacity === undefined
				? STICKER_DEFAULTS.opacity
				: clampedStickerNumber({
						label: "Sticker opacity",
						value: element.opacity,
						min: 0,
						max: 1,
					}),
		maintainAspectRatio:
			element.maintainAspectRatio ?? STICKER_DEFAULTS.maintainAspectRatio,
	};

	if (element.animationInType !== undefined) {
		visuals.animationInType = validatedStickerAnimationType({
			allowed: STICKER_ANIMATION_IN_OUT_TYPES,
			label: "sticker entrance animation",
			value: element.animationInType,
		}) as MediaAnimationType;
	}
	const animationInDuration =
		element.animationInDuration ??
		(visuals.animationInType && visuals.animationInType !== "none"
			? STICKER_DEFAULTS.animationInDuration
			: undefined);
	if (animationInDuration !== undefined) {
		visuals.animationInDuration = clampedStickerNumber({
			label: "Sticker entrance animation duration",
			value: animationInDuration,
			min: 0,
			max: duration,
		});
	}

	if (element.animationOutType !== undefined) {
		visuals.animationOutType = validatedStickerAnimationType({
			allowed: STICKER_ANIMATION_IN_OUT_TYPES,
			label: "sticker exit animation",
			value: element.animationOutType,
		}) as MediaAnimationType;
	}
	const animationOutDuration =
		element.animationOutDuration ??
		(visuals.animationOutType && visuals.animationOutType !== "none"
			? STICKER_DEFAULTS.animationOutDuration
			: undefined);
	if (animationOutDuration !== undefined) {
		visuals.animationOutDuration = clampedStickerNumber({
			label: "Sticker exit animation duration",
			value: animationOutDuration,
			min: 0,
			max: duration,
		});
	}

	if (element.animationLoopType !== undefined) {
		visuals.animationLoopType = validatedStickerAnimationType({
			allowed: STICKER_ANIMATION_LOOP_TYPES,
			label: "sticker loop animation",
			value: element.animationLoopType,
		}) as StickerAnimationLoopType;
	}
	const animationLoopIntensity =
		element.animationLoopIntensity ??
		(visuals.animationLoopType && visuals.animationLoopType !== "none"
			? STICKER_DEFAULTS.animationLoopIntensity
			: undefined);
	if (animationLoopIntensity !== undefined) {
		visuals.animationLoopIntensity = clampedStickerNumber({
			label: "Sticker loop animation intensity",
			value: animationLoopIntensity,
			min: 0,
			max: STICKER_LOOP_INTENSITY_MAX,
		});
	}
	return visuals;
}

export function resolveClaudeStickerRuntime({
	candidate,
}: {
	candidate: unknown;
}): StickerRuntimeDescriptor | undefined {
	if (candidate === undefined) return;
	assertStickerRuntimeDescriptor({ descriptor: candidate });
	return candidate as StickerRuntimeDescriptor;
}

function findOrCreateClaudeStickerTrack({
	duration,
	startTime,
	timelineStore,
}: {
	duration: number;
	startTime: number;
	timelineStore: TimelineStoreState;
}): string {
	const existingStickerTrackIds = new Set(
		timelineStore.tracks
			.filter((track) => track.type === "sticker")
			.map((track) => track.id)
	);
	const trackId = timelineStore.findOrCreateTrack("sticker", {
		startTime,
		duration,
	});
	if (!existingStickerTrackIds.has(trackId)) {
		timelineStore.moveTrack(trackId, 0);
		return trackId;
	}
	const reusedTrackIndex = timelineStore.tracks.findIndex(
		(track) => track.id === trackId
	);
	const firstMediaTrackIndex = timelineStore.tracks.findIndex(
		(track) => track.type === "media"
	);
	if (firstMediaTrackIndex >= 0 && reusedTrackIndex > firstMediaTrackIndex) {
		timelineStore.moveTrack(trackId, firstMediaTrackIndex);
	}
	return trackId;
}

/** Add a Claude sticker element to the timeline store and overlay store. */
export async function addClaudeStickerElement({
	element,
	projectId,
	timelineStore,
}: {
	element: Partial<ClaudeElement> & {
		stickerId?: string;
		mediaId?: string;
		x?: number;
		y?: number;
		width?: number;
		height?: number;
		rotation?: number;
		opacity?: number;
	};
	projectId: string;
	timelineStore: TimelineStoreState;
}): Promise<string> {
	assertTimelineProjectActive({ projectId });
	const { useStickersOverlayStore } = await import(
		"@/stores/stickers-overlay-store"
	);
	assertTimelineProjectActive({ projectId });

	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_STICKER_DURATION_SECONDS,
	});
	const stickerId = element.stickerId ?? `sticker_${Date.now()}`;
	const mediaId = element.mediaId ?? stickerId;
	const mediaItem = useMediaStore
		.getState()
		.mediaItems.find((item) => item.id === mediaId);
	if (!mediaItem) {
		throw new Error(`Sticker media source could not be resolved: ${mediaId}`);
	}
	const stickerRuntime = resolveClaudeStickerRuntime({
		candidate: element.stickerRuntime ?? mediaItem.metadata?.stickerRuntime,
	});
	if (useStickersOverlayStore.getState().overlayStickers.has(stickerId)) {
		throw new Error(`Sticker instance ID already exists: ${stickerId}`);
	}

	// One sticker track holds many stickers, one at a time; a sticker that
	// overlaps an existing one gets its own lane instead of stacking.
	assertTimelineProjectActive({ projectId });
	const trackId =
		resolveNamedTrack({
			tracks: timelineStore.tracks,
			trackId: element.trackId,
			elementType: "sticker",
		})?.id ??
		findOrCreateClaudeStickerTrack({
			timelineStore,
			startTime,
			duration,
		});

	const canvasSize = useProjectStore.getState().activeProject?.canvasSize ?? {
		width: 1920,
		height: 1080,
	};
	const geometry = resolveClaudeStickerGeometry({
		canvasSize,
		patch: element,
		space: element.stickerGeometrySpace,
	});
	const stickerVisuals = resolveClaudeStickerVisuals({
		element: element as Partial<ClaudeElement> & Record<string, unknown>,
		duration,
	});

	const addedElementId = addElementOrThrow({
		collision: (element as Record<string, unknown>).collision,
		timelineStore,
		trackId,
		elementType: "sticker",
		element: {
			...requestedElementId({ element }),
			type: "sticker",
			name: element.sourceName ?? "Sticker",
			...(element.stickerAssetId
				? { stickerAssetId: element.stickerAssetId }
				: {}),
			stickerId,
			mediaId,
			...(stickerRuntime ? { stickerRuntime } : {}),
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			...geometry,
			...stickerVisuals,
		},
	});

	// Also add to sticker overlay store for canvas rendering + export.
	try {
		debugLog(
			`[ClaudeTimelineBridge] Sticker geometry: ${geometry.x.toFixed(1)}%,${geometry.y.toFixed(1)}% ${geometry.width.toFixed(1)}%x${geometry.height.toFixed(1)}%`
		);

		debugLog(
			`[ClaudeTimelineBridge] Adding sticker to overlay store: mediaId=${mediaId}`
		);
		const projectedSticker = useStickersOverlayStore
			.getState()
			.overlayStickers.get(stickerId);
		if (projectedSticker && projectedSticker.mediaItemId !== mediaId) {
			throw new Error(
				`Projected sticker ${stickerId} resolved to the wrong media source`
			);
		}
		if (!projectedSticker) {
			useStickersOverlayStore.getState().addOverlaySticker(mediaId, {
				id: stickerId,
				position: { x: geometry.x, y: geometry.y },
				size: { width: geometry.width, height: geometry.height },
				...stickerVisuals,
			});
		}
		// Verify it was added
		const afterCount = useStickersOverlayStore
			.getState()
			.getStickersForExport().length;
		debugLog(
			`[ClaudeTimelineBridge] Overlay store now has ${afterCount} sticker(s)`
		);
	} catch (error) {
		timelineStore.removeElementFromTrack(trackId, addedElementId, false);
		throw error;
	}

	debugLog("[ClaudeTimelineBridge] Added sticker element:", stickerId);
	return addedElementId;
}

const DEFAULT_MARKDOWN_DURATION_SECONDS = 120;
const DEFAULT_MARKDOWN_CONTENT = "Markdown";

/** Add a Claude markdown element to the timeline store. */
export function addClaudeMarkdownElement({
	element,
	timelineStore,
}: {
	element: Partial<ClaudeElement>;
	timelineStore: TimelineStoreState;
}): string {
	// A named track is the lane; otherwise reuse the markdown track instead
	// of creating one per element.
	const namedTrack = resolveNamedTrack({
		tracks: timelineStore.tracks,
		trackId: element.trackId,
		elementType: "markdown",
	});
	const existingTrack = timelineStore.tracks.find((t) => t.type === "markdown");
	const trackId =
		namedTrack?.id ??
		existingTrack?.id ??
		timelineStore.addTrackByStackingPolicy("markdown");

	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_MARKDOWN_DURATION_SECONDS,
	});
	const rawMarkdown =
		typeof element.markdownContent === "string"
			? element.markdownContent
			: element.content;
	const markdownContent =
		typeof rawMarkdown === "string" && rawMarkdown.trim().length > 0
			? rawMarkdown
			: DEFAULT_MARKDOWN_CONTENT;

	const collision = (element as Record<string, unknown>).collision;
	assertCollisionPolicy(collision);
	// Clamp any existing element whose end time would overlap this one's
	// start, unless the request names a collision policy for the store.
	const track = timelineStore.tracks.find((t) => t.id === trackId);
	if (collision === undefined && track) {
		const endTime = startTime + duration;
		for (const existing of track.elements) {
			const existingEnd = existing.startTime + getEffectiveDuration(existing);
			if (existing.startTime < endTime && existingEnd > startTime) {
				const clampedDuration = startTime - existing.startTime;
				if (clampedDuration > 0) {
					timelineStore.updateElementDuration(
						trackId,
						existing.id,
						clampedDuration,
						false
					);
				}
			}
		}
	}

	// Subtitle-style: positioned at bottom center, compact height
	const addedElementId = addElementOrThrow({
		collision,
		timelineStore,
		trackId,
		elementType: "markdown",
		element: {
			...requestedElementId({ element }),
			type: "markdown",
			name: markdownContent.slice(0, 50),
			markdownContent,
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			theme: "transparent",
			fontSize: 24,
			fontFamily: "Inter",
			padding: 8,
			backgroundColor: element.backgroundColor ?? "rgba(0,0,0,0.6)",
			textColor: element.textColor ?? "#ffffff",
			scrollMode: "static",
			scrollSpeed: 50,
			x: 0,
			y: 480,
			width: 1600,
			height: 80,
			rotation: 0,
			opacity: 1,
		},
	});
	debugLog(
		"[ClaudeTimelineBridge] Added markdown element:",
		markdownContent.slice(0, 50)
	);
	return addedElementId;
}

const DEFAULT_CAPTION_DURATION_SECONDS = 5;

/** Add a Claude caption element to the timeline store. */
export function addClaudeCaptionElement({
	element,
	timelineStore,
}: {
	element: Partial<ClaudeElement>;
	timelineStore: TimelineStoreState;
}): string {
	console.log(
		"[CaptionDebug] addClaudeCaptionElement called, element:",
		JSON.stringify(element, null, 2)
	);

	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_CAPTION_DURATION_SECONDS,
	});

	// A named track is the lane; an unnamed caption gets one with room.
	const trackId =
		resolveNamedTrack({
			tracks: timelineStore.tracks,
			trackId: element.trackId,
			elementType: "captions",
		})?.id ??
		timelineStore.findOrCreateTrack("captions", {
			startTime,
			duration,
		});
	console.log("[CaptionDebug] Using captions track:", trackId);

	// Check both element.content and element.text (CLI may send either field)
	const captionText =
		typeof element.content === "string" && element.content.trim().length > 0
			? element.content
			: typeof (element as Record<string, unknown>).text === "string" &&
					((element as Record<string, unknown>).text as string).trim().length >
						0
				? ((element as Record<string, unknown>).text as string)
				: "Caption";

	console.log(
		"[CaptionDebug] Caption text:",
		captionText,
		"startTime:",
		startTime,
		"duration:",
		duration
	);

	// A bilingual caption's second-language line, drawn under the text.
	const secondaryText = secondaryCaptionText(
		element as Record<string, unknown>
	);
	const addedElementId = addElementOrThrow({
		collision: (element as Record<string, unknown>).collision,
		timelineStore,
		trackId,
		elementType: "caption",
		element: {
			...requestedElementId({ element }),
			type: "captions",
			name: captionText.slice(0, 50),
			text: captionText,
			...(secondaryText ? { secondaryText } : {}),
			language: typeof element.language === "string" ? element.language : "en",
			source: "manual",
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			// Text-element names (color, strokeWidth…) map to the caption's
			// own; the HTTP route reports what could not be used.
			style: normalizeCaptionStyleInput({
				element: element as Record<string, unknown>,
			}).style as SubtitleStyle | undefined,
		},
	});
	console.log(
		"[CaptionDebug] Caption element created successfully, id:",
		addedElementId
	);
	debugLog(
		"[ClaudeTimelineBridge] Added caption element:",
		captionText.slice(0, 50)
	);
	return addedElementId;
}

const DEFAULT_REMOTION_DURATION_SECONDS = 5;

/**
 * Bundle, load, and register a Remotion component from a .tsx file path.
 *
 * @param componentPath - Filesystem path to the source .tsx component to bundle
 * @param componentId - Identifier to assign to the registered component
 * @param componentName - Human-readable name for the registered component
 * @param durationInFrames - Duration of the component in frames (default: 150)
 * @param fps - Frames per second for the component (default: 30)
 * @param width - Width in pixels for the component (default: 1920)
 * @param height - Height in pixels for the component (default: 1080)
 * @returns The `componentId` if the component was bundled, loaded, and registered successfully, `null` otherwise.
 */
async function bundleAndRegisterComponent({
	componentPath,
	componentId,
	componentName,
	projectId,
	durationInFrames = 150,
	fps = 30,
	width = 1920,
	height = 1080,
}: {
	componentPath: string;
	componentId: string;
	componentName: string;
	projectId: string;
	durationInFrames?: number;
	fps?: number;
	width?: number;
	height?: number;
}): Promise<string | null> {
	try {
		const api = platform().remotionFolder;
		if (!api?.bundleFile) {
			debugWarn(
				"[ClaudeTimelineBridge] remotionFolder.bundleFile not available"
			);
			return null;
		}

		debugLog("[ClaudeTimelineBridge] Bundling component:", componentPath);
		const bundleResult = await api.bundleFile(componentPath, componentId);
		assertTimelineProjectActive({ projectId });

		if (!bundleResult.success || !bundleResult.code) {
			debugError("[ClaudeTimelineBridge] Bundle failed:", bundleResult.error);
			return null;
		}

		debugLog("[ClaudeTimelineBridge] Loading bundled component...");
		const { loadBundledComponent } = await import(
			"@/lib/remotion/dynamic-loader"
		);
		assertTimelineProjectActive({ projectId });
		const loadResult = await loadBundledComponent(
			bundleResult.code,
			componentId
		);
		assertTimelineProjectActive({ projectId });

		if (!loadResult.success || !loadResult.component) {
			debugError(
				"[ClaudeTimelineBridge] Dynamic load failed:",
				loadResult.error
			);
			return null;
		}

		debugLog("[ClaudeTimelineBridge] Registering component in store...");
		const { useRemotionStore } = await import("@/stores/ai/remotion-store");
		assertTimelineProjectActive({ projectId });
		useRemotionStore.getState().registerComponent({
			id: componentId,
			name: componentName,
			description: `Generated component: ${componentName}`,
			category: "custom",
			durationInFrames,
			fps,
			width,
			height,
			// Dynamically generated components don't export a Zod schema;
			// accept any props since the component handles its own defaults.
			schema: { safeParse: () => ({ success: true, data: {} }) } as never,
			defaultProps: {},
			component: loadResult.component,
			source: "imported",
			tags: ["claude-generated"],
		});

		debugLog("[ClaudeTimelineBridge] Component registered:", componentId);
		return componentId;
	} catch (error) {
		debugError("[ClaudeTimelineBridge] Bundle/register failed:", error);
		return null;
	}
}

/**
 * Imports a Remotion project folder, loads its compositions, and registers bundled components in the remotion store.
 *
 * @param folderPath - Filesystem path to the Remotion project root (folder containing Root.tsx and compositions)
 * @returns An array of registered component IDs; returns an empty array if the import or registration fails or no components were found
 */
async function importRemotionFolder({
	folderPath,
	projectId,
}: {
	folderPath: string;
	projectId: string;
}): Promise<string[]> {
	try {
		const api = platform().remotionFolder;
		if (!api?.import) {
			debugWarn("[ClaudeTimelineBridge] remotionFolder.import not available");
			return [];
		}

		debugLog("[ClaudeTimelineBridge] Importing folder:", folderPath);
		const importResult = await api.import(folderPath);
		assertTimelineProjectActive({ projectId });

		if (
			!importResult.success ||
			!importResult.bundle ||
			!importResult.scan?.compositions
		) {
			debugError(
				"[ClaudeTimelineBridge] Folder import failed:",
				importResult.error
			);
			return [];
		}

		const { loadComponentsFromFolder } = await import(
			"@/lib/remotion/component-loader"
		);
		assertTimelineProjectActive({ projectId });
		const loadResult = await loadComponentsFromFolder(
			folderPath,
			importResult.scan!.compositions as unknown as FolderCompositionInfo[],
			importResult.bundle!.results as unknown as FolderBundleResult[]
		);
		assertTimelineProjectActive({ projectId });

		if (!loadResult.success || loadResult.components.length === 0) {
			debugError(
				"[ClaudeTimelineBridge] Component loading failed:",
				loadResult.errors
			);
			return [];
		}

		const { useRemotionStore } = await import("@/stores/ai/remotion-store");
		assertTimelineProjectActive({ projectId });
		const store = useRemotionStore.getState();
		const registeredIds: string[] = [];

		for (const component of loadResult.components) {
			store.registerComponent(component);
			registeredIds.push(component.id);
			debugLog("[ClaudeTimelineBridge] Registered component:", component.id);
		}

		return registeredIds;
	} catch (error) {
		debugError("[ClaudeTimelineBridge] Folder import/register failed:", error);
		return [];
	}
}

/** Add a Claude remotion element to the timeline store. */
export async function addClaudeRemotionElement({
	element,
	projectId,
	timelineStore,
}: {
	element: Partial<ClaudeElement>;
	projectId: string;
	timelineStore: TimelineStoreState;
}): Promise<string> {
	assertTimelineProjectActive({ projectId });
	const componentName = element.sourceName || "Remotion";
	const collision = (element as Record<string, unknown>).collision;
	assertCollisionPolicy(collision);

	// Folder-based import: use the existing remotion-folder pipeline
	if (element.folderPath) {
		const registeredIds = await importRemotionFolder({
			folderPath: element.folderPath,
			projectId,
		});
		assertTimelineProjectActive({ projectId });

		if (registeredIds.length === 0) {
			throw new Error("No Remotion components were imported from the folder");
		}

		const startTime = getElementStartTime({ element });
		const duration = getElementDuration({
			element,
			fallbackDuration: DEFAULT_REMOTION_DURATION_SECONDS,
		});
		assertTimelineProjectActive({ projectId });
		const trackId =
			resolveNamedTrack({
				tracks: timelineStore.tracks,
				trackId: element.trackId,
				elementType: "remotion",
			})?.id ??
			timelineStore.findOrCreateTrack("remotion", {
				startTime,
				duration,
			});

		// Add a timeline element for each imported composition
		let offset = startTime;
		const createdElementIds: string[] = [];
		for (const [index, compId] of registeredIds.entries()) {
			try {
				createdElementIds.push(
					addElementOrThrow({
						collision,
						timelineStore,
						trackId,
						elementType: "remotion",
						element: {
							...(index === 0 ? requestedElementId({ element }) : {}),
							type: "remotion",
							name: compId,
							componentId: compId,
							props: element.props || {},
							renderMode: "live",
							startTime: offset,
							duration,
							trimStart: 0,
							trimEnd: 0,
							opacity: 1,
						},
					})
				);
			} catch (error) {
				for (const createdElementId of createdElementIds) {
					timelineStore.removeElementFromTrack(
						trackId,
						createdElementId,
						false
					);
				}
				throw error;
			}
			offset += duration;
		}

		debugLog(
			"[ClaudeTimelineBridge] Added",
			registeredIds.length,
			"remotion elements from folder"
		);
		return createdElementIds[0];
	}

	// Single-file fallback: bundle one .tsx file
	const componentId = element.sourceId || `remotion-${Date.now()}`;

	if (element.componentPath) {
		const fps = 30;
		const durationSec = element.duration || DEFAULT_REMOTION_DURATION_SECONDS;
		const registeredId = await bundleAndRegisterComponent({
			componentPath: element.componentPath,
			componentId,
			componentName,
			projectId,
			durationInFrames: Math.round(durationSec * fps),
			fps,
		});
		assertTimelineProjectActive({ projectId });

		if (!registeredId) {
			debugWarn(
				"[ClaudeTimelineBridge] Component registration failed, adding element without preview"
			);
		}
	}

	const startTime = getElementStartTime({ element });
	const duration = getElementDuration({
		element,
		fallbackDuration: DEFAULT_REMOTION_DURATION_SECONDS,
	});
	assertTimelineProjectActive({ projectId });
	const trackId =
		resolveNamedTrack({
			tracks: timelineStore.tracks,
			trackId: element.trackId,
			elementType: "remotion",
		})?.id ??
		timelineStore.findOrCreateTrack("remotion", {
			startTime,
			duration,
		});

	const addedElementId = addElementOrThrow({
		collision,
		timelineStore,
		trackId,
		elementType: "remotion",
		element: {
			...requestedElementId({ element }),
			type: "remotion",
			name: componentName,
			componentId,
			componentPath: element.componentPath,
			props: element.props || {},
			renderMode: "live",
			startTime,
			duration,
			trimStart: 0,
			trimEnd: 0,
			opacity: 1,
		},
	});
	debugLog("[ClaudeTimelineBridge] Added remotion element:", componentName);
	return addedElementId;
}

/**
 * Format internal tracks for Claude export
 */
/** A media item's name by id: the open project's media store unless given. */
export type MediaNameLookup = (mediaId: string) => string | undefined;

function liveMediaName(mediaId: string): string | undefined {
	return useMediaStore.getState().mediaItems.find((item) => item.id === mediaId)
		?.name;
}

export function formatTracksForExport({
	tracks,
	fps,
	mediaName = liveMediaName,
}: {
	tracks: TimelineTrack[];
	fps: number;
	mediaName?: MediaNameLookup;
}): ClaudeTrack[] {
	return tracks.map((track, index) => ({
		id: track.id,
		index,
		name: track.name || `Track ${index + 1}`,
		type: track.type,
		isMain: track.isMain,
		hidden: track.hidden,
		locked: track.locked,
		colorLabel: track.colorLabel,
		muted: track.muted,
		...(track.type === "audio" || track.type === "media"
			? { audio: normalizeTrackAudioSettings({ audio: track.audio }) }
			: {}),
		// In time order, as the timeline shows them: the store keeps them in
		// the order they were added (N20).
		elements: [...track.elements]
			.sort((left, right) => left.startTime - right.startTime)
			.map((element) =>
				formatElementForExport({ element, trackIndex: index, fps, mediaName })
			),
		transitions: track.transitions?.map((transition) => ({
			...transition,
			tuning: transition.tuning as Record<string, unknown> | undefined,
		})),
	}));
}

/**
 * Resolves an element's color grade for export snapshots: normalizes stored
 * color/adjustments and bakes any filter preset into a LUT cube (the main
 * process has no recipe knowledge, mirroring the video-properties export
 * path). Undefined when the element carries no grade at all.
 */
function resolveExportElementColorSettings({
	element,
}: {
	element: {
		color?: MediaColorSettings;
		adjustments?: MediaAdjustments;
	};
}): Record<string, unknown> | undefined {
	if (element.color === undefined && element.adjustments === undefined) {
		return undefined;
	}
	const settings = normalizeMediaColorSettings({ element });
	// Neutral grades stay out of the snapshot so untouched segments keep
	// byte-identical export pipelines (the basic eq stage always runs once a
	// grade is present).
	if (!hasMediaColorEdits({ settings })) return undefined;
	return resolveColorFilterSettings({ settings }) as unknown as Record<
		string,
		unknown
	>;
}

/**
 * Format a single element for export
 */
function formatElementForExport({
	element,
	trackIndex,
	fps,
	mediaName,
}: {
	element: TimelineElement;
	trackIndex: number;
	fps: number;
	mediaName: MediaNameLookup;
}): ClaudeElement {
	const sourceDuration = getEffectiveDuration(element);
	const timelineDuration = getTimelineElementDuration({ element, fps });
	const colorLabel = resolveTimelineColorLabel({ value: element.colorLabel });

	const baseElement: ClaudeElement = {
		id: element.id,
		trackIndex,
		startTime: element.startTime,
		endTime: element.startTime + timelineDuration,
		duration: sourceDuration,
		type: element.type === "markdown" ? "text" : element.type,
		hidden: element.hidden,
		...(colorLabel ? { colorLabel } : {}),
	};

	// Add type-specific fields
	switch (element.type) {
		case "media": {
			// Resolve the actual media file name for reliable export matching
			const sourceName =
				(element.mediaId ? mediaName(element.mediaId) : undefined) ||
				element.name;
			const rendererOnlyVisuals = rendererOnlyMediaVisuals({ element });
			return {
				...baseElement,
				name: element.name,
				sourceId: element.mediaId,
				sourceName,
				fitMode: element.fitMode,
				trimStart: element.trimStart,
				trimEnd: element.trimEnd,
				playbackRate: element.playbackRate,
				speedKeyframes: element.speedKeyframes,
				reverse: element.reverse,
				freezeFrameTime: element.freezeFrameTime,
				freezeFrameDuration: element.freezeFrameDuration,
				preservePitch: element.preservePitch,
				frameInterpolation: element.frameInterpolation,
				enhancements: element.enhancements,
				portraitAdjustments: element.portraitAdjustments,
				x: element.x,
				y: element.y,
				rotation: element.rotation,
				scaleX: element.scaleX,
				scaleY: element.scaleY,
				opacity: element.opacity,
				blendMode: element.blendMode,
				blendEnabled: element.blendEnabled,
				flipHorizontal: element.flipHorizontal,
				flipVertical: element.flipVertical,
				crop: element.crop,
				volume: element.volume,
				audioFadeIn: element.audioFadeIn,
				audioFadeOut: element.audioFadeOut,
				// The same shape update-element's `audio` takes, so a value read
				// here can be written back without converting.
				audio: normalizeMediaAudioSettings({ element }),
				keyframes: element.keyframes as ClaudeElement["keyframes"],
				colorSettings: resolveExportElementColorSettings({ element }),
				// The stored grade as written, so a patch can be read back.
				color: element.color as unknown as ClaudeElement["color"],
				adjustments: element.adjustments as Record<string, unknown> | undefined,
				// Raw ordered Filter Lab stack; identity + payload round-trips
				// verbatim so apply-side read-back can digest-compare it.
				filterStack: element.filterStack,
				// What the clip shows that has no field here; read-only.
				...(rendererOnlyVisuals.length > 0 ? { rendererOnlyVisuals } : {}),
				timelineDuration,
			};
		}
		case "text": {
			const textProperties = getClaudeTextProperties({
				element: element as unknown as Record<string, unknown>,
				fps,
			});
			return {
				...baseElement,
				content: element.content,
				...textProperties,
				style: textProperties as Record<string, unknown>,
			};
		}
		case "captions":
			return {
				...baseElement,
				content: element.text,
				...(element.secondaryText
					? { secondaryContent: element.secondaryText }
					: {}),
				language: element.language,
				// Native export reads the burn-in look from here; without it the
				// caption falls back to the white default style.
				style: element.style as Record<string, unknown> | undefined,
				emphasis: element.emphasis,
			};
		case "sticker":
			return {
				...baseElement,
				sourceId: element.stickerAssetId ?? element.stickerId,
				stickerAssetId: element.stickerAssetId,
				stickerId: element.stickerId,
				mediaId: element.mediaId,
				stickerRuntime: element.stickerRuntime,
				x: element.x,
				y: element.y,
				width: element.width,
				height: element.height,
				rotation: element.rotation,
				opacity: element.opacity,
				maintainAspectRatio: element.maintainAspectRatio,
				animationInType: element.animationInType,
				animationInDuration: element.animationInDuration,
				animationOutType: element.animationOutType,
				animationOutDuration: element.animationOutDuration,
				animationLoopType: element.animationLoopType,
				animationLoopIntensity: element.animationLoopIntensity,
				zIndex: element.zIndex,
			};
		case "adjustment":
			return {
				...baseElement,
				name: element.name,
				opacity: element.opacity,
				color: element.color as Record<string, unknown> | undefined,
				adjustments: element.adjustments as Record<string, unknown> | undefined,
				// The grade the export renders, resolved the same way as a clip's.
				colorSettings: resolveExportElementColorSettings({ element }),
				masks: element.masks as Record<string, unknown>[] | undefined,
			} as unknown as ClaudeElement;
		case "effect":
			return {
				...baseElement,
				targetElementId: element.targetElementId,
				effects: [element.effect.presetId ?? element.effect.effectType],
			};
		case "remotion":
			return {
				...baseElement,
				sourceId: element.componentId,
			};
		case "markdown":
			return {
				...baseElement,
				content: element.markdownContent,
			};
		default:
			return baseElement;
	}
}

/**
 * Apply imported Claude timeline to store (appends to existing timeline)
 */
export async function applyTimelineToStore(
	timeline: ClaudeTimeline
): Promise<void> {
	const totalElements = timeline.tracks.reduce(
		(sum, t) => sum + t.elements.length,
		0
	);
	debugLog("[ClaudeTimelineBridge] Applying timeline:", {
		name: timeline.name,
		duration: timeline.duration,
		tracks: timeline.tracks.length,
		totalElements,
	});

	const projectId = useProjectStore.getState().activeProject?.id;
	if (!projectId) {
		throw new Error("Cannot apply timeline without an active project");
	}
	assertTimelineProjectActive({ projectId });

	// Sync media from disk before resolving elements so newly-imported files are discoverable
	await syncProjectMediaIfNeeded({ projectId });
	assertTimelineProjectActive({ projectId });

	let added = 0;

	for (const track of timeline.tracks) {
		for (const element of track.elements) {
			try {
				assertTimelineProjectActive({ projectId });
				if (isClaudeMediaElementType({ type: element.type })) {
					await addClaudeMediaElement({
						element,
						timelineStore: useTimelineStore.getState(),
						projectId,
					});
					added++;
				} else if (element.type === "text") {
					addClaudeTextElement({
						element,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else if (element.type === "adjustment") {
					addClaudeAdjustmentElement({
						element,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else if (element.type === "markdown") {
					addClaudeMarkdownElement({
						element,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else if (element.type === "remotion") {
					await addClaudeRemotionElement({
						element,
						projectId,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else if (element.type === "sticker") {
					await addClaudeStickerElement({
						element,
						projectId,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else if (element.type === "captions") {
					addClaudeCaptionElement({
						element,
						timelineStore: useTimelineStore.getState(),
					});
					added++;
				} else {
					debugWarn(
						"[ClaudeTimelineBridge] Skipping unsupported element type:",
						element.type
					);
				}
			} catch (error) {
				assertTimelineProjectActive({ projectId });
				debugError(
					"[ClaudeTimelineBridge] Failed to add element during import:",
					element.id,
					error
				);
			}
		}
	}

	debugLog(
		`[ClaudeTimelineBridge] Timeline import complete: ${added}/${totalElements} elements added`
	);
}
