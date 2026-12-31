/**
 * Read-back verification for `editor timeline apply`: after the manifest is
 * applied, the timeline is read again and every requested track, element and
 * transition field is compared with what the editor now holds.
 *
 * @module electron/native-pipeline/editor/editor-timeline-apply-verify
 */
import { MEDIA_CROP_SIDES } from "../../types/media-crop.js";
import {
	aliasFor,
	collectTransitions,
	isRecord,
	MEDIA_FAMILY_TYPES,
	mapReference,
	stringValue,
	valuesMatch,
	type JsonRecord,
	type ManifestElement,
	type TimelineManifest,
	type TimelineSnapshot,
} from "./editor-timeline-manifest.js";

const TEXT_VERIFY_KEYS = [
	"content",
	"text",
	"language",
	"fontSize",
	"fontFamily",
	"fontAsset",
	"jianyingTextStyle",
	"textTemplateId",
	"stylePresetId",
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
	"textAnimationPreset",
	"keyframes",
	"blendMode",
	"trackingTargetId",
	"trackingOffsetX",
	"trackingOffsetY",
	"trackingRotation",
] as const;

const MEDIA_VERIFY_KEYS = [
	"audio",
	"volume",
	"audioFadeIn",
	"audioFadeOut",
	"fitMode",
	"x",
	"y",
	"rotation",
	"scaleX",
	"scaleY",
	"opacity",
	"blendMode",
	"blendEnabled",
	"flipHorizontal",
	"flipVertical",
	"crop",
	"keyframes",
	"playbackRate",
	"speedKeyframes",
	"reverse",
	"freezeFrameTime",
	"freezeFrameDuration",
	"preservePitch",
	"frameInterpolation",
	"timelineDuration",
	"filterStack",
	// The grade, both representations: `color` subset-compares (the editor
	// stores a normalized full grade), while `adjustments` read back as the
	// mirror of the effective `color.basic` — a manifest whose two sides
	// disagree fails here instead of silently losing one of them (Q4,
	// 问题记录_片中文字_QCut1702).
	"color",
	"adjustments",
] as const;

export function timelineVerificationKeys({
	elementType,
}: {
	elementType: unknown;
}): readonly string[] {
	const common = [
		"startTime",
		"endTime",
		"duration",
		"trimStart",
		"trimEnd",
		"colorLabel",
	];
	if (elementType === "text" || elementType === "captions")
		return [...common, ...TEXT_VERIFY_KEYS];
	if (typeof elementType === "string" && MEDIA_FAMILY_TYPES.has(elementType))
		return [...common, ...MEDIA_VERIFY_KEYS];
	if (elementType === "sticker") return [...common, ...STICKER_VERIFY_KEYS];
	if (elementType === "adjustment")
		return [...common, ...ADJUSTMENT_VERIFY_KEYS];
	if (elementType === "markdown") return [...common, "content"];
	return common;
}

const STICKER_VERIFY_KEYS = [
	"stickerId",
	"stickerAssetId",
	"mediaId",
	"stickerRuntime",
	"x",
	"y",
	"width",
	"height",
	"rotation",
	"opacity",
	"maintainAspectRatio",
	"animationInType",
	"animationInDuration",
	"animationOutType",
	"animationOutDuration",
	"animationLoopType",
	"animationLoopIntensity",
] as const;

/** An adjustment layer's grade verifies like a clip's. */
const ADJUSTMENT_VERIFY_KEYS = ["color", "adjustments", "opacity"] as const;

const TRANSITION_VERIFY_KEYS = [
	"type",
	"presetId",
	"duration",
	"direction",
	"easing",
	"engine",
	"packageHash",
	"tuning",
	"maskShape",
] as const;

function expectedManifestTrims({ expected }: { expected: ManifestElement }): {
	trimStart: number;
	trimEnd: number;
} {
	return {
		trimStart: typeof expected.trimStart === "number" ? expected.trimStart : 0,
		trimEnd: typeof expected.trimEnd === "number" ? expected.trimEnd : 0,
	};
}

/**
 * The source span after the trims the editor reports as `duration`. Beside
 * `timelineDuration` the manifest wrote it so (timeline export's shape);
 * otherwise its `duration` is the span before the trims.
 */
function expectedSpanAfterTrims({
	expected,
}: {
	expected: ManifestElement;
}): number | undefined {
	if (typeof expected.duration !== "number") return;
	if (typeof expected.timelineDuration === "number") return expected.duration;
	const { trimStart, trimEnd } = expectedManifestTrims({ expected });
	return Math.max(0, expected.duration - trimStart - trimEnd);
}

