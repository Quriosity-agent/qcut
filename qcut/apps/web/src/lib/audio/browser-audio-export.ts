import type { FormantCorrectionNode } from "@soundtouchjs/formant-correction-worklet";
import formantProcessorUrl from "@soundtouchjs/formant-correction-worklet/processor?url";
import type { MediaItem } from "@/stores/media/media-store-types";
import type {
	MediaElement,
	ProjectAudioMixSettings,
	TimelineTrack,
} from "@/types/timeline";
import {
	clampPlaybackRate,
	getMediaSourceDuration,
	getMediaTimelineDuration,
} from "@/lib/video/video-timing";
import { calculateAudioPreviewState } from "./audio-preview-state";
import {
	buildBrowserAudioAutomation,
	type BrowserAudioAutomationPoint,
} from "./browser-audio-automation";
import {
	collectBrowserAudioExportClips,
	decodeBrowserAudioExportClips,
	type DecodedBrowserAudioExportClip,
} from "./browser-audio-export-clips";
import { reverseAudioBuffer } from "./audio-buffer-transform";
import { MIX_STRIP_DYNAMICS_STAGES } from "./audio-mix-strip";
import { FLAT_CUTOFF_Q_DB } from "./audio-properties";
import {
	COMPRESSOR_KNEE_DB,
	LIMITER_KNEE_DB,
	LIMITER_RATIO,
} from "./dynamics-compressor-makeup";
import {
	type AudioMixRouting,
	resolveAudioMixRouting,
} from "./audio-mix-routing";
import {
	buildExportAudioMix,
	connectSourceTrackStrip,
	type DuckingSourceLevels,
	duckingSourceTrackIds,
	exportAudioMixStages,
	measureDuckingLevels,
	resolveExportAudioMix,
} from "./browser-audio-mix-export";
import type { RenderCache } from "@/lib/export/export-reuse-cache";
import { exportProfiler } from "@/lib/export/export-profiler";

/**
 * Chromium's DynamicsCompressorNode delays its input by a fixed 6 ms
 * lookahead whatever its settings (288 frames at 48 kHz, measured). Every
 * clip passes through two of them, the compressor and the limiter in
 * `scheduleClip`, and the project mix adds more (browser-audio-mix-export.ts),
 * so the mix renders that much longer and drops the leading frames, which
 * puts each sound back on its timeline position.
 */
const DYNAMICS_LOOKAHEAD_SECONDS = 0.006;
const CLIP_DYNAMICS_STAGES = 2;

function lookaheadFrames(sampleRate: number): number {
	return Math.round(DYNAMICS_LOOKAHEAD_SECONDS * sampleRate);
}

/** Copies `length` frames that start `frames` into `buffer`. */
function dropLeadingFrames({
	context,
	buffer,
	frames,
	length,
}: {
	context?: OfflineAudioContext;
	buffer: AudioBuffer;
	frames: number;
	length: number;
}): AudioBuffer {
	const aligned =
		context?.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate) ??
		new AudioBuffer({
			length,
			numberOfChannels: buffer.numberOfChannels,
			sampleRate: buffer.sampleRate,
		});
	for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
		aligned.copyToChannel(
			buffer.getChannelData(channel).subarray(frames, frames + length),
			channel
		);
	}
	return aligned;
}

function scheduleParameter({
	parameter,
	points,
	startTime,
	value,
}: {
	parameter: AudioParam;
	points: BrowserAudioAutomationPoint[];
	startTime: number;
	value: (point: BrowserAudioAutomationPoint) => number;
}) {
	const first = points[0];
	if (!first) return;
	parameter.setValueAtTime(value(first), startTime + first.time);
	for (const point of points.slice(1)) {
		parameter.linearRampToValueAtTime(value(point), startTime + point.time);
	}
}

/**
 * Builds the reverb impulse response.
 *
 * The generator is seeded with a fixed constant and reset on every call, so
 * two calls with the same room size and damping produce byte-identical
 * samples. `cache` therefore only avoids rebuilding a buffer that would have
 * been identical anyway; it never changes the rendered audio. The cache is
 * created per export so it cannot outlive the context whose sample rate
 * determined the buffer length.
 */
