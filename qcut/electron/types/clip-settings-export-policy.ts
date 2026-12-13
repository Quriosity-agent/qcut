/**
 * Export policy for what a media clip shows that the native export has no
 * way to draw, and for effect layers, which it has no pass for.
 *
 * The native export draws a clip from the timeline snapshot: its place,
 * size, turn, opacity, fit, crop, flips, grade, enhancements, constant
 * speed, its blend mode over a clip below, and the keyframes listed here.
 * Whatever else the preview shows of the clip used to be left out of the
 * file without a word. A timeline with any of it is a renderer export
 * instead: the editor exports it the way it does an export started in its
 * window, with the engine it picks itself (see `rendererExportRequiresMuxer`
 * for why none is pinned).
 *
 * - `rendererOnlyVisuals`: what the snapshot has no field for (perspective,
 *   mask, custom cutout, chroma key, the in, out and combo animations). The
 *   editor names them, see
 *   apps/web/src/lib/claude-bridge/renderer-only-visuals.ts.
 * - Reverse, a freeze frame and a speed curve: they are in the snapshot,
 *   and the picture is cut as if they were not.
 * - On a joined clip (one with no clip under it), every keyframe track the
 *   joined picture does not animate. It animates x, y and opacity along
 *   straight lines; an eased track stayed still.
 *
 * An overlay is drawn with all of its tracks, eased ones on the curves of
 * electron/ffmpeg/keyframe-expression.ts. Those are not the preview's (up to
 * 7% of the move apart for the three eases, and the spring never
 * overshoots), but they are the renderer's FFmpeg engine's too, so sending
 * an overlay there would change nothing: `--engine muxer` is the engine
 * that draws the preview's curves.
 *
 * @module electron/types/clip-settings-export-policy
 */

import { findOverlayClips } from "./media-overlay-export-policy.js";

/** One keyframe of a track the joined picture animates. */
export interface LinearKeyframe {
	frame: number;
	value: number;
	easing: "linear";
}

/**
 * Whether the joined picture animates `channel`: two or more keyframes, all
 * of them linear. The export's reader and this policy share the test, so a
 * track the one leaves static is a track the other sends to the renderer.
 */
export function isLinearKeyframeTrack(
	channel: unknown
): channel is LinearKeyframe[] {
	return (
		Array.isArray(channel) &&
		channel.length >= 2 &&
		channel.every(
			(entry) =>
				typeof entry === "object" &&
				entry !== null &&
				typeof (entry as { frame?: unknown }).frame === "number" &&
				typeof (entry as { value?: unknown }).value === "number" &&
				(entry as { easing?: unknown }).easing === "linear"
		)
	);
}

const MEDIA_CLIP_TYPES: ReadonlySet<string> = new Set([
	"media",
	"video",
	"image",
]);

/** The easings a keyframe can have besides linear. */
const EASINGS: ReadonlySet<string> = new Set([
	"easeIn",
	"easeOut",
	"easeInOut",
	"spring",
]);

/** The tracks the joined picture animates, and the static value each replaces. */
const JOINED_TRACK_DEFAULTS: Readonly<Record<string, number>> = {
	x: 0,
	y: 0,
	opacity: 1,
};

