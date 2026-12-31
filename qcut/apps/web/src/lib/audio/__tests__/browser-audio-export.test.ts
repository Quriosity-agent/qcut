import { afterEach, describe, expect, it, vi } from "vitest";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { MediaElement, TimelineTrack } from "@/types/timeline";
import { DEFAULT_MEDIA_AUDIO_SETTINGS } from "../audio-properties";
import {
	buildBrowserAudioAutomation,
	DENOISE_LOWPASS_OFF_HZ,
	MAX_BROWSER_AUDIO_AUTOMATION_POINTS,
} from "../browser-audio-automation";
import { renderBrowserTimelineAudio } from "../browser-audio-export";
import { decodeBrowserAudioSource } from "../browser-audio-source-decoder";
vi.mock("../browser-audio-source-decoder", () => ({
	decodeBrowserAudioSource: vi.fn(),
}));
import { collectBrowserAudioExportClips } from "../browser-audio-export-clips";

function mediaElement({
	audio = DEFAULT_MEDIA_AUDIO_SETTINGS,
}: {
	audio?: MediaElement["audio"];
} = {}): MediaElement {
	return {
		id: "clip",
		type: "media",
		mediaId: "original",
		name: "Clip",
		startTime: 2,
		duration: 2,
		trimStart: 0,
		trimEnd: 0,
		audio,
	};
}

function mediaItem({
	id,
	type = "audio",
}: {
	id: string;
	type?: "audio" | "video";
}): MediaItem {
	return {
		id,
		name: `${id}.wav`,
		type,
		file: new File([new Uint8Array([0])], `${id}.wav`, {
			type: "audio/wav",
		}),
	};
}

function track({
	element,
	muted = false,
}: {
	element: MediaElement;
	muted?: boolean;
}): TimelineTrack {
	return {
		id: "audio-track",
		name: "Audio",
		type: "audio",
		muted,
		elements: [element],
	};
}

