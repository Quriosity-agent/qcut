import {
	hasReactiveSpectrum,
	reactiveSpectrum,
} from "../../../../../electron/qcut-independent-effect/reactive-spectrum";
import {
	BASS_EFFECT_ID,
	bassTimeline,
} from "../../../../../electron/qcut-independent-effect/bass-spectrum";
import {
	PLAYER_EFFECT_ID,
	PLAYER_RATE,
	spectrumEnd,
	playerAnalyzer,
	spectrumBands,
} from "../../../../../electron/qcut-independent-effect/player-spectrum";
import type { RenderContext } from "./export-engine-renderer";
import type { ProjectAudioMixSettings } from "@/types/timeline";
import type {
	activeRequests,
	independentRequests,
} from "./independent-canvas-effects";

type Context = Pick<RenderContext, "tracks" | "fps" | "mediaItems" | "signal">;
type Effects = ReturnType<typeof activeRequests>;
interface Analysis {
	mediaItems: Context["mediaItems"];
	fps: number;
	mix?: ProjectAudioMixSettings;
	pending: ReturnType<typeof prepare>;
}

const cache = new WeakMap<Context["tracks"], Analysis>();
const playerId = "jy-effect-" + PLAYER_EFFECT_ID;
const bassId = "jy-effect-" + BASS_EFFECT_ID;
function reactiveLayer({ effectId }: { effectId: string }) {
	return (
		effectId.startsWith("jy-effect-") &&
		hasReactiveSpectrum({ effectId: effectId.slice("jy-effect-".length) })
	);
}
function reactsToAudio({ effectId }: { effectId: string }) {
	return (
		effectId === playerId || effectId === bassId || reactiveLayer({ effectId })
	);
}

async function prepare({
	tracks,
	mediaItems,
	fps,
	mix,
	requests,
}: Context & {
	mix?: ProjectAudioMixSettings;
	requests: ReturnType<typeof independentRequests>;
}) {
	const { renderBrowserTimelineAudio } = await import(
		"../audio/browser-audio-export"
	);
	// Match the separately rounded effect bounds and the extractor's integer
	// hop clock. A fixed lookahead eventually falls behind on long timelines.
	let lastFrame = 0;
	for (const item of requests) {
		if (!reactsToAudio(item)) continue;
		const first = Math.round(item.startSeconds * fps);
		const count = Math.round(item.durationSeconds * fps);
		if (count > 0) lastFrame = Math.max(lastFrame, first + count - 1);
	}
	const samplesNeeded = spectrumEnd({ seconds: lastFrame / fps });
	const audio = await renderBrowserTimelineAudio({
		tracks,
		mediaItems,
		fps,
		totalDuration: samplesNeeded / PLAYER_RATE,
		sampleRate: PLAYER_RATE,
		audioMix: mix,
	});
	if (!audio) return null;
	const samples = audio.getChannelData(0);
	return {
		features: (seconds: number) =>
			reactiveSpectrum({ samples, end: spectrumEnd({ seconds }) }),
		bass: bassTimeline({ samples, fps }),
		player: playerAnalyzer({
			read: (stop) => spectrumBands({ samples, end: stop }),
		}),
	};
}

// Cancellation belongs to the caller. Other layers may still need the same mix.
async function waitForMix({
	pending,
	signal,
}: Pick<Analysis, "pending"> & { signal?: AbortSignal }) {
	if (!signal) return pending;
	signal.throwIfAborted();
	return new Promise<Awaited<Analysis["pending"]>>((resolve, reject) => {
		const abort = () => reject(signal.reason);
		signal.addEventListener("abort", abort, { once: true });
		void pending
			.then(resolve, reject)
			.finally(() => signal.removeEventListener("abort", abort));
	});
}

// Recover prior samples from the timeline on a seek.
// A hidden layer or an earlier preview must never seed another player's trace.
export async function attachPlayerAudio({
	context,
	effects,
	currentTime,
	getRequests,
}: {
	context: Omit<Context, "mediaItems"> & Partial<Pick<Context, "mediaItems">>;
	effects: Effects;
	currentTime: number;
	getRequests: () => ReturnType<typeof independentRequests>;
}) {
	const { tracks, mediaItems, fps, signal } = context;
	if (!mediaItems?.length || !effects.some(reactsToAudio)) return effects;
	signal?.throwIfAborted();
	const { useProjectStore } = await import("@/stores/project-store");
	const mix = useProjectStore.getState().activeProject?.audioMix;
	let entry = cache.get(tracks);
	if (
		!entry ||
		entry.mediaItems !== mediaItems ||
		entry.fps !== fps ||
		entry.mix !== mix
	) {
		const pending = prepare({
			tracks,
			mediaItems,
			fps,
			mix,
			requests: getRequests(),
		});
		entry = { mediaItems, fps, mix, pending };
		cache.set(tracks, entry);
		void pending.catch(() => {
			if (cache.get(tracks)?.pending === pending) cache.delete(tracks);
		});
	}
	const analyze = await waitForMix({ pending: entry.pending, signal });
	signal?.throwIfAborted();
	if (!analyze) return effects;
	const index = Math.round(currentTime * fps);
	return Promise.all(
		effects.map(async (item) => {
			if (!reactsToAudio(item)) return item;
			if (reactiveLayer(item))
				return { ...item, spectrum: analyze.features(index / fps) };
			const { frame, adjustValues, layerIndex } = item;
			const first = index - frame;
			const spectrum =
				item.effectId === bassId
					? await analyze.bass.readAsync({
							frame,
							first,
							adjustValues,
							layerIndex,
							signal,
						})
					: analyze.player({ frame, first, frameRate: fps });
			return { ...item, spectrum };
		})
	);
}