/** What a keyframe track moves, as a reason names it. */
function trackSubject({ property }: { property: string }): string {
	if (property === "x" || property === "y") return "position";
	if (property === "scaleX" || property === "scaleY") return "scale";
	if (property.startsWith("crop")) return "crop";
	if (/^(top|bottom)(Left|Right)[XY]$/.test(property)) return "perspective";
	return property;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The keyframe tracks of a joined clip that the joined picture leaves still:
 * every track but an all-linear x, y or opacity one. An overlay has none.
 */
function undrawnKeyframes({
	element,
	joined,
}: {
	element: Record<string, unknown>;
	joined: boolean;
}): string[] {
	if (!joined || !isRecord(element.keyframes)) return [];
	const names: string[] = [];
	for (const [property, channel] of Object.entries(element.keyframes)) {
		if (!Array.isArray(channel) || channel.length === 0) continue;
		// The preview sets these aside with the blend section switched off.
		if (property === "opacity" && element.blendEnabled === false) continue;
		const fallback = JOINED_TRACK_DEFAULTS[property];
		if (fallback !== undefined && isLinearKeyframeTrack(channel)) continue;
		const keyframes = channel
			.filter(isRecord)
			.sort((left, right) => Number(left.frame) - Number(right.frame));
		const staticValue =
			typeof element[property] === "number" ? element[property] : fallback;
		// One keyframe is a constant: the same picture when it is the clip's
		// static value, which the joined picture draws.
		if (
			fallback !== undefined &&
			keyframes.length === 1 &&
			keyframes[0].value === staticValue
		) {
			continue;
		}
		// A keyframe's easing shapes the way to it, so the first one's is unused.
		const eased = keyframes
			.slice(1)
			.some(({ easing }) => typeof easing === "string" && EASINGS.has(easing));
		names.push(
			eased ? "eased keyframes" : `${trackSubject({ property })} keyframes`
		);
	}
	return names;
}

/** What `element` shows that the native export would leave out. */
function undrawnClipSettings({
	element,
	joined,
}: {
	element: Record<string, unknown>;
	joined: boolean;
}): string[] {
	const names: string[] = [];
	if (Array.isArray(element.rendererOnlyVisuals)) {
		for (const name of element.rendererOnlyVisuals) {
			if (typeof name === "string" && name !== "") names.push(name);
		}
	}
	if (element.reverse === true) names.push("reverse");
	if (
		typeof element.freezeFrameDuration === "number" &&
		element.freezeFrameDuration > 0
	) {
		names.push("freeze frame");
	}
	if (
		Array.isArray(element.speedKeyframes) &&
		element.speedKeyframes.length > 0
	) {
		names.push("speed curve");
	}
	names.push(...undrawnKeyframes({ element, joined }));
	return names;
}

interface ClipSettingsTimeline {
	fps?: number;
	tracks: Array<{
		type?: string;
		hidden?: boolean;
		elements: Array<{
			type?: string;
			hidden?: boolean;
			startTime: number;
			endTime: number;
		}>;
	}>;
}

/**
 * Why the native export cannot draw this timeline's clips as the preview
 * does, each reason naming what it would leave out; empty when it can.
 */
export function clipSettingsRendererReasons({
	timeline,
}: {
	timeline: ClipSettingsTimeline;
}): string[] {
	const clips: Array<{
		trackOrder: number;
		startTime: number;
		endTime: number;
		element: Record<string, unknown>;
	}> = [];
	let hasEffectLayer = false;
	for (const [trackOrder, track] of timeline.tracks.entries()) {
		if (track.hidden) continue;
		for (const element of track.elements) {
			if (element.hidden) continue;
			if (element.type === "effect") hasEffectLayer = true;
			// A clip on a sound track has no picture to leave anything out of.
			if (track.type === "audio" || !MEDIA_CLIP_TYPES.has(element.type ?? "")) {
				continue;
			}
			clips.push({
				trackOrder,
				startTime: element.startTime,
				endTime: element.endTime,
				element: element as unknown as Record<string, unknown>,
			});
		}
	}
	const overlays = findOverlayClips({ clips, fps: timeline.fps ?? 30 });
	const settings = new Set<string>();
	for (const clip of clips) {
		for (const name of undrawnClipSettings({
			element: clip.element,
			joined: !overlays.has(clip),
		})) {
			settings.add(name);
		}
	}
	return [
		...(settings.size > 0
			? [
					`clip settings the native export does not draw (${[...settings].join(", ")})`,
				]
			: []),
		...(hasEffectLayer ? ["effect layers"] : []),
	];
}