describe("browser audio export", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("resolves separated stems with their non-destructive gains", () => {
		const element = mediaElement({
			audio: {
				...DEFAULT_MEDIA_AUDIO_SETTINGS,
				volumeDb: 6,
				separation: {
					enabled: true,
					status: "ready",
					stemMediaIds: { vocals: "vocals", drums: "drums" },
					stemGains: { vocals: 0.5, drums: 0.25 },
				},
			},
		});
		const clips = collectBrowserAudioExportClips({
			tracks: [track({ element })],
			mediaItems: [
				mediaItem({ id: "original" }),
				mediaItem({ id: "vocals" }),
				mediaItem({ id: "drums" }),
			],
		});

		expect(clips.map((clip) => clip.mediaItem.id)).toEqual(["vocals", "drums"]);
		expect(clips[0].element.audio?.volumeDb).toBeCloseTo(-0.0206, 3);
		expect(clips[1].element.audio?.volumeDb).toBeCloseTo(-6.0412, 3);
		expect(element.mediaId).toBe("original");
	});

	it("omits muted tracks and hidden clips", () => {
		const element = mediaElement();
		expect(
			collectBrowserAudioExportClips({
				tracks: [track({ element, muted: true })],
				mediaItems: [mediaItem({ id: "original" })],
			})
		).toEqual([]);
		expect(
			collectBrowserAudioExportClips({
				tracks: [track({ element: { ...element, hidden: true } })],
				mediaItems: [mediaItem({ id: "original" })],
			})
		).toEqual([]);
	});

	it("skips permanently silent camera audio before reading its file", async () => {
		const muted = mediaElement({
			audio: { ...DEFAULT_MEDIA_AUDIO_SETTINGS, volumeDb: -60 },
		});
		const disabled = mediaElement({
			audio: { ...DEFAULT_MEDIA_AUDIO_SETTINGS, enabled: false },
		});
		const legacy = { ...mediaElement(), audio: undefined, volume: 0 };
		const video = mediaItem({ id: "original", type: "video" });
		const read = vi.spyOn(video.file, "arrayBuffer");
		const result = await renderBrowserTimelineAudio({
			tracks: [muted, disabled, legacy].map((element) => track({ element })),
			mediaItems: [video],
			totalDuration: 4,
			fps: 30,
		});
		expect(result).toBeNull();
		expect(read).not.toHaveBeenCalled();
	});

	it("keeps audio that starts at the silence floor but has volume automation", () => {
		const element = mediaElement({
			audio: {
				...DEFAULT_MEDIA_AUDIO_SETTINGS,
				volumeDb: -60,
				keyframes: {
					volumeDb: [
						{ id: "off", frame: 0, value: -60, easing: "linear" },
						{ id: "on", frame: 20, value: 0, easing: "linear" },
					],
				},
			},
		});
		const clips = collectBrowserAudioExportClips({
			tracks: [track({ element })],
			mediaItems: [mediaItem({ id: "original" })],
		});
		expect(clips).toHaveLength(1);
		expect(clips[0].element.audio?.keyframes?.volumeDb?.[1].value).toBe(0);
	});

	it("treats a video with no audio track as a silent timeline", async () => {
		vi.mocked(decodeBrowserAudioSource).mockResolvedValue(null);
		vi.stubGlobal("OfflineAudioContext", class {});
		const result = await renderBrowserTimelineAudio({
			tracks: [track({ element: mediaElement() })],
			mediaItems: [mediaItem({ id: "original", type: "video" })],
			totalDuration: 2,
			fps: 30,
		});
		expect(result).toBeNull();
		expect(decodeBrowserAudioSource).toHaveBeenCalledOnce();
	});

	it("turns dB, fades, balance, and effect keyframes into automation", () => {
		const element = mediaElement({
			audio: {
				...DEFAULT_MEDIA_AUDIO_SETTINGS,
				fadeIn: 1,
				panEnabled: true,
				equalizer: {
					...DEFAULT_MEDIA_AUDIO_SETTINGS.equalizer,
					enabled: true,
				},
				pitch: {
					...DEFAULT_MEDIA_AUDIO_SETTINGS.pitch,
					enabled: true,
					preserveFormants: true,
				},
				keyframes: {
					volumeDb: [
						{ id: "quiet", frame: 0, value: -6, easing: "linear" },
						{ id: "loud", frame: 60, value: 6, easing: "linear" },
					],
					pan: [
						{ id: "left", frame: 0, value: -100, easing: "linear" },
						{ id: "right", frame: 60, value: 100, easing: "linear" },
					],
					eqHighGainDb: [
						{ id: "flat", frame: 0, value: 0, easing: "linear" },
						{ id: "bright", frame: 60, value: 12, easing: "linear" },
					],
					pitchSemitones: [
						{ id: "pitch-a", frame: 0, value: 0, easing: "linear" },
						{ id: "pitch-b", frame: 60, value: 12, easing: "linear" },
					],
				},
			},
		});
		const points = buildBrowserAudioAutomation({
			element,
			duration: element.duration,
			fps: 30,
		});
		const start = points[0];
		const middle = points.find((point) => point.time === 1);
		const end = points.at(-1);

		expect(start.outputGain).toBe(0);
		expect(start.pan).toBe(-1);
		expect(middle?.outputGain).toBeCloseTo(1, 2);
		expect(middle?.pan).toBeCloseTo(0, 2);
		expect(middle?.eqHigh).toBeCloseTo(6, 2);
		expect(middle?.pitchSemitones).toBeCloseTo(6, 2);
		expect(middle?.formantStrength).toBe(1);
		expect(end?.outputGain).toBeCloseTo(1.9953, 3);
		expect(end?.pan).toBe(1);
	});

	it("divides Chromium's built-in makeup out of the clip compressor and limiter", () => {
		const toDb = (gain: number) => 20 * Math.log10(gain);
		const [neutral] = buildBrowserAudioAutomation({
			element: mediaElement(),
			duration: 2,
			fps: 30,
		});
		expect(neutral.compressorMakeup).toBeCloseTo(1, 6);
		expect(neutral.limiterMakeup).toBeCloseTo(1, 6);

		const [point] = buildBrowserAudioAutomation({
			element: mediaElement({
				audio: {
					...DEFAULT_MEDIA_AUDIO_SETTINGS,
					compressor: {
						...DEFAULT_MEDIA_AUDIO_SETTINGS.compressor,
						enabled: true,
						thresholdDb: -18,
						ratio: 3,
						makeupGainDb: 4,
					},
					limiter: {
						...DEFAULT_MEDIA_AUDIO_SETTINGS.limiter,
						enabled: true,
						ceilingDb: -1,
					},
				},
			}),
			duration: 2,
			fps: 30,
		});
		// Chromium adds 0.908 dB after this compressor and 0.570 dB after the limiter.
		expect(toDb(point.compressorMakeup)).toBeCloseTo(4 - 0.908, 2);
		expect(toDb(point.limiterMakeup)).toBeCloseTo(-0.57, 2);
	});

	it("uses the stronger cut for plosives and broadband noise, with neutral treble when denoise is off", () => {
		const sample = (amount: number, denoise = false) =>
			buildBrowserAudioAutomation({
				element: mediaElement({
					audio: {
						...DEFAULT_MEDIA_AUDIO_SETTINGS,
						repair: {
							...DEFAULT_MEDIA_AUDIO_SETTINGS.repair,
							dePlosive: { enabled: true, amount },
						},
						denoise: {
							...DEFAULT_MEDIA_AUDIO_SETTINGS.denoise,
							enabled: denoise,
							amount: 50,
						},
					},
				}),
				fps: 30,
				duration: 2,
			})[0];
		expect(sample(85)).toMatchObject({
			denoiseHighpass: 156,
			denoiseLowpass: DENOISE_LOWPASS_OFF_HZ,
		});
		expect(sample(0).denoiseHighpass).toBe(0);
		expect(sample(20, true).denoiseHighpass).toBe(80);
		expect(sample(85, true).denoiseHighpass).toBe(156);
	});
	it("parks the denoise cuts at identity until denoise is on", () => {
		const off = buildBrowserAudioAutomation({
			element: mediaElement(),
			duration: 2,
			fps: 30,
		})[0];
		expect(off.denoiseHighpass).toBe(0);
		expect(off.denoiseLowpass).toBe(DENOISE_LOWPASS_OFF_HZ);

		const on = buildBrowserAudioAutomation({
			element: mediaElement({
				audio: {
					...DEFAULT_MEDIA_AUDIO_SETTINGS,
					denoise: {
						...DEFAULT_MEDIA_AUDIO_SETTINGS.denoise,
						enabled: true,
						amount: 50,
					},
				},
			}),
			duration: 2,
			fps: 30,
		})[0];
		expect(on.denoiseHighpass).toBe(80);
		expect(on.denoiseLowpass).toBe(16_000);
	});

	it("samples clip speed curves for offline audio automation", () => {
		const element = {
			...mediaElement(),
			playbackRate: 1,
			speedKeyframes: [
				{ id: "slow", frame: 0, value: 0.5, easing: "linear" as const },
				{ id: "fast", frame: 60, value: 2, easing: "linear" as const },
			],
		};
		const points = buildBrowserAudioAutomation({
			element,
			duration: 2.5,
			fps: 30,
		});
		expect(points[0].playbackRate).toBeCloseTo(0.5, 1);
		expect(points.at(-1)?.playbackRate).toBeCloseTo(2, 1);
	});

	it("bounds automation for long clips without losing curve boundaries", () => {
		const duration = 60 * 60;
		const element = {
			...mediaElement(),
			duration,
			speedKeyframes: [
				{ id: "slow", frame: 0, value: 0.5, easing: "easeInOut" as const },
				{
					id: "fast",
					frame: duration * 30,
					value: 2,
					easing: "easeInOut" as const,
				},
			],
		};
		const points = buildBrowserAudioAutomation({
			element,
			duration,
			fps: 30,
		});

		expect(points.length).toBeLessThanOrEqual(
			MAX_BROWSER_AUDIO_AUTOMATION_POINTS
		);
		expect(points[0].time).toBe(0);
		expect(points.at(-1)?.time).toBe(duration);
	});
});