/**
 * How long the clip must last on the timeline: the manifest's own
 * `timelineDuration` or `endTime − startTime`, else the span after the trims
 * ÷ speed, plus a freeze frame's hold. Speed keyframes reshape the span in
 * ways this formula cannot express, so such a clip is checked only against a
 * length the manifest gave.
 */
function expectedTimelineSpan({
	expected,
}: {
	expected: ManifestElement;
}): number | undefined {
	if (typeof expected.timelineDuration === "number") {
		return expected.timelineDuration;
	}
	if (
		typeof expected.duration !== "number" &&
		typeof expected.endTime === "number" &&
		typeof expected.startTime === "number"
	) {
		return expected.endTime - expected.startTime;
	}
	const afterTrims = expectedSpanAfterTrims({ expected });
	if (
		afterTrims === undefined ||
		(Array.isArray(expected.speedKeyframes) &&
			expected.speedKeyframes.length > 0)
	) {
		return;
	}
	const playbackRate =
		typeof expected.playbackRate === "number" &&
		Number.isFinite(expected.playbackRate) &&
		expected.playbackRate > 0
			? expected.playbackRate
			: 1;
	const freeze =
		typeof expected.freezeFrameDuration === "number"
			? Math.max(0, expected.freezeFrameDuration)
			: 0;
	return afterTrims / playbackRate + freeze;
}

/**
 * A crop with every side given. A side a manifest leaves out is not cut, so
 * it is 0 on both sides of the comparison: a clip still cut there did not
 * take the manifest's crop.
 */
function cropSides({ crop }: { crop: unknown }): Record<string, number> {
	const sides = isRecord(crop) ? crop : {};
	return Object.fromEntries(
		MEDIA_CROP_SIDES.map((side) => {
			const value = sides[side];
			return [side, typeof value === "number" ? value : 0];
		})
	);
}

function expectedReadBackValue({
	expected,
	key,
}: {
	expected: ManifestElement;
	key: string;
}): unknown {
	const value = expected[key];
	if (key === "textAnimationPreset" && isRecord(value)) {
		return stringValue(value, "presetId");
	}
	if (!MEDIA_FAMILY_TYPES.has(expected.type ?? "")) return value;
	if (key === "crop" && value !== undefined) return cropSides({ crop: value });
	// The timeline reports where a clip shows: its source span after the
	// trims (`duration`), how long that lasts on the timeline
	// (`timelineDuration`) and where it ends (`endTime`). The end is checked
	// even when the manifest gave none, so a clip placed at another length
	// than the manifest asked for fails here rather than in an export.
	if (key === "duration") return expectedSpanAfterTrims({ expected });
	if (key === "timelineDuration") return expectedTimelineSpan({ expected });
	if (key === "endTime" && value === undefined) {
		const span = expectedTimelineSpan({ expected });
		return span !== undefined && typeof expected.startTime === "number"
			? expected.startTime + span
			: undefined;
	}
	return value;
}

function actualReadBackValue({
	actual,
	expected,
	key,
}: {
	actual: JsonRecord;
	expected: ManifestElement;
	key: string;
}): unknown {
	if (key === "textAnimationPreset") {
		const request = expected.textAnimationPreset;
		if (!isRecord(request)) return;
		const phase = stringValue(request, "phase");
		if (!phase) return;
		const animations = actual.textAnimations;
		if (!isRecord(animations)) return;
		const phaseState = animations[phase];
		if (!isRecord(phaseState)) {
			return stringValue(request, "presetId") === "none" ? "none" : undefined;
		}
		const sourcePreset = phaseState.sourcePreset;
		return isRecord(sourcePreset) ? stringValue(sourcePreset, "id") : undefined;
	}
	if (key === "crop") return cropSides({ crop: actual.crop });
	if (key === "text" && actual.text === undefined) return actual.content;
	if (Object.hasOwn(actual, key)) return actual[key];
	return (actual.style as JsonRecord | undefined)?.[key];
}

