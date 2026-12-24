import {
	PLAYER_EFFECT_ID,
	PLAYER_RATE,
	PLAYER_WINDOW,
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
	pending: Promise<ReturnType<typeof playerAnalyzer> | null>;
}

const cache = new WeakMap<Context["tracks"], Analysis>();
const playerId = "jy-effect-" + PLAYER_EFFECT_ID;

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
	const end = requests.reduce(
		(maximum, item) =>
			item.effectId === playerId
				? Math.max(maximum, item.startSeconds + item.durationSeconds)
				: maximum,
		0
	);
	const audio = await renderBrowserTimelineAudio({
		tracks,
		mediaItems,
		fps,
		totalDuration: end + PLAYER_WINDOW / PLAYER_RATE,
		sampleRate: PLAYER_RATE,
		audioMix: mix,
	});
	if (!audio) return null;
	const samples = audio.getChannelData(0);
	return playerAnalyzer({
		read: (stop) => spectrumBands({ samples, end: stop }),
	});
}

// Rebuild the preceding three samples from timeline positions after a seek.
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
	if (
		!mediaItems?.length ||
		!effects.some((item) => item.effectId === playerId)
	)
		return effects;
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
	const analyze = await entry.pending;
	signal?.throwIfAborted();
	if (!analyze) return effects;
	const index = Math.round(currentTime * fps);
	return effects.map((item) =>
		item.effectId !== playerId
			? item
			: {
					...item,
					spectrum: analyze({
						frame: item.frame,
						frameRate: fps,
						first: index - item.frame,
					}),
				}
	);
}