export function createImpulse({
	context,
	roomSize,
	damping,
	cache,
}: {
	context: OfflineAudioContext;
	roomSize: number;
	damping: number;
	cache?: Map<string, AudioBuffer>;
}): AudioBuffer {
	const cacheKey = `${roomSize}|${damping}`;
	const cached = cache?.get(cacheKey);
	if (cached) return cached;
	const duration = 0.25 + (roomSize / 100) * 2.75;
	const length = Math.max(1, Math.round(context.sampleRate * duration));
	const impulse = context.createBuffer(2, length, context.sampleRate);
	const decay = 1.5 + (damping / 100) * 5;
	let seed = 0x51f15e;
	for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
		const samples = impulse.getChannelData(channel);
		for (let index = 0; index < samples.length; index += 1) {
			seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
			const noise = (seed / 0xffff_ffff) * 2 - 1;
			const envelope = (1 - index / samples.length) ** decay;
			samples[index] = noise * envelope;
		}
	}
	cache?.set(cacheKey, impulse);
	return impulse;
}

function clipNeedsPitch({ element }: { element: MediaElement }): boolean {
	const settings = element.audio;
	const needsSpeedCorrection =
		(element.preservePitch ?? true) &&
		(clampPlaybackRate(element.playbackRate) !== 1 ||
			(element.speedKeyframes?.length ?? 0) > 0);
	return Boolean(
		needsSpeedCorrection ||
			(settings?.pitch.enabled &&
				(Math.abs(settings.pitch.semitones) >= 0.01 ||
					(settings.keyframes?.pitchSemitones?.length ?? 0) > 0))
	);
}

