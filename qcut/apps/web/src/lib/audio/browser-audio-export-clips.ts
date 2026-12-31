import { decodeBrowserAudioSource } from "./browser-audio-source-decoder";
import { exportProfiler } from "@/lib/export/export-profiler";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { MediaElement, TimelineTrack } from "@/types/timeline";
import { dbToGain } from "./audio-properties";
import {
	createDerivedAudioElement,
	selectMediaAudioSources,
} from "./audio-source-selection";

export interface BrowserAudioExportClip {
	element: MediaElement;
	mediaItem: MediaItem;
	trackId: string;
}

export interface DecodedBrowserAudioExportClip extends BrowserAudioExportClip {
	buffer: AudioBuffer;
}

function isPlayableAudioItem({ mediaItem }: { mediaItem: MediaItem }): boolean {
	return mediaItem.type === "audio" || mediaItem.type === "video";
}

export function collectBrowserAudioExportClips({
	tracks,
	mediaItems,
}: {
	tracks: TimelineTrack[];
	mediaItems: MediaItem[];
}): BrowserAudioExportClip[] {
	const mediaById = new Map(
		mediaItems.map((mediaItem) => [mediaItem.id, mediaItem])
	);
	const clips: BrowserAudioExportClip[] = [];

	for (const track of tracks) {
		if (track.muted || (track.type !== "audio" && track.type !== "media")) {
			continue;
		}
		for (const timelineElement of track.elements) {
			if (timelineElement.type !== "media" || timelineElement.hidden) continue;
			const originalMediaItem = mediaById.get(timelineElement.mediaId);
			if (
				!originalMediaItem ||
				!isPlayableAudioItem({ mediaItem: originalMediaItem })
			) {
				continue;
			}

			const selectedSources = selectMediaAudioSources({
				element: timelineElement,
			});
			for (const [index, selectedSource] of selectedSources.entries()) {
				const mediaItem = mediaById.get(selectedSource.mediaId);
				if (!mediaItem || !isPlayableAudioItem({ mediaItem })) continue;
				const element = createDerivedAudioElement({
					element: timelineElement,
					selectedSource,
					index,
				});
				const { audio } = element;
				if (
					audio &&
					(!audio.enabled ||
						(dbToGain({ db: audio.volumeDb }) === 0 &&
							!audio.keyframes?.volumeDb?.length))
				)
					continue;
				clips.push({ element, mediaItem, trackId: track.id });
			}
		}
	}

	return clips.sort(
		(left, right) => left.element.startTime - right.element.startTime
	);
}

async function readMediaBytes({
	mediaItem,
}: {
	mediaItem: MediaItem;
}): Promise<ArrayBuffer> {
	if (
		mediaItem.file?.size > 0 &&
		typeof mediaItem.file.arrayBuffer === "function"
	) {
		return mediaItem.file.arrayBuffer();
	}

	const sourceUrl =
		mediaItem.url ?? mediaItem.originalUrl ?? mediaItem.localPath;
	if (!sourceUrl) {
		throw new Error(`Audio source has no readable data: ${mediaItem.name}`);
	}
	const response = await fetch(sourceUrl);
	if (!response.ok) {
		throw new Error(
			`Audio source request failed (${response.status}): ${mediaItem.name}`
		);
	}
	return response.arrayBuffer();
}

export async function decodeBrowserAudioExportClips({
	context,
	clips,
	onDecodeError = console.warn,
}: {
	context: BaseAudioContext;
	clips: BrowserAudioExportClip[];
	onDecodeError?: (message: string, error: unknown) => void;
}): Promise<DecodedBrowserAudioExportClip[]> {
	const decodedByMediaId = new Map<string, Promise<AudioBuffer | null>>();
	const decode = ({
		mediaItem,
	}: BrowserAudioExportClip): Promise<AudioBuffer | null> => {
		const existing = decodedByMediaId.get(mediaItem.id);
		if (existing) return existing;
		const pending = exportProfiler
			.time("audio-read-bytes", () => readMediaBytes({ mediaItem }))
			.then((bytes) => {
				exportProfiler.count("audio-source-bytes", bytes.byteLength);
				return exportProfiler.time("audio-decode-data", () =>
					decodeBrowserAudioSource({ context, bytes })
				);
			});
		decodedByMediaId.set(mediaItem.id, pending);
		return pending;
	};

	const decoded = await Promise.all(
		clips.map(async (clip) => {
			try {
				const buffer = await decode(clip);
				if (!buffer) {
					if (clip.mediaItem.type === "video") return null;
					throw new Error(
						`Audio source has no audio track: ${clip.mediaItem.name}`
					);
				}
				return { ...clip, buffer };
			} catch (error) {
				onDecodeError(
					`[BrowserAudioExport] Failed to decode ${clip.mediaItem.name}`,
					error
				);
				throw error;
			}
		})
	);
	return decoded.filter(
		(clip): clip is DecodedBrowserAudioExportClip => clip !== null
	);
}
