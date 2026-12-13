import { describe, expect, it } from "vitest";
import {
	clipSettingsRendererReasons,
	isLinearKeyframeTrack,
} from "../types/clip-settings-export-policy.js";

/**
 * What a media clip shows that the native export would leave out of the
 * file makes the timeline a renderer export, by name.
 */

const keyframes = (...entries: Array<[number, number, string?]>) =>
	entries.map(([frame, value, easing = "linear"], index) => ({
		id: `k${index}`,
		frame,
		value,
		easing,
	}));

const clip = (settings: Record<string, unknown> = {}) => ({
	id: "clip",
	type: "media",
	startTime: 0,
	endTime: 3,
	...settings,
});

/** `element` alone on the main track: a joined clip. */
function joined(element: Record<string, unknown>) {
	return {
		fps: 30,
		tracks: [{ type: "media", elements: [clip(element)] }],
	};
}

/** `element` over a plain clip: an overlay. */
function overlay(element: Record<string, unknown>) {
	return {
		fps: 30,
		tracks: [
			{ type: "media", elements: [clip(element)] },
			{ type: "media", elements: [clip({ id: "base" })] },
		],
	};
}

const reason = (...settings: string[]) => [
	`clip settings the native export does not draw (${settings.join(", ")})`,
];

describe("isLinearKeyframeTrack", () => {
	it("takes two or more linear keyframes", () => {
		expect(isLinearKeyframeTrack(keyframes([0, 0], [30, 100]))).toBe(true);
	});

	it.each([
		["one keyframe", keyframes([0, 0])],
		["an eased keyframe", keyframes([0, 0], [30, 100, "easeOut"])],
		["an eased first keyframe", keyframes([0, 0, "easeIn"], [30, 100])],
		[
			"a keyframe without an easing",
			[{ frame: 0, value: 0 }, ...keyframes([30, 1])],
		],
		[
			"a value that is no number",
			[{ frame: 0, value: "0", easing: "linear" }, ...keyframes([30, 1])],
		],
		["no track", undefined],
	])("leaves %s", (_name, channel) => {
		expect(isLinearKeyframeTrack(channel)).toBe(false);
	});
});