async function scheduleClip({
	context,
	clip,
	destination,
	fps,
	pitchNodeConstructor,
	impulseCache,
}: {
	context: OfflineAudioContext;
	clip: DecodedBrowserAudioExportClip;
	destination: AudioNode;
	fps: number;
	pitchNodeConstructor?: typeof FormantCorrectionNode;
	impulseCache?: Map<string, AudioBuffer>;
}) {
	const { element, buffer } = clip;
	const startTime = Math.max(0, element.startTime);
	// A partial mix (e.g. a player spectrum) must not move the clip's fade-out.
	const duration = getMediaTimelineDuration(element, fps);
	const scheduledDuration = Math.min(
		duration,
		context.length / context.sampleRate - startTime
	);
	if (scheduledDuration <= 0) return;

	// Both are pure functions of the element, so they can be resolved before
	// the graph exists — which is what lets a fully disabled reverb skip its
	// nodes entirely.
	const points = buildBrowserAudioAutomation({ element, duration, fps });
	const baseSettings = calculateAudioPreviewState({
		element,
		timelineTime: element.startTime,
		fps,
		duration,
		masterVolume: 1,
		muted: false,
		trackMuted: false,
		forceMuted: false,
	}).settings;
	// `reverbMix` is exactly 0 at every point when reverb is off (see
	// buildBrowserAudioAutomation), so the convolution branch would sum zero
	// samples into the panner. Convolution is the most expensive node in this
	// graph, so an always-zero branch is skipped rather than rendered.
	const reverbActive = points.some((point) => point.reverbMix !== 0);

	const source = context.createBufferSource();
	const input = context.createGain();
	const denoiseHighpass = context.createBiquadFilter();
	const denoiseLowpass = context.createBiquadFilter();
	const eqLow = context.createBiquadFilter();
	const eqMid = context.createBiquadFilter();
	const eqHigh = context.createBiquadFilter();
	const warmth = context.createBiquadFilter();
	const clarity = context.createBiquadFilter();
	const presence = context.createBiquadFilter();
	const compressor = context.createDynamicsCompressor();
	const compressorMakeup = context.createGain();
	const limiter = context.createDynamicsCompressor();
	const limiterMakeup = context.createGain();
	const telephoneDry = context.createGain();
	const telephoneHighpass = context.createBiquadFilter();
	const telephoneLowpass = context.createBiquadFilter();
	const telephoneWet = context.createGain();
	const effectsBus = context.createGain();
	const dryGain = context.createGain();
	const convolver = reverbActive ? context.createConvolver() : null;
	const reverbGain = reverbActive ? context.createGain() : null;
	const delay = context.createDelay(2);
	const echoGain = context.createGain();
	const feedbackGain = context.createGain();
	const panner = context.createStereoPanner();
	const output = context.createGain();

	denoiseHighpass.type = "highpass";
	denoiseHighpass.Q.value = FLAT_CUTOFF_Q_DB;
	denoiseLowpass.type = "lowpass";
	denoiseLowpass.Q.value = FLAT_CUTOFF_Q_DB;
	eqLow.type = "lowshelf";
	eqLow.frequency.value = 160;
	eqMid.type = "peaking";
	eqMid.frequency.value = 1_000;
	eqMid.Q.value = 0.8;
	eqHigh.type = "highshelf";
	eqHigh.frequency.value = 5_500;
	warmth.type = "lowshelf";
	warmth.frequency.value = 220;
	clarity.type = "peaking";
	clarity.frequency.value = 2_400;
	clarity.Q.value = 0.85;
	presence.type = "highshelf";
	presence.frequency.value = 4_800;
	telephoneHighpass.type = "highpass";
	telephoneHighpass.frequency.value = 320;
	telephoneHighpass.Q.value = FLAT_CUTOFF_Q_DB;
	telephoneLowpass.type = "lowpass";
	telephoneLowpass.frequency.value = 3_400;
	telephoneLowpass.Q.value = FLAT_CUTOFF_Q_DB;
	compressor.knee.value = COMPRESSOR_KNEE_DB;
	limiter.knee.value = LIMITER_KNEE_DB;
	limiter.ratio.value = LIMITER_RATIO;
	limiter.attack.value = 0.003;

	source.buffer = element.reverse
		? reverseAudioBuffer({ context, buffer })
		: buffer;
	const playbackRate = clampPlaybackRate(element.playbackRate ?? 1);
	source.playbackRate.value = playbackRate;
	source.connect(input);
	input.connect(denoiseHighpass);
	denoiseHighpass.connect(denoiseLowpass);
	denoiseLowpass.connect(eqLow);
	eqLow.connect(eqMid);
	eqMid.connect(eqHigh);
	eqHigh.connect(warmth);
	warmth.connect(clarity);
	clarity.connect(presence);

	let pitchNode: FormantCorrectionNode | null = null;
	if (pitchNodeConstructor && clipNeedsPitch({ element })) {
		pitchNode = new pitchNodeConstructor({ context });
		pitchNode.playbackRate.value = playbackRate;
		presence.connect(pitchNode);
		pitchNode.connect(compressor);
	} else {
		presence.connect(compressor);
	}
	compressor.connect(compressorMakeup);
	compressorMakeup.connect(limiter);
	limiter.connect(limiterMakeup);
	limiterMakeup.connect(telephoneDry);
	telephoneDry.connect(effectsBus);
	limiterMakeup.connect(telephoneHighpass);
	telephoneHighpass.connect(telephoneLowpass);
	telephoneLowpass.connect(telephoneWet);
	telephoneWet.connect(effectsBus);
	effectsBus.connect(dryGain);
	dryGain.connect(panner);
	if (convolver && reverbGain) {
		effectsBus.connect(convolver);
		convolver.connect(reverbGain);
		reverbGain.connect(panner);
	}
	effectsBus.connect(delay);
	delay.connect(echoGain);
	echoGain.connect(panner);
	delay.connect(feedbackGain);
	feedbackGain.connect(delay);
	panner.connect(output);
	output.connect(destination);

	compressor.attack.value = baseSettings.compressor.attackMs / 1_000;
	compressor.release.value = baseSettings.compressor.releaseMs / 1_000;
	limiter.release.value = baseSettings.limiter.releaseMs / 1_000;
	delay.delayTime.value = baseSettings.echo.delayMs / 1_000;
	feedbackGain.gain.value = baseSettings.echo.enabled
		? Math.min(0.85, baseSettings.echo.feedback / 100)
		: 0;
	if (convolver) {
		convolver.buffer = createImpulse({
			cache: impulseCache,
			context,
			damping: baseSettings.reverb.damping,
			roomSize: baseSettings.reverb.roomSize,
		});
	}

	const schedules: Array<
		[AudioParam, (point: BrowserAudioAutomationPoint) => number]
	> = [
		[output.gain, (point) => point.outputGain],
		[panner.pan, (point) => point.pan],
		[denoiseHighpass.frequency, (point) => point.denoiseHighpass],
		[
			denoiseLowpass.frequency,
			(point) => Math.min(point.denoiseLowpass, context.sampleRate / 2),
		],
		[eqLow.gain, (point) => point.eqLow],
		[eqMid.gain, (point) => point.eqMid],
		[eqHigh.gain, (point) => point.eqHigh],
		[warmth.gain, (point) => point.voiceWarmth],
		[clarity.gain, (point) => point.voiceClarity],
		[presence.gain, (point) => point.voicePresence],
		[compressor.threshold, (point) => point.compressorThreshold],
		[compressor.ratio, (point) => point.compressorRatio],
		[compressorMakeup.gain, (point) => point.compressorMakeup],
		[limiter.threshold, (point) => point.limiterThreshold],
		[limiterMakeup.gain, (point) => point.limiterMakeup],
		[telephoneDry.gain, (point) => point.telephoneDry],
		[telephoneWet.gain, (point) => point.telephoneWet],
		[dryGain.gain, (point) => point.dryMix],
		...(reverbGain
			? ([[reverbGain.gain, (point) => point.reverbMix]] as Array<
					[AudioParam, (point: BrowserAudioAutomationPoint) => number]
				>)
			: []),
		[echoGain.gain, (point) => point.echoMix],
	];
	for (const [parameter, value] of schedules) {
		scheduleParameter({ parameter, points, startTime, value });
	}
	scheduleParameter({
		parameter: source.playbackRate,
		points,
		startTime,
		value: (point) => point.playbackRate,
	});
	if (pitchNode) {
		scheduleParameter({
			parameter: pitchNode.playbackRate,
			points,
			startTime,
			value: (point) => point.playbackRate,
		});
		scheduleParameter({
			parameter: pitchNode.pitchSemitones,
			points,
			startTime,
			value: (point) => point.pitchSemitones,
		});
		scheduleParameter({
			parameter: pitchNode.formantStrength,
			points,
			startTime,
			value: (point) => point.formantStrength,
		});
	}

	const trimStart = element.reverse
		? Math.max(0, element.trimEnd || 0)
		: Math.max(0, element.trimStart || 0);
	const availableDuration = Math.max(0, buffer.duration - trimStart);
	const sourceDuration = Math.min(
		availableDuration,
		getMediaSourceDuration(element)
	);
	if (sourceDuration <= 0) return;
	source.start(startTime, trimStart, sourceDuration);
	source.stop(startTime + scheduledDuration);
}

