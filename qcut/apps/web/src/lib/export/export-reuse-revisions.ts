import { platform } from "@qcut/platform-core";
import { collectBrowserAudioExportClips } from "@/lib/audio/browser-audio-export-clips";
import { getTimelineElementDuration } from "@/lib/timeline";
import { useEffectsStore } from "@/stores/ai/effects-store";
import { useStickersOverlayStore } from "@/stores/stickers-overlay-store";
import {
	hasActiveEnhancements,
	useScreenRecordingEnhancementStore,
} from "@/stores/screen-recording-store";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { ProjectAudioMixSettings, TimelineTrack } from "@/types/timeline";
import type { ExportSettings } from "@/types/export";
import { exportProfiler } from "./export-profiler";

interface Inputs {
	projectId: string;
	tracks: TimelineTrack[];
	mediaItems: MediaItem[];
	settings?: ExportSettings;
	projectCanvas?: { width: number; height: number };
	audioMix?: ProjectAudioMixSettings;
	totalDuration: number;
	fps: number;
}

const blobIds = new WeakMap<Blob, number>();
let serial = 0;

async function sourceRevision({ item }: { item: MediaItem }) {
	const { id, localPath, file, type, url, width, height, fps, duration } = item;
	const source = { id, localPath, type, url, width, height, fps, duration };
	if (localPath) {
		try {
			const info = await platform().files.getFileInfo(localPath);
			if (
				!info ||
				info.isDirectory ||
				!Number.isFinite(info.modifiedAt) ||
				!info.size
			)
				return;
			return {
				...source,
				size: info.size,
				modified: info.modifiedAt,
				created: info.createdAt,
				changed: info.changedAt,
			};
		} catch {
			return;
		}
	}
	if (!file?.size || !(file instanceof Blob) || !url?.startsWith("blob:"))
		return;
	if (!blobIds.has(file)) blobIds.set(file, ++serial);
	return { ...source, blob: blobIds.get(file) };
}

async function fingerprint({ data }: { data: unknown }) {
	const bytes = new TextEncoder().encode(JSON.stringify(data));
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (b) =>
		b.toString(16).padStart(2, "0")
	).join("");
}

function pictureProperty(key: string, value: unknown) {
	if (key === "volume" || key.startsWith("audio")) return;
	return value;
}

export function canReusePicture({ tracks }: { tracks: TimelineTrack[] }) {
	if (
		"__qcutExportFrameEvidence" in window ||
		hasActiveEnhancements(useScreenRecordingEnhancementStore.getState()) ||
		useStickersOverlayStore.getState().getStickersForExport().length > 0
	)
		return false;
	return tracks.every(
		(track) =>
			track.type === "audio" ||
			track.hidden ||
			(!track.transitions?.length &&
				track.elements.every(
					(el) =>
						(el.type === "text" && !el.jianyingTextStyle) ||
						el.type === "captions" ||
						(el.type === "media" &&
							!el.portraitAdjustments?.enabled &&
							!useEffectsStore
								.getState()
								.getElementEffects(el.id)
								.some((fx) => fx.enabled))
				))
	);
}

export async function buildReuseRevisions({
	projectId,
	tracks,
	mediaItems,
	settings,
	projectCanvas,
	audioMix,
	totalDuration,
	fps,
}: Inputs) {
	const sources = new Map(mediaItems.map((item) => [item.id, item]));
	const clips = collectBrowserAudioExportClips({ tracks, mediaItems });
	const ids = new Set(clips.map((clip) => clip.mediaItem.id));
	if (settings)
		for (const track of tracks)
			for (const element of track.elements) {
				if (element.type === "media" && !element.hidden)
					ids.add(element.mediaId);
			}
	const revisions = await Promise.all(
		[...ids].map((id) => {
			const item = sources.get(id);
			return item ? sourceRevision({ item }) : undefined;
		})
	);
	if (revisions.some((item) => !item)) {
		exportProfiler.count("reuse-unverified-sources");
		return;
	}
	const byId = new Map(revisions.map((item) => [item?.id, item]));
	const audioKey = await fingerprint({
		data: [
			"pcm",
			projectId,
			totalDuration,
			fps,
			audioMix,
			tracks.map((t) => [t.id, t.type, t.muted, t.audio]),
			clips.map(({ element: e, mediaItem, trackId }) => [
				trackId,
				byId.get(mediaItem.id),
				e.id,
				e.startTime,
				e.duration,
				e.trimStart,
				e.trimEnd,
				e.playbackRate,
				e.speedKeyframes,
				e.freezeFrameDuration,
				e.freezeFrameTime,
				e.preservePitch,
				e.reverse,
				e.volume,
				e.audio,
				e.audioDenoise,
				e.audioPan,
				e.audioNormalize,
				e.audioFadeIn,
				e.audioFadeOut,
			]),
		],
	});
	if (!settings || !canReusePicture({ tracks })) return { audioKey };
	const dimensions = [
		settings.width,
		settings.height,
		settings.quality,
		settings.backgroundColor,
		projectCanvas,
	];
	const layers = tracks
		.filter((t) => !t.hidden && t.type !== "audio")
		.map((t) => ({
			id: t.id,
			elements: t.elements.flatMap((element) => {
				if (element.hidden) return [];
				const item =
					element.type === "media" ? byId.get(element.mediaId) : undefined;
				if (item?.type === "audio") return [];
				return [
					{
						start: element.startTime,
						end:
							element.startTime + getTimelineElementDuration({ element, fps }),
						state: JSON.stringify([element, item], pictureProperty),
					},
				];
			}),
		}));
	return {
		audioKey,
		pictureKey: ({
			first,
			count,
			duration,
		}: {
			first: number;
			count: number;
			duration: number;
		}) =>
			fingerprint({
				data: [
					"video",
					projectId,
					dimensions,
					fps,
					first,
					count,
					duration,
					layers.map((layer) => [
						layer.id,
						layer.elements
							.filter(
								(e) =>
									e.end >= first / fps - 0.001 &&
									e.start <= (first + count) / fps + 0.001
							)
							.map((e) => e.state),
					]),
				],
			}),
	};
}