export function verifyManifest({
	timeline,
	manifest,
	trackIds,
	elementIds,
	expectedElements,
	transitionIds,
	positional = true,
}: {
	timeline: TimelineSnapshot;
	manifest: TimelineManifest;
	trackIds: Map<string, string>;
	elementIds: Map<string, string>;
	expectedElements: Map<string, ManifestElement>;
	transitionIds: string[];
	/** Array order set the track order (a whole-timeline manifest). */
	positional?: boolean;
}): string[] {
	const issues: string[] = [];
	for (const [arrayIndex, track] of (manifest.tracks ?? []).entries()) {
		const alias = aliasFor(track, `track-${arrayIndex}`);
		const id = trackIds.get(alias);
		const actualIndex = timeline.tracks.findIndex(
			(candidate) => candidate.id === id
		);
		if (actualIndex < 0) {
			issues.push(`track '${alias}' is missing`);
			continue;
		}
		const expectedIndex = positional
			? arrayIndex
			: typeof track.index === "number"
				? track.index
				: undefined;
		if (expectedIndex !== undefined && actualIndex !== expectedIndex) {
			issues.push(
				`track '${alias}' expected index ${expectedIndex}, got ${actualIndex}`
			);
		}
		const actual = timeline.tracks[actualIndex];
		if (actual.type !== track.type) {
			issues.push(`track '${alias}' type mismatch`);
		}
		if (track.name !== undefined && actual.name !== track.name) {
			issues.push(`track '${alias}' name mismatch`);
		}
		// Only a whole-timeline manifest places its main track; a merge keeps
		// the project's own.
		if (positional && track.isMain === true && actual.isMain !== true) {
			const main = timeline.tracks.find((candidate) => candidate.isMain);
			issues.push(
				`track '${alias}' is marked isMain, but the main track is ${main ? `'${main.name}'` : "another one"}`
			);
		}
		if (
			track.colorLabel !== undefined &&
			(actual.colorLabel ?? null) !== (track.colorLabel || null)
		) {
			issues.push(`track '${alias}' colorLabel did not match`);
		}
		for (const key of ["muted", "hidden", "locked"] as const) {
			if (
				typeof track[key] === "boolean" &&
				(actual[key] === true) !== track[key]
			) {
				issues.push(`track '${alias}' ${key} did not match`);
			}
		}
	}

	const actualElements = new Map(
		timeline.tracks.flatMap((track) =>
			track.elements.map((element) => [element.id, element])
		)
	);
	for (const [alias, expected] of expectedElements) {
		const id = elementIds.get(alias);
		const actual = id ? actualElements.get(id) : undefined;
		if (!actual) {
			issues.push(`element '${alias}' is missing`);
			continue;
		}
		const elementType = expected.type ?? actual.type;
		const verificationKeys = timelineVerificationKeys({ elementType });
		for (const key of verificationKeys) {
			const expectedValue = expectedReadBackValue({ expected, key });
			if (expectedValue === undefined) continue;
			const actualValue = actualReadBackValue({
				actual,
				expected,
				key,
			});
			if (!valuesMatch(expectedValue, actualValue)) {
				issues.push(`element '${alias}' field '${key}' did not match`);
			}
		}
	}

	const actualTransitions = new Map(
		timeline.tracks.flatMap((track) =>
			(track.transitions ?? []).flatMap((transition) =>
				transition.id
					? [[transition.id, { trackId: track.id, transition }]]
					: []
			)
		)
	);
	const expectedTransitions = collectTransitions(manifest);
	for (const [index, transitionId] of transitionIds.entries()) {
		const expected = expectedTransitions[index];
		const actual = actualTransitions.get(transitionId);
		if (!(expected && actual)) {
			issues.push(`transition '${transitionId}' is missing`);
			continue;
		}
		const expectedTrackId = mapReference(
			trackIds,
			expected.track ?? expected.trackId
		);
		const expectedFromId = mapReference(
			elementIds,
			expected.from ?? expected.fromElementId
		);
		const expectedToId = mapReference(
			elementIds,
			expected.to ?? expected.toElementId
		);
		if (expectedTrackId && actual.trackId !== expectedTrackId) {
			issues.push(`transition '${transitionId}' track did not match`);
		}
		if (expectedFromId && actual.transition.fromElementId !== expectedFromId) {
			issues.push(`transition '${transitionId}' from element did not match`);
		}
		if (expectedToId && actual.transition.toElementId !== expectedToId) {
			issues.push(`transition '${transitionId}' to element did not match`);
		}
		for (const key of TRANSITION_VERIFY_KEYS) {
			const expectedValue =
				key === "presetId"
					? (expected.presetId ?? expected.type)
					: expected[key];
			if (expectedValue === undefined) continue;
			if (!valuesMatch(expectedValue, actual.transition[key])) {
				issues.push(
					`transition '${transitionId}' field '${key}' did not match`
				);
			}
		}
	}
	return issues;
}

/** Apply one declarative timeline manifest with rollback and read-back verification. */