/** Loads the pitch worklet into `context` when any clip needs it. */
async function loadPitchNode({
	context,
	clips,
}: {
	context: OfflineAudioContext;
	clips: DecodedBrowserAudioExportClip[];
}): Promise<typeof FormantCorrectionNode | undefined> {
	if (!clips.some((clip) => clipNeedsPitch({ element: clip.element }))) {
		return undefined;
	}
	return exportProfiler.time("audio-pitch-setup", async () => {
		const formantModule = await import(
			"@soundtouchjs/formant-correction-worklet"
		);
		await formantModule.FormantCorrectionNode.register(
			context,
			formantProcessorUrl
		);
		return formantModule.FormantCorrectionNode;
	});
}

/** Schedules each clip into its destination; clips without one stay out. */
async function scheduleClips({
	context,
	clips,
	fps,
	pitchNodeConstructor,
	destinationFor,
}: {
	context: OfflineAudioContext;
	clips: DecodedBrowserAudioExportClip[];
	fps: number;
	pitchNodeConstructor?: typeof FormantCorrectionNode;
	destinationFor: (clip: DecodedBrowserAudioExportClip) => AudioNode | null;
}) {
	// Shared for this render only: clips with the same reverb settings would
	// otherwise each rebuild an identical impulse buffer.
	const impulseCache = new Map<string, AudioBuffer>();
	await Promise.all(
		clips.flatMap((clip) => {
			const destination = destinationFor(clip);
			return destination
				? [
						scheduleClip({
							clip,
							context,
							destination,
							fps,
							impulseCache,
							pitchNodeConstructor,
						}),
					]
				: [];
		})
	);
}

/**
 * Renders each track another track ducks under on its own, through its
 * strip, and measures its level over time.
 */
async function measureDuckingSources({
	mix,
	clips,
	fps,
	frames,
	sampleRate,
}: {
	mix: AudioMixRouting;
	clips: DecodedBrowserAudioExportClip[];
	fps: number;
	frames: number;
	sampleRate: number;
}): Promise<Map<string, DuckingSourceLevels>> {
	const levels = new Map<string, DuckingSourceLevels>();
	const latency =
		(CLIP_DYNAMICS_STAGES + MIX_STRIP_DYNAMICS_STAGES) *
		lookaheadFrames(sampleRate);
	for (const trackId of duckingSourceTrackIds(mix)) {
		const trackClips = clips.filter((clip) => clip.trackId === trackId);
		if (trackClips.length === 0) continue;
		const context = new OfflineAudioContext(2, frames + latency, sampleRate);
		const input = connectSourceTrackStrip({ context, mix, trackId });
		await scheduleClips({
			context,
			clips: trackClips,
			fps,
			pitchNodeConstructor: await loadPitchNode({
				context,
				clips: trackClips,
			}),
			destinationFor: () => input,
		});
		levels.set(
			trackId,
			measureDuckingLevels({
				buffer: await context.startRendering(),
				startFrame: latency,
			})
		);
	}
	return levels;
}