describe("clipSettingsRendererReasons", () => {
	it("gives none for a clip the native export draws in full", () => {
		const drawn = {
			x: 100,
			y: -40,
			rotation: 15,
			scaleX: 1.5,
			scaleY: 1.5,
			opacity: 0.5,
			blendMode: "screen",
			fitMode: "contain",
			flipHorizontal: true,
			flipVertical: true,
			crop: { top: 0.1, right: 0, bottom: 0, left: 0.25 },
			playbackRate: 2,
			keyframes: {
				x: keyframes([0, 0], [60, 100]),
				opacity: keyframes([0, 1], [60, 0]),
			},
		};
		expect(clipSettingsRendererReasons({ timeline: joined(drawn) })).toEqual(
			[]
		);
		expect(clipSettingsRendererReasons({ timeline: overlay(drawn) })).toEqual(
			[]
		);
	});

	it("names what the snapshot has no field for", () => {
		expect(
			clipSettingsRendererReasons({
				timeline: joined({ rendererOnlyVisuals: ["perspective", "mask"] }),
			})
		).toEqual(reason("perspective", "mask"));
		expect(
			clipSettingsRendererReasons({
				timeline: overlay({ rendererOnlyVisuals: ["chroma key"] }),
			})
		).toEqual(reason("chroma key"));
	});

	it.each([
		["reverse", { reverse: true }],
		["freeze frame", { freezeFrameTime: 1, freezeFrameDuration: 2 }],
		["speed curve", { speedKeyframes: keyframes([0, 1], [60, 3]) }],
	])("names a %s, whose picture is cut as if it were not there", (name, settings) => {
		expect(clipSettingsRendererReasons({ timeline: joined(settings) })).toEqual(
			reason(name)
		);
		expect(
			clipSettingsRendererReasons({ timeline: overlay(settings) })
		).toEqual(reason(name));
	});

	it("names an eased track on a joined clip, where it would stay still", () => {
		for (const easing of ["easeIn", "easeOut", "easeInOut", "spring"]) {
			const settings = {
				keyframes: { x: keyframes([0, 0], [60, 100, easing]) },
			};
			expect(
				clipSettingsRendererReasons({ timeline: joined(settings) })
			).toEqual(reason("eased keyframes"));
			// An overlay is drawn with it, on the curves the renderer's FFmpeg
			// engine has too.
			expect(
				clipSettingsRendererReasons({ timeline: overlay(settings) })
			).toEqual([]);
		}
	});

	it("names a track the joined picture's reader does not take", () => {
		// The first keyframe's easing shapes nothing, but the reader takes
		// all-linear tracks only.
		expect(
			clipSettingsRendererReasons({
				timeline: joined({
					keyframes: { x: keyframes([0, 0, "easeIn"], [60, 100]) },
				}),
			})
		).toEqual(reason("position keyframes"));
	});

	it.each([
		["scale", { scaleX: keyframes([0, 1], [60, 2]) }],
		["scale", { scaleY: keyframes([0, 1], [60, 2]) }],
		["rotation", { rotation: keyframes([0, 0], [60, 90]) }],
		["crop", { cropTop: keyframes([0, 0], [60, 0.3]) }],
		["perspective", { topLeftX: keyframes([0, 0], [60, 0.3]) }],
		["perspective", { bottomRightY: keyframes([0, 1], [60, 0.7]) }],
	])("names %s keyframes on a joined clip only", (subject, track) => {
		expect(
			clipSettingsRendererReasons({ timeline: joined({ keyframes: track }) })
		).toEqual(reason(`${subject} keyframes`));
		expect(
			clipSettingsRendererReasons({ timeline: overlay({ keyframes: track }) })
		).toEqual([]);
	});

	it("names a lone keyframe on a joined clip unless it is the clip's static value", () => {
		expect(
			clipSettingsRendererReasons({
				timeline: joined({ x: 20, keyframes: { x: keyframes([0, 80]) } }),
			})
		).toEqual(reason("position keyframes"));
		expect(
			clipSettingsRendererReasons({
				timeline: joined({ keyframes: { opacity: keyframes([0, 0.4]) } }),
			})
		).toEqual(reason("opacity keyframes"));
		expect(
			clipSettingsRendererReasons({
				timeline: joined({ x: 80, keyframes: { x: keyframes([0, 80]) } }),
			})
		).toEqual([]);
		expect(
			clipSettingsRendererReasons({
				timeline: joined({ keyframes: { opacity: keyframes([0, 1]) } }),
			})
		).toEqual([]);
	});

	it("passes over opacity keyframes the blend section has switched off", () => {
		expect(
			clipSettingsRendererReasons({
				timeline: joined({
					blendEnabled: false,
					keyframes: { opacity: keyframes([0, 1], [60, 0, "easeOut"]) },
				}),
			})
		).toEqual([]);
	});

	it("names each setting once, whichever clips have it", () => {
		expect(
			clipSettingsRendererReasons({
				timeline: {
					fps: 30,
					tracks: [
						{
							type: "media",
							elements: [
								clip({ rendererOnlyVisuals: ["mask"], reverse: true }),
								clip({
									id: "next",
									startTime: 3,
									endTime: 6,
									rendererOnlyVisuals: ["in animation", "mask"],
								}),
							],
						},
					],
				},
			})
		).toEqual(reason("mask", "reverse", "in animation"));
	});

	it("passes over hidden clips, hidden tracks and clips on sound tracks", () => {
		const settings = { rendererOnlyVisuals: ["mask"], reverse: true };
		expect(
			clipSettingsRendererReasons({
				timeline: {
					fps: 30,
					tracks: [
						{ type: "media", elements: [clip({ ...settings, hidden: true })] },
						{ type: "media", hidden: true, elements: [clip(settings)] },
						{ type: "audio", elements: [clip(settings)] },
					],
				},
			})
		).toEqual([]);
	});

	it("does not take a clip on a sound track for the clip under an overlay", () => {
		// With only sound under it the clip is joined, and its scale keyframes
		// are not animated.
		expect(
			clipSettingsRendererReasons({
				timeline: {
					fps: 30,
					tracks: [
						{
							type: "media",
							elements: [
								clip({ keyframes: { scaleX: keyframes([0, 1], [60, 2]) } }),
							],
						},
						{ type: "audio", elements: [clip({ id: "sound" })] },
					],
				},
			})
		).toEqual(reason("scale keyframes"));
	});

	it("names effect layers, which the native export has no pass for", () => {
		const effect = { id: "fx", type: "effect", startTime: 0, endTime: 3 };
		expect(
			clipSettingsRendererReasons({
				timeline: {
					fps: 30,
					tracks: [
						{ type: "effect", elements: [effect] },
						{ type: "media", elements: [clip({ reverse: true })] },
					],
				},
			})
		).toEqual([...reason("reverse"), "effect layers"]);
		expect(
			clipSettingsRendererReasons({
				timeline: {
					fps: 30,
					tracks: [
						{ type: "effect", elements: [{ ...effect, hidden: true }] },
						{ type: "effect", hidden: true, elements: [effect] },
					],
				},
			})
		).toEqual([]);
	});
});