/**
 * Renders the timeline's audio. With `audioMix`, each track goes through the
 * project's mix (track, bus and master settings, solo and ducking) the way
 * the editor plays it; without one, every clip sums straight to the output.
 * With `stemBusId` as well, only that bus is rendered (see
 * buildExportAudioMix).
 */
export async function renderBrowserTimelineAudio({
	tracks,
	mediaItems,
	totalDuration,
	fps,
	sampleRate = 48_000,
	audioMix,
	stemBusId,
	range,
	reuse,
}: {
	tracks: TimelineTrack[];
	mediaItems: MediaItem[];
	totalDuration: number;
	fps: number;
	sampleRate?: number;
	audioMix?: ProjectAudioMixSettings;
	stemBusId?: string;
	range?: { startTime: number; endTime: number };
	reuse?: {
		cache: RenderCache;
		audioKey: string;
		onReuse?: (samples: number) => void;
	};
}): Promise<AudioBuffer | null> {
	const clips = exportProfiler.timeSync("audio-collect", () =>
		collectBrowserAudioExportClips({ tracks, mediaItems })
	);
	if (clips.length === 0 || totalDuration <= 0) return null;
	exportProfiler.count("audio-clips", clips.length);
	exportProfiler.count(
		"audio-unique-sources",
		new Set(clips.map(({ mediaItem }) => mediaItem.id)).size
	);
	// A stem always goes through the mix, even one that changes nothing.
	const mix =
		stemBusId === undefined
			? resolveExportAudioMix({ tracks, audioMix })
			: resolveAudioMixRouting({ tracks, audioMix });
	const frames = Math.max(1, Math.ceil(totalDuration * sampleRate));
	const stageFrames = lookaheadFrames(sampleRate);
	const latencyFrames =
		(CLIP_DYNAMICS_STAGES + (mix ? exportAudioMixStages(mix) : 0)) *
		stageFrames;
	// Cut after the full bus graph so sidechains, reverb tails and lookahead at the in-point survive.
	const start = range ? Math.round(range.startTime * sampleRate) : 0;
	const end = range
		? Math.min(frames, Math.round(range.endTime * sampleRate))
		: frames;
	if (start < 0 || end <= start)
		throw new Error("The audio range lies outside the timeline.");
	const key = JSON.stringify([
		reuse?.audioKey,
		sampleRate,
		latencyFrames,
		stemBusId,
	]);
	const previous = reuse?.cache.read({ key })?.audio;
	if (previous && previous.length === frames + latencyFrames) {
		reuse?.onReuse?.(end - start);
		exportProfiler.count("reused-mix-samples", end - start);
		return dropLeadingFrames({
			buffer: previous,
			frames: latencyFrames + start,
			length: end - start,
		});
	}
	const context = new OfflineAudioContext(
		2,
		frames + latencyFrames,
		sampleRate
	);
	const decodedClips = await exportProfiler.time("audio-decode", () =>
		decodeBrowserAudioExportClips({ context, clips })
	);
	if (decodedClips.length === 0) {
		if (clips.every(({ mediaItem }) => mediaItem.type === "video")) {
			return null;
		}
		throw new Error("None of the timeline audio sources could be decoded");
	}
	const trackInputs = mix
		? buildExportAudioMix({
				context,
				mix,
				duckingSources: await exportProfiler.time("audio-mix-ducking", () =>
					measureDuckingSources({
						mix,
						clips: decodedClips,
						fps,
						frames,
						sampleRate,
					})
				),
				lookaheadSeconds: stageFrames / sampleRate,
				clipStages: CLIP_DYNAMICS_STAGES,
				stemBusId,
			})
		: null;
	const pitchNodeConstructor = await loadPitchNode({
		context,
		clips: decodedClips,
	});
	await exportProfiler.time("audio-schedule", () =>
		scheduleClips({
			context,
			clips: decodedClips,
			fps,
			pitchNodeConstructor,
			destinationFor: (clip) =>
				trackInputs
					? (trackInputs.get(clip.trackId) ?? null)
					: context.destination,
		})
	);
	const rendered = await exportProfiler.time("audio-offline-render", () =>
		context.startRendering()
	);
	if (reuse) reuse.cache.write({ key, audio: rendered });
	return dropLeadingFrames({
		context,
		buffer: rendered,
		frames: latencyFrames + start,
		length: end - start,
	});
}
